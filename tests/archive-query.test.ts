import { beforeEach, describe, expect, it, vi } from 'vitest'

const { prismaMock } = vi.hoisted(() => ({
  prismaMock: {
    $queryRaw: vi.fn(),
    post: {
      findMany: vi.fn(),
      count: vi.fn()
    }
  }
}))

vi.mock('~~/server/utils/prisma', () => ({ prisma: prismaMock }))
vi.mock('~~/server/utils/markdown', () => ({ renderMarkdown: vi.fn() }))
vi.mock('~~/server/utils/slug', () => ({ normalizePostSlug: vi.fn((value: string) => value) }))
vi.mock('~~/server/utils/api-error', () => ({ notFound: vi.fn() }))
vi.mock('~~/server/services/related-posts/relation.service', () => ({
  getAdminPostRelations: vi.fn(),
  getPostRelations: vi.fn()
}))

const {
  listPublicArchive, publicArchiveQuerySchema, listPostOptions, postOptionsQuerySchema,
  publicPostListQuerySchema, listPublicPosts, countPublicPosts
} = await import('../server/services/posts/post-query.service')

describe('public archive query', () => {
  beforeEach(() => vi.clearAllMocks())

  it('keeps full-text matching but only fetches card fields and counts without loading posts', async () => {
    prismaMock.post.count.mockResolvedValue(65)
    prismaMock.post.findMany.mockResolvedValue([])
    await expect(countPublicPosts()).resolves.toBe(65)
    expect(prismaMock.post.findMany).not.toHaveBeenCalled()
    const result = await listPublicPosts(publicPostListQuerySchema.parse({ keyword: 'needle' }))
    expect(result.total).toBe(0)
    expect(prismaMock.post.count).toHaveBeenCalledTimes(1) // Only countPublicPosts above.
    const { select, where, include } = prismaMock.post.findMany.mock.calls[0]![0]
    expect(prismaMock.post.findMany.mock.calls[0]![0].orderBy.slice(-2)).toEqual([
      { publishedAt: { sort: 'desc', nulls: 'last' } }, { id: 'desc' }
    ])
    expect(where.OR).toContainEqual({ content: { contains: 'needle', mode: 'insensitive' } })
    expect(include).toBeUndefined()
    expect(select).toMatchObject({ id: true, summary: true, title: true, cover: true })
    expect(select).not.toHaveProperty('content')
  })

  it('counts a full tag page but skips a redundant count on short first pages', async () => {
    prismaMock.post.findMany.mockResolvedValueOnce([{ id: 1, tags: [] }]).mockResolvedValueOnce([])
    prismaMock.post.count.mockResolvedValue(8)
    const query = publicPostListQuerySchema.parse({ tag: 'nuxt', pageSize: 1 })
    expect((await listPublicPosts(query)).total).toBe(8)
    expect((await listPublicPosts(query)).total).toBe(0)
    expect(prismaMock.post.count).toHaveBeenCalledTimes(1)
  })

  it('paginates beyond the first 50 titles without loading body text or unpublished posts', async () => {
    prismaMock.post.count.mockResolvedValue(65)
    prismaMock.post.findMany.mockResolvedValue([{ id: 51, title: 'old' }])
    const page = await listPostOptions(postOptionsQuerySchema.parse({ page: '4', title: ' old ' }))
    expect(page).toMatchObject({ total: 65, page: 4, pageSize: 15 })
    expect(prismaMock.post.findMany).toHaveBeenCalledWith({
      where: { status: 'PUBLISHED', publishedAt: { lte: expect.any(Date) }, title: { contains: 'old', mode: 'insensitive' } },
      orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }],
      skip: 45, take: 15, select: { id: true, title: true }
    })
  })

  it('uses ten items per page by default and validates the year', () => {
    expect(publicArchiveQuerySchema.parse({})).toMatchObject({ page: 1, pageSize: 10, category: '' })
    expect(() => publicArchiveQuerySchema.parse({ year: 1969 })).toThrow()
  })

  it('filters by category and UTC+8 year, then puts pinned posts before publication date order', async () => {
    const publishedAt = new Date('2025-08-03T10:00:00.000Z')
    prismaMock.post.findMany.mockResolvedValueOnce([{
        id: 9,
        title: 'Archive item',
        slug: 'archive-item',
        publishedAt,
        tags: [{ tag: { id: 1, name: 'Nuxt', slug: 'nuxt' } }]
      }])
    prismaMock.post.count.mockResolvedValue(21)
    prismaMock.$queryRaw.mockResolvedValue([{ year: 2026 }, { year: 2025 }])

    const result = await listPublicArchive(publicArchiveQuerySchema.parse({
      page: 2,
      pageSize: 10,
      category: 'engineering',
      keyword: ' Nuxt ',
      year: 2025
    }))

    const itemQuery = prismaMock.post.findMany.mock.calls[0]![0]
    expect(itemQuery.select).not.toHaveProperty('content')
    expect(itemQuery).toMatchObject({
      where: {
        status: 'PUBLISHED',
        category: { slug: 'engineering' },
        OR: [
          { title: { contains: 'Nuxt', mode: 'insensitive' } },
          { summary: { contains: 'Nuxt', mode: 'insensitive' } },
          { content: { contains: 'Nuxt', mode: 'insensitive' } }
        ],
        publishedAt: {
          gte: new Date('2024-12-31T16:00:00.000Z'),
          lt: new Date('2025-12-31T16:00:00.000Z')
        }
      },
      orderBy: [
        { isPinned: 'desc' },
        { pinnedAt: { sort: 'desc', nulls: 'last' } },
        { publishedAt: { sort: 'desc', nulls: 'last' } },
        { id: 'desc' }
      ],
      skip: 10,
      take: 10
    })
    expect(result).toMatchObject({ total: 21, page: 2, pageSize: 10, years: [2026, 2025] })
    expect(result.items[0]?.tags).toEqual([{ id: 1, name: 'Nuxt', slug: 'nuxt' }])
  })
})
