import { afterEach, expect, it, vi } from 'vitest'
import { formatArchiveDate, postTimeZone } from '../app/utils/post-date'
import { recordPostView } from '../server/services/posts/post-view.service'
import { renderPostMarkdown } from '../server/services/posts/post-render'
import { getPublicPostDetail } from '../server/services/posts/post-query.service'

const db = vi.hoisted(() => ({
  $queryRaw: vi.fn(),
  post: { findFirst: vi.fn() }
}))
vi.mock('../server/utils/prisma', () => ({ prisma: db }))
vi.mock('../server/services/related-posts/relation.service', () => ({ getPostRelations: vi.fn(async () => []) }))

afterEach(() => {
  vi.useRealTimers()
  vi.clearAllMocks()
})

it('keeps the calendar year and article date aligned across midnight in UTC+8', () => {
  expect(formatArchiveDate('2025-12-31T15:59:59.999Z')).toBe('2025年12月31日')
  const newYear = new Date('2025-12-31T16:00:00Z')
  expect(formatArchiveDate(newYear)).toBe('2026年01月01日')
  expect(new Intl.DateTimeFormat('zh-CN', { timeZone: postTimeZone, year: 'numeric' }).format(newYear)).toContain('2026')
})

it('deduplicates concurrent views and expires reservations after 30 minutes', async () => {
  vi.useFakeTimers()
  db.$queryRaw.mockResolvedValueOnce([{ viewCount: 124 }]).mockResolvedValueOnce([{ viewCount: 125 }])
  expect(await Promise.all([recordPostView('a', 'x'), recordPostView('a', 'x')])).toEqual([124, null])
  vi.advanceTimersByTime(1800000)
  expect(await recordPostView('a', 'x')).toBe(125)
  expect(db.$queryRaw).toHaveBeenCalledTimes(2)
})

it('allows another attempt after a counter outage or a missing post', async () => {
  db.$queryRaw.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce([]).mockResolvedValueOnce([{ viewCount: 1 }])
  await expect(recordPostView('b', 'x')).rejects.toThrow('offline')
  expect(await recordPostView('b', 'x')).toBeNull()
  expect(await recordPostView('b', 'x')).toBe(1)
})

it('reuses only matching sanitized bodies and invalidates on edits', async () => {
  const [a, b] = await Promise.all([renderPostMarkdown('before'), renderPostMarkdown('before')])
  expect(a).toBe(b)
  expect(await renderPostMarkdown('before')).toBe(a)
  const changed = await renderPostMarkdown('after <script>alert(1)</script> ![x](javascript:alert(1))')
  expect(changed.html).toContain('after')
  expect(changed.html).not.toMatch(/<script|src="javascript:/i)
})

it('resolves an old encoded slug to the latest published article without writing a view', async () => {
  const publishedAt = new Date('2025-12-31T16:00:00Z')
  const post = { slug: 'latest', id: 14, tags: [], content: 'test', createdAt: new Date(0), publishedAt }
  db.post.findFirst.mockResolvedValueOnce(null).mockResolvedValueOnce(post).mockResolvedValue(null)
  expect((await getPublicPostDetail(encodeURIComponent('中文.html'))).slug).toBe('latest')
  const calls = db.post.findFirst.mock.calls
  expect(calls[1]![0].where).toMatchObject({
    slugRecords: { some: { slug: '中文' } }, status: 'PUBLISHED', publishedAt: { lte: expect.any(Date) }
  })
  expect(calls[2]![0].where.OR).toEqual([{ publishedAt: { gt: publishedAt } }, { publishedAt, id: { gt: 14 } }])
  expect(calls[3]![0].orderBy).toEqual([{ publishedAt: 'desc' }, { id: 'desc' }])
  expect(db.$queryRaw).not.toHaveBeenCalled()
  await expect(getPublicPostDetail('offline')).rejects.toMatchObject({ statusCode: 404 })
})
