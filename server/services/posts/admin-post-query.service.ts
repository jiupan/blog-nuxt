import { PostStatus, type Prisma } from '@prisma/client'
import { z } from 'zod'
import { prisma } from '../../utils/prisma'
import { notFound } from '../../utils/api-error'
import { getAdminPostRelations } from '../related-posts/relation.service'
import { postInclude, mapPostTags } from './post-fields'

const adminPostInclude = { ...postInclude, knowledgeDocument: true } satisfies Prisma.PostInclude

export const adminPostListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(8),
  status: z.string().optional(),
  search: z.string().optional(),
  categoryId: z.coerce.number().int().min(1).optional(),
  tagId: z.coerce.number().int().min(1).optional(),
  sort: z.string().optional().default('createdAt_desc')
})

export type AdminPostListQuery = z.infer<typeof adminPostListQuerySchema>

export async function listAdminPosts(query: AdminPostListQuery) {
  const page = query.page
  const pageSize = query.pageSize
  const search = query.search?.trim()
  const where: Prisma.PostWhereInput = {}

  if (query.status && Object.values(PostStatus).includes(query.status as PostStatus)) {
    where.status = query.status as PostStatus
  }

  if (search) {
    where.OR = [
      { title: { contains: search } },
      { slug: { contains: search } }
    ]
  }

  if (query.categoryId) {
    where.categoryId = query.categoryId
  }

  if (query.tagId) {
    where.tags = { some: { tagId: query.tagId } }
  }

  const [items, total] = await Promise.all([
    prisma.post.findMany({
      where,
      include: adminPostInclude,
      orderBy: resolveAdminPostOrderBy(query.sort),
      skip: (page - 1) * pageSize,
      take: pageSize
    }),
    prisma.post.count({ where })
  ])

  return {
    items: items.map(mapPostTags),
    total,
    page,
    pageSize
  }
}

export async function getAdminPostDetail(id: number) {
  const [post, relations] = await Promise.all([
    prisma.post.findUnique({
      where: { id },
      include: adminPostInclude
    }),
    getAdminPostRelations(id)
  ])

  if (!post) {
    throw notFound('文章不存在')
  }

  return {
    ...mapPostTags(post),
    tagIds: post.tags.map((item) => item.tagId),
    relations
  }
}

function resolveAdminPostOrderBy(sort: string): Prisma.PostOrderByWithRelationInput | Prisma.PostOrderByWithRelationInput[] {
  switch (sort) {
    case 'pinned_desc':
      return [
        { isPinned: 'desc' },
        { pinnedAt: { sort: 'desc', nulls: 'last' } },
        { updatedAt: 'desc' }
      ]
    case 'createdAt_asc':
      return { createdAt: 'asc' }
    case 'createdAt_desc':
      return { createdAt: 'desc' }
    case 'updatedAt_asc':
      return { updatedAt: 'asc' }
    case 'updatedAt_desc':
      return { updatedAt: 'desc' }
    case 'title_asc':
      return { title: 'asc' }
    case 'title_desc':
      return { title: 'desc' }
    default:
      return { updatedAt: 'desc' }
  }
}
