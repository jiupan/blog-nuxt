import { PostStatus, Prisma } from '@prisma/client'
import { z } from 'zod'
import { renderPostMarkdown } from './post-render'
import { prisma } from '~~/server/utils/prisma'
import { normalizePostSlug } from '~~/server/utils/slug'
import { notFound } from '~~/server/utils/api-error'
import { getAdminPostRelations, getPostRelations } from '~~/server/services/related-posts/relation.service'
import { buildPublishedPostWhere } from './post-visibility'

export { buildPublishedPostWhere }

const postInclude = {
  category: true,
  tags: { include: { tag: true } }
} satisfies Prisma.PostInclude
const adminPostInclude = { ...postInclude, knowledgeDocument: true } satisfies Prisma.PostInclude

const cardSelect = {
  id: true, title: true, slug: true, cover: true, summary: true,
  publishedAt: true, createdAt: true, isPinned: true, pinnedAt: true, viewCount: true,
  categoryId: true, category: { select: { id: true, name: true, slug: true } },
  tags: { select: { tag: { select: { id: true, name: true, slug: true } } } }
} satisfies Prisma.PostSelect

export const postOptionsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(1000000).default(1),
  title: z.string().trim().max(200).default(''),
  id: z.coerce.number().int().positive().optional()
})

export async function listPostOptions({ page, title, id }: z.infer<typeof postOptionsQuerySchema>) {
  const pageSize = 15
  const where = buildPublishedPostWhere({
    ...(id ? { id } : {}),
    ...(title ? { title: { contains: title, mode: 'insensitive' } } : {})
  })
  const [items, total] = await Promise.all([
    prisma.post.findMany({
      where, select: { id: true, title: true },
      orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }],
      skip: (page - 1) * pageSize, take: pageSize
    }),
    prisma.post.count({ where })
  ])
  return { items, page, pageSize, total }
}

export function countPublicPosts() {
  return prisma.post.count({ where: buildPublishedPostWhere() })
}

export const publicPostListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(10),
  keyword: z.string().optional().default(''),
  category: z.string().optional().default(''),
  tag: z.string().optional().default(''),
  sort: z.enum(['popular']).optional()
})

export const publicArchiveQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(10),
  keyword: z.string().optional().default(''),
  category: z.string().optional().default(''),
  year: z.coerce.number().int().min(1970).max(9999).optional()
})

export const adminPostListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(8),
  status: z.string().optional(),
  search: z.string().optional(),
  categoryId: z.coerce.number().int().min(1).optional(),
  tagId: z.coerce.number().int().min(1).optional(),
  sort: z.string().optional().default('createdAt_desc')
})

export type PublicPostListQuery = z.infer<typeof publicPostListQuerySchema>
export type PublicArchiveQuery = z.infer<typeof publicArchiveQuerySchema>
export type AdminPostListQuery = z.infer<typeof adminPostListQuerySchema>

export const publicPostDefaultOrder: Prisma.PostOrderByWithRelationInput[] = [
  { isPinned: 'desc' },
  { pinnedAt: { sort: 'desc', nulls: 'last' } },
  { publishedAt: { sort: 'desc', nulls: 'last' } },
  { id: 'desc' }
]

async function listPublicCards(
  where: Prisma.PostWhereInput,
  { page, pageSize, keyword }: PublicPostListQuery | PublicArchiveQuery,
  orderBy = publicPostDefaultOrder
) {
  const rows = prisma.post.findMany({
    where, select: cardSelect, orderBy, skip: (page - 1) * pageSize, take: pageSize
  })
  // A short first page already gives the exact count. Avoid a second content or tag scan.
  if (page === 1 && (keyword.trim() || where.tags || where.category)) {
    const items = await rows
    const total = items.length < pageSize ? items.length : await prisma.post.count({ where })
    return [items, total] as const
  }
  return Promise.all([rows, prisma.post.count({ where })])
}

export async function listPublicPosts(query: PublicPostListQuery) {
  const page = query.page
  const pageSize = query.pageSize
  const category = query.category.trim()
  const tag = query.tag.trim()
  const where = buildPublishedPostWhere({
    ...publicPostKeywordFilter(query.keyword),
    ...(category ? { category: { slug: category } } : {}),
    ...(tag ? { tags: { some: { tag: { slug: tag } } } } : {})
  })

  const [items, total] = await listPublicCards(where, query, query.sort === 'popular'
    ? [{ viewCount: 'desc' }, { publishedAt: 'desc' }, { id: 'desc' }]
    : publicPostDefaultOrder)

  return {
    items: items.map(mapPostTags),
    total,
    page,
    pageSize
  }
}

