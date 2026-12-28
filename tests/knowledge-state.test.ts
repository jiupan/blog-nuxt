import { beforeEach, describe, expect, it, vi } from 'vitest'

const { prismaMock, hashPostKnowledgeSourceMock } = vi.hoisted(() => ({
  prismaMock: {
    knowledgeDocument: { findUnique: vi.fn(), updateManyAndReturn: vi.fn() },
    post: { findUnique: vi.fn() },
    postChunk: { updateMany: vi.fn() }
  },
  hashPostKnowledgeSourceMock: vi.fn()
}))

vi.mock('../server/utils/prisma', () => ({ prisma: prismaMock }))
vi.mock('../server/services/rag/chunker.service', () => ({
  hashPostKnowledgeSource: hashPostKnowledgeSourceMock
}))

const { refreshKnowledgeDocumentState } = await import('../server/services/knowledge/knowledge-state.service')

describe('knowledge document state refresh', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    prismaMock.post.findUnique.mockResolvedValue({ id: 1, title: '文章', tags: [] })
  })

  it('preserves a failed state while the failed source is unchanged', async () => {
    const document = { postId: 1, enabled: true, status: 'FAILED', sourceHash: 'current', indexedHash: null }
    prismaMock.knowledgeDocument.findUnique.mockResolvedValue(document)
    hashPostKnowledgeSourceMock.mockReturnValue('current')

    await expect(refreshKnowledgeDocumentState(1)).resolves.toBe(document)
    expect(prismaMock.knowledgeDocument.updateManyAndReturn).not.toHaveBeenCalled()
  })

  it('reads the latest state when a disable races a refresh', async () => {
    const disabled = { postId: 1, enabled: false, status: 'DISABLED' }
    prismaMock.knowledgeDocument.findUnique
      .mockResolvedValueOnce({ postId: 1, enabled: true, status: 'PENDING', sourceHash: 'old', updatedAt: new Date(0) })
      .mockResolvedValueOnce(disabled)
    hashPostKnowledgeSourceMock.mockReturnValue('edited')
    prismaMock.knowledgeDocument.updateManyAndReturn.mockResolvedValue([])
    await expect(refreshKnowledgeDocumentState(1)).resolves.toBe(disabled)
  })

  it('moves a failed document to pending after its source changes', async () => {
    prismaMock.knowledgeDocument.findUnique.mockResolvedValue({
      postId: 1, enabled: true, status: 'FAILED', sourceHash: 'old', indexedHash: null, updatedAt: new Date(0)
    })
    hashPostKnowledgeSourceMock.mockReturnValue('new')
    prismaMock.knowledgeDocument.updateManyAndReturn.mockResolvedValue([{ status: 'PENDING' }])

    await refreshKnowledgeDocumentState(1)

    expect(prismaMock.knowledgeDocument.updateManyAndReturn).toHaveBeenCalledWith({
      where: { postId: 1, enabled: true, updatedAt: new Date(0) },
      data: { sourceHash: 'new', status: 'PENDING' }
    })
  })
})
