import { Prisma } from '@prisma/client'
import { prisma } from '../../utils/prisma'
import { normalizeSlug } from '../../utils/slug'
import { badRequest, conflict, notFound } from '../../utils/api-error'
import type { CreateCategoryInput, UpdateCategoryInput, CreateTagInput, UpdateTagInput } from './taxonomy.schema'

export {
  createCategorySchema,
  updateCategorySchema,
  createTagSchema,
  updateTagSchema,
  listAdminTagsSchema,
  type CreateCategoryInput,
  type UpdateCategoryInput,
  type CreateTagInput,
  type UpdateTagInput,
  type ListAdminTagsInput
} from './taxonomy.schema'
export { listAdminCategories, listPublicCategories, listAdminTags, listAllAdminTags, listPublicTags } from './taxonomy-query.service'

export async function createCategory(input: CreateCategoryInput) {
  const last = await prisma.category.aggregate({ _max: { sort: true } })
  try {
    return await prisma.category.create({
      data: {
        name: input.name,
        slug: resolveTaxonomySlug(input.slug, input.name),
        icon: input.icon || null,
        isFeatured: input.isFeatured ?? false,
        sort: (last._max.sort ?? -1) + 1
      }
    })
  } catch (error) {
    handleTaxonomyWriteError(error, '分类')
  }
}

// Only name changes and deleted associations affect the embedding source.
function markTaxonomyStale(post: Prisma.PostWhereInput) {
  return prisma.knowledgeDocument.updateMany({
    where: { enabled: true, indexedHash: { not: null }, status: { in: ['SYNCED', 'FAILED'] }, post },
    data: { status: 'STALE' }
  })
}

export async function updateCategory(id: number, input: UpdateCategoryInput) {
  const slug = resolveTaxonomySlug(input.slug)

  try {
    const [, updated] = await prisma.$transaction([
      markTaxonomyStale({ category: { id, name: { not: input.name } } }),
      prisma.category.update({
        where: { id },
        data: {
          name: input.name,
          slug,
          icon: input.icon || null,
          ...(input.isFeatured !== undefined ? { isFeatured: input.isFeatured } : {})
        }
      })
    ])
    return updated
  } catch (error) {
    handleTaxonomyWriteError(error, '分类')
  }
}

export async function deleteCategory(id: number) {
  try {
    await prisma.$transaction([
      markTaxonomyStale({ categoryId: id }),
      prisma.category.delete({ where: { id } })
    ])
  } catch (error) {
    if (isPrismaError(error, 'P2003')) {
      throw badRequest('该分类下仍有文章，不能删除')
    }

    if (isPrismaError(error, 'P2025')) {
      throw createTaxonomyNotFoundError('分类')
    }

    throw error
  }
}

export async function createTag(input: CreateTagInput) {
  const last = await prisma.tag.aggregate({ _max: { sort: true } })
  try {
    return await prisma.tag.create({
      data: {
        name: input.name,
        slug: resolveTaxonomySlug(input.slug, input.name),
        sort: (last._max.sort ?? -1) + 1
      }
    })
  } catch (error) {
    handleTaxonomyWriteError(error, '标签')
  }
}

export async function updateTag(id: number, input: UpdateTagInput) {
  const slug = resolveTaxonomySlug(input.slug)

  try {
    const [, updated] = await prisma.$transaction([
      markTaxonomyStale({ tags: { some: { tagId: id, tag: { name: { not: input.name } } } } }),
      prisma.tag.update({
        where: { id },
        data: {
          name: input.name,
          slug
        }
      })
    ])
    return updated
  } catch (error) {
    handleTaxonomyWriteError(error, '标签')
  }
}

export async function deleteTag(id: number) {
  try {
    await prisma.$transaction([
      markTaxonomyStale({ tags: { some: { tagId: id } } }),
      prisma.tag.delete({ where: { id } })
    ])
  } catch (error) {
    if (isPrismaError(error, 'P2025')) {
      throw createTaxonomyNotFoundError('标签')
    }

    throw error
  }
}

function resolveTaxonomySlug(value?: string | null, fallback?: string) {
  const slug = normalizeSlug(value || fallback || '')

  if (!slug) {
    throw badRequest('别名不能为空')
  }

  return slug
}

function handleTaxonomyWriteError(error: unknown, label: '分类' | '标签'): never {
  if (isPrismaError(error, 'P2002')) {
    throw conflict(`${label}别名已存在，请换一个别名后重试`)
  }

  if (isPrismaError(error, 'P2025')) {
    throw createTaxonomyNotFoundError(label)
  }

  throw error
}

function createTaxonomyNotFoundError(label: '分类' | '标签') {
  return notFound(`${label}不存在`)
}

function isPrismaError(error: unknown, code: string) {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === code
}
