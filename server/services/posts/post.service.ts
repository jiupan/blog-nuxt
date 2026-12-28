import { Prisma, PostStatus } from '@prisma/client'
import { z } from 'zod'
import { badRequest, conflict, notFound } from '../../utils/api-error'
import { prisma } from '../../utils/prisma'
import { createRandomPostSlug, normalizePostSlug } from '../../utils/slug'
import { refreshKnowledgeDocumentState } from '../knowledge/knowledge-state.service'
import { queueKnowledgePostSync, setKnowledgeEnabled } from '../knowledge/knowledge.service'
import { getRandomCoverUrl } from '../media/gallery.service'

const postStatusSchema = z.enum([PostStatus.DRAFT, PostStatus.PUBLISHED, PostStatus.ARCHIVED])

export const createPostSchema = z.object({
  title: z.string().min(1),
  slug: z.string().optional(),
  summary: z.string().optional().nullable(),
  content: z.string().min(1),
  cover: z.string().optional().nullable(),
  categoryId: z.number().int().optional().nullable(),
  tagIds: z.array(z.number().int()).default([]),
  status: postStatusSchema.default(PostStatus.DRAFT),
  seoTitle: z.string().optional().nullable(),
  seoDescription: z.string().optional().nullable(),
  isPinned: z.boolean().optional().default(false)
})

export const updatePostSchema = createPostSchema.extend({
  slug: z.string().min(1),
  status: postStatusSchema,
  isPinned: z.boolean().optional(),
  expectedUpdatedAt: z.iso.datetime().optional()
})

export const postActionSchema = z.union([
  z.strictObject({ expectedUpdatedAt: z.iso.datetime(), isPinned: z.boolean() }),
  z.strictObject({ expectedUpdatedAt: z.iso.datetime(), status: postStatusSchema })
])

// List actions must never send a stale copy of the editor's body or relations.
export async function applyPostAction(id: number, input: z.infer<typeof postActionSchema>) {
  const current = await prisma.post.findUnique({
    where: { id }, select: { publishedAt: true, pinnedAt: true }
  })
  if (!current) throw createPostNotFoundError()
  try {
    const updated = await prisma.post.update({
      where: { id, updatedAt: new Date(input.expectedUpdatedAt) },
      data: 'status' in input
        ? { status: input.status, publishedAt: resolvePublishedAt(input.status, current.publishedAt) }
        : { isPinned: input.isPinned, pinnedAt: resolvePinnedAt(input.isPinned, current.pinnedAt) },
      select: { id: true, updatedAt: true }
    })
    if ('status' in input) await autoSyncPublishedPost(id, input.status).catch(() => null)
    return updated
  } catch (error) {
    handlePostWriteError(error)
  }
}

export type CreatePostInput = z.infer<typeof createPostSchema>
export type UpdatePostInput = z.infer<typeof updatePostSchema>

export async function createPost(input: CreatePostInput, transaction?: Prisma.TransactionClient) {
  const client = transaction || prisma
  const slug = await resolvePostSlug(input.slug, client)
  const cover = await resolvePostCover(input.cover)

  try {
    const created = await client.post.create({
      data: {
        title: input.title,
        slug,
        summary: input.summary,
        content: input.content,
        cover,
        categoryId: input.categoryId,
        status: input.status,
        publishedAt: resolvePublishedAt(input.status),
        seoTitle: input.seoTitle,
        seoDescription: input.seoDescription,
        isPinned: input.isPinned,
        pinnedAt: resolvePinnedAt(input.isPinned),
        tags: {
          create: normalizeTagIds(input.tagIds).map((tagId) => ({ tagId }))
        }
      }
    })
    if (!transaction) await autoSyncPublishedPost(created.id, input.status).catch(() => null)
    return created
  } catch (error) {
    handlePostWriteError(error)
  }
}

export async function updatePost(id: number, input: UpdatePostInput) {
  const current = await prisma.post.findUnique({ where: { id } })

  if (!current) {
    throw createPostNotFoundError()
  }

  const slug = normalizePostSlug(input.slug)
  const isPinned = input.isPinned ?? current.isPinned ?? false
  const cover = await resolvePostCover(input.cover, id)

  if (!slug) {
    throw badRequest('文章别名不能为空')
  }

  try {
    const updated = await prisma.post.update({
      where: { id, ...(input.expectedUpdatedAt ? { updatedAt: new Date(input.expectedUpdatedAt) } : {}) },
      data: {
        title: input.title,
        slug,
        summary: input.summary,
        content: input.content,
        cover,
        categoryId: input.categoryId,
        status: input.status,
        publishedAt: resolvePublishedAt(input.status, current.publishedAt),
        seoTitle: input.seoTitle,
        seoDescription: input.seoDescription,
        isPinned,
        pinnedAt: resolvePinnedAt(isPinned, current.pinnedAt),
        tags: {
          deleteMany: {},
          create: normalizeTagIds(input.tagIds).map((tagId) => ({ tagId }))
        }
      }
    })
    await autoSyncPublishedPost(id, input.status).catch(() => null)
    return updated
  } catch (error) {
    handlePostWriteError(error)
  }
}

async function resolvePostCover(cover: string | null | undefined, excludePostId?: number) {
  const specifiedCover = cover?.trim()
  return specifiedCover || await getRandomCoverUrl(excludePostId)
}

export async function autoSyncPublishedPost(postId: number, status: PostStatus) {
  if (status !== PostStatus.PUBLISHED) {
    await refreshKnowledgeDocumentState(postId).catch(() => null)
    return
  }

  const existing = await prisma.knowledgeDocument.findUnique({ where: { postId }, select: { enabled: true } })
  if (existing && !existing.enabled) return
  const document = !existing
    ? await setKnowledgeEnabled(postId, true, true)
    : await refreshKnowledgeDocumentState(postId)
  if (document?.enabled === false || document?.status === 'SYNCED') return
  await queueKnowledgePostSync(postId)
}

export async function deletePost(id: number) {
  try {
    await prisma.post.delete({ where: { id } })
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
      throw createPostNotFoundError()
    }

    throw error
  }
}

async function resolvePostSlug(value?: string | null, client: Prisma.TransactionClient = prisma) {
  const customSlug = value ? normalizePostSlug(value) : ''

  if (customSlug) {
    return customSlug
  }

  for (let attempt = 0; attempt < 8; attempt += 1) {
    const slug = createRandomPostSlug()
    const exists = await client.post.findUnique({ where: { slug }, select: { id: true } })

    if (!exists) {
      return slug
    }
  }

  return createRandomPostSlug(12)
}

function resolvePublishedAt(status: PostStatus, currentPublishedAt?: Date | null) {
  if (status !== PostStatus.PUBLISHED) {
    return null
  }

  return currentPublishedAt || new Date()
}

function resolvePinnedAt(isPinned: boolean, currentPinnedAt?: Date | null) {
  if (!isPinned) {
    return null
  }

  return currentPinnedAt || new Date()
}

function normalizeTagIds(tagIds: number[]) {
  return [...new Set(tagIds)]
}

function handlePostWriteError(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
    throw conflict('文章已被其他操作修改，请保留当前编辑内容并刷新后重试')
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
    throw conflict('文章别名已存在，请换一个别名后重试')
  }

  throw error
}

function createPostNotFoundError() {
  return notFound('文章不存在')
}
