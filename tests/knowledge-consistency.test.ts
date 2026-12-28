import { beforeEach, expect, it, vi } from 'vitest'

const { prisma, prepare, replace } = vi.hoisted(() => ({
  prisma: {
    post: { findUnique: vi.fn() },
    knowledgeDocument: { findMany: vi.fn(), count: vi.fn(), updateMany: vi.fn() },
    $transaction: vi.fn()
  },
  prepare: vi.fn(),
  replace: vi.fn()
}))

vi.mock('../server/utils/prisma', () => ({ prisma }))
vi.mock('../server/services/rag/indexer.service', () => ({
  preparePostIndex: prepare,
  hashPostKnowledgeSource: (post: { content: string }) => post.content
}))
vi.mock('../server/services/rag/post-chunk.repository', () => ({ replacePostChunks: replace }))
vi.mock('../server/services/knowledge-files/knowledge-file.service', () => ({ syncKnowledgeFileContent: vi.fn() }))
const { executeKnowledgePostSync, rebuildPublishedPostIndex, listKnowledgeDocuments } = await import('../server/services/knowledge/knowledge.service')

const post = { id: 7, status: 'PUBLISHED', content: 'original', slug: 'original' }
beforeEach(() => {
  vi.resetAllMocks()
  prisma.post.findUnique.mockResolvedValue(post)
  prisma.$transaction.mockImplementation(fn => fn(prisma))
  prepare.mockResolvedValue({ chunks: [{ tokenCount: 3 }], embeddings: [[1]], embeddingModel: 'test', embeddingDim: 1 })
})

it('reads only the requested knowledge page without refreshing every document or updating chunks', async () => {
  prisma.knowledgeDocument.findMany.mockResolvedValue([{ id: 101 }])
  prisma.knowledgeDocument.count.mockResolvedValue(101)
  const result = await listKnowledgeDocuments({ page: 6, pageSize: 20 })
  expect(result).toMatchObject({ items: [{ id: 101 }], total: 101 })
  expect(prisma.knowledgeDocument.findMany).toHaveBeenCalledTimes(1)
  expect(prisma.knowledgeDocument.findMany).toHaveBeenCalledWith(expect.objectContaining({ skip: 100, take: 20 }))
  expect(prisma.post.findUnique).not.toHaveBeenCalled()
  expect(prisma.knowledgeDocument.updateMany).not.toHaveBeenCalled()
})

it('skips a queued sync disabled before the worker starts', async () => {
  prisma.knowledgeDocument.updateMany.mockResolvedValue({ count: 0 })
  await expect(executeKnowledgePostSync(7)).resolves.toBeNull()
  expect(prisma.knowledgeDocument.updateMany).toHaveBeenCalledWith({
    where: { postId: 7, enabled: true },
    data: { status: 'SYNCING', sourceHash: 'original', lastError: null }
  })
  expect(prepare).not.toHaveBeenCalled()
})

it('does not commit chunks after a disable during embedding', async () => {
  prisma.knowledgeDocument.updateMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 })
  await expect(executeKnowledgePostSync(7)).resolves.toBeNull()
  expect(prisma.knowledgeDocument.updateMany.mock.calls[1]?.[0].where).toEqual({
    postId: 7, enabled: true, status: 'SYNCING', sourceHash: 'original'
  })
  expect(replace).not.toHaveBeenCalled()
})

it('rejects stale source content inside the commit transaction before deleting existing chunks', async () => {
  prisma.knowledgeDocument.updateMany.mockResolvedValue({ count: 1 })
  prisma.post.findUnique.mockResolvedValueOnce(post).mockResolvedValueOnce({ ...post, content: 'edited' })
  await expect(executeKnowledgePostSync(7)).rejects.toThrow('文章在同步期间发生更新')
  expect(replace).not.toHaveBeenCalled()
})

it('restricts legacy rebuild to eligible documents and uses the same transaction for chunks', async () => {
  prisma.knowledgeDocument.findMany.mockResolvedValue([{ postId: 7 }])
  prisma.knowledgeDocument.updateMany.mockResolvedValue({ count: 1 })
  await expect(rebuildPublishedPostIndex()).resolves.toEqual({
    indexedPosts: 1, chunks: 1, embeddingModel: 'test', embeddingDim: 1
  })
  expect(prisma.knowledgeDocument.findMany).toHaveBeenCalledWith({
    where: { enabled: true, post: { status: 'PUBLISHED', publishedAt: { lte: expect.any(Date) } } },
    select: { postId: true }
  })
  expect(replace).toHaveBeenCalledWith(prisma, 7, [{ tokenCount: 3 }], [[1]], 'test', 1)
})