export async function listPublicArchive(query: PublicArchiveQuery) {
  const now = new Date()
  const category = query.category.trim()
  const where = buildPublishedPostWhere({
    ...publicPostKeywordFilter(query.keyword),
    ...(category ? { category: { slug: category } } : {})
  }, now)

  if (query.year !== undefined) {
    where.publishedAt = {
      gte: new Date(Date.UTC(query.year, 0, 1, -8)),
      lt: new Date(Date.UTC(query.year + 1, 0, 1, -8)),
      lte: now
    }
  }

  const [[items, total], yearRows] = await Promise.all([
    listPublicCards(where, query),
    prisma.$queryRaw<Array<{ year: number }>>(Prisma.sql`
      SELECT DISTINCT EXTRACT(YEAR FROM "publishedAt" + INTERVAL '8 hours')::int AS "year"
      FROM "Post"
      WHERE "status" = ${PostStatus.PUBLISHED}::"PostStatus"
        AND "publishedAt" IS NOT NULL
        AND "publishedAt" <= ${now}
      ORDER BY "year" DESC
    `)
  ])

  return {
    items: items.map(mapPostTags),
    total,
    page: query.page,
    pageSize: query.pageSize,
    years: yearRows.map(row => row.year)
  }
}

function publicPostKeywordFilter(rawKeyword: string): Prisma.PostWhereInput {
  const keyword = rawKeyword.trim()
  if (!keyword) return {}
  return {
    OR: [
      { title: { contains: keyword, mode: 'insensitive' } },
      { summary: { contains: keyword, mode: 'insensitive' } },
      { content: { contains: keyword, mode: 'insensitive' } }
    ]
  }
}

export async function getPublicPostDetail(rawSlug: string) {
  const slug = normalizePostSlug(rawSlug)
  const now = new Date()
  const post = await prisma.post.findFirst({
    where: buildPublishedPostWhere({ slug }, now),
    include: postInclude
  }) ?? await prisma.post.findFirst({
    where: buildPublishedPostWhere({ slugRecords: { some: { slug } } }, now),
    include: postInclude
  })

  if (!post) {
    throw notFound('文章不存在')
  }

  const [previous, next, rendered, relations] = await Promise.all([
    findAdjacentPublicPost(post, 'previous', now),
    findAdjacentPublicPost(post, 'next', now),
    renderPostMarkdown(post.content),
    getPostRelations(post.id)
  ])

  return {
    ...mapPostTags(post),
    rendered,
    previous,
    next,
    relations
  }
}

export async function getPublishedPostById(postId: number) {
  const post = await prisma.post.findFirst({
    where: buildPublishedPostWhere({ id: postId }),
    include: postInclude
  })

  if (!post) {
    throw notFound('文章不存在或尚未发布')
  }

  return post
}

export async function listSitemapPosts() {
  return prisma.post.findMany({
    where: buildPublishedPostWhere(),
    select: {
      slug: true,
      contentUpdatedAt: true
    }
  })
}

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

function findAdjacentPublicPost(
  post: { id: number, publishedAt: Date | null },
  direction: 'previous' | 'next',
  now: Date
) {
  if (!post.publishedAt) return null
  const isPrevious = direction === 'previous'

  return prisma.post.findFirst({
    where: buildPublishedPostWhere({
      OR: [
        { publishedAt: isPrevious ? { gt: post.publishedAt } : { lt: post.publishedAt } },
        {
          publishedAt: post.publishedAt,
          id: isPrevious ? { gt: post.id } : { lt: post.id }
        }
      ]
    }, now),
    orderBy: [
      { publishedAt: isPrevious ? 'asc' : 'desc' },
      { id: isPrevious ? 'asc' : 'desc' }
    ],
    select: { title: true, slug: true }
  })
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

type TaggedPost = { tags: { tag: { id: number, name: string, slug: string } }[] }

function mapPostTags<T extends TaggedPost>(post: T): Omit<T, 'tags'> & { tags: Array<T['tags'][number]['tag']> } {
  return {
    ...post,
    tags: post.tags.map((item) => item.tag)
  }
}
