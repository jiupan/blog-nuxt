import { PostStatus, Prisma } from '@prisma/client'
import { z } from 'zod'
import { prisma } from '../../utils/prisma'
import { buildPublishedPostWhere } from './post-visibility'
import { publicPostDefaultOrder, mapPostTags } from './post-fields'

export { publicPostDefaultOrder } from './post-fields'
export { adminPostListQuerySchema, type AdminPostListQuery, listAdminPosts, getAdminPostDetail } from './admin-post-query.service'
export { getPublicPostDetail } from './post-detail.service'
export { getPublishedPostById } from './published-post.service'

export { buildPublishedPostWhere }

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

export type PublicPostListQuery = z.infer<typeof publicPostListQuerySchema>

export type PublicArchiveQuery = z.infer<typeof publicArchiveQuerySchema>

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

export async function listSitemapPosts() {
  return prisma.post.findMany({
    where: buildPublishedPostWhere(),
    select: {
      slug: true,
      contentUpdatedAt: true
    }
  })
}
