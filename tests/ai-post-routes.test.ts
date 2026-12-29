import { afterAll, beforeEach, expect, it, vi } from 'vitest'

const { admin, usage, read, summary, post, category, tag } = vi.hoisted(() => ({
  admin: vi.fn(), usage: vi.fn(), read: vi.fn(), summary: vi.fn(), post: { findFirst: vi.fn() },
  category: { findUnique: vi.fn() }, tag: { findMany: vi.fn() }
}))
vi.mock('../server/utils/auth', () => ({ requireAdmin: admin }))
vi.mock('../server/utils/ai-usage', () => ({ withAiUsage: usage }))
vi.mock('../server/utils/prisma', () => ({ prisma: { post, category, tag } }))
vi.mock('../server/services/ai/summary.service', () => ({ generatePostSummary: summary }))
vi.stubGlobal('defineEventHandler', (handler: unknown) => handler)
vi.stubGlobal('readBody', read)
const { default: editor } = await import('../server/api/admin/ai/summary.post')
const { default: lab } = await import('../server/api/ai/summarize.post')
const event = {} as never

beforeEach(() => {
  vi.resetAllMocks()
  usage.mockImplementation((_event, _feature, work) => work())
  summary.mockResolvedValue({ summary: '结果' })
})
afterAll(() => vi.unstubAllGlobals())

it('authorizes admin requests before accessing a draft', async () => {
  admin.mockRejectedValueOnce(new Error('denied'))
  await expect(editor(event)).rejects.toThrow('denied')
  expect(read).not.toHaveBeenCalled()
  expect(summary).not.toHaveBeenCalled()
})

it('uses unsaved editor content and resolves the selected taxonomy without charging lab usage', async () => {
  read.mockResolvedValue({ title: '草稿', content: '未保存', categoryId: 2, tagIds: [5] })
  category.findUnique.mockResolvedValue({ name: '分类' })
  tag.findMany.mockResolvedValue([{ name: '标签' }])
  await expect(editor(event)).resolves.toMatchObject({ data: { summary: '结果' } })
  expect(summary).toHaveBeenCalledWith({
    title: '草稿', content: '未保存', summary: undefined, category: { name: '分类' }, tags: [{ name: '标签' }]
  })
  expect(usage).not.toHaveBeenCalled()
})

it('restricts the lab to published posts and keeps the summary response envelope', async () => {
  read.mockResolvedValue({ postId: '7', content: '忽略' })
  post.findFirst.mockResolvedValue({ id: 7, title: '标题', slug: 'post', content: '已发布', tags: [] })
  await expect(lab(event)).resolves.toMatchObject({
    data: { post: { id: 7, title: '标题', slug: 'post' }, result: { summary: '结果' } }
  })
  expect(usage).toHaveBeenCalledWith(event, 'article-summary', expect.any(Function))
  expect(post.findFirst.mock.calls[0]?.[0].where).toMatchObject({
    id: 7, status: 'PUBLISHED', publishedAt: { lte: expect.any(Date) }
  })
  expect(summary).toHaveBeenCalledWith(expect.objectContaining({ content: '已发布' }))
})

it('does not invoke the provider for missing or unpublished posts', async () => {
  read.mockResolvedValue({ postId: 7 })
  post.findFirst.mockResolvedValue(null)
  await expect(lab(event)).rejects.toMatchObject({ statusCode: 404 })
  expect(summary).not.toHaveBeenCalled()
})
