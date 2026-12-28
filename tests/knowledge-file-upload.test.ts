import { expect, it, vi } from 'vitest'
import { createKnowledgeFile } from '../server/services/knowledge-files/knowledge-file.service'

const { db, tx, writeFile, rm } = vi.hoisted(() => {
  const tx = {
    knowledgeFile: { create: vi.fn() },
    knowledgeSyncJob: { findFirst: vi.fn(), create: vi.fn() }
  }
  return {
    db: {
      knowledgeFile: { findFirst: vi.fn() },
      $transaction: vi.fn(callback => callback(tx))
    },
    tx,
    writeFile: vi.fn(),
    rm: vi.fn().mockResolvedValue(undefined)
  }
})

vi.mock('../server/utils/prisma', () => ({ prisma: db }))
vi.mock('node:fs/promises', async importOriginal => ({
  ...await importOriginal<typeof import('node:fs/promises')>(), mkdir: vi.fn(), writeFile, rm
}))

it('creates a private file and job in one transaction and cleans up a failed enqueue before retry', async () => {
  vi.stubGlobal('useRuntimeConfig', () => ({ knowledgeFileDir: 'mock-storage' }))
  try {
    const upload = { filename: 'example.txt', type: 'text/plain', data: Buffer.from('example') }
    tx.knowledgeFile.create.mockResolvedValue({ id: 9 })
    tx.knowledgeSyncJob.create.mockRejectedValueOnce(new Error('queue unavailable')).mockResolvedValueOnce({ id: 21 })
    await expect(createKnowledgeFile(upload)).rejects.toThrow('queue unavailable')
    expect(rm).toHaveBeenCalledWith(writeFile.mock.calls[0]?.[0], { force: true })
    await expect(createKnowledgeFile(upload)).resolves.toEqual({ id: 9 })
    expect(db.$transaction).toHaveBeenCalledTimes(2)
    expect(tx.knowledgeFile.create).toHaveBeenCalledWith({ data: expect.objectContaining({ readerVisible: false }) })
    expect(tx.knowledgeSyncJob.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ type: 'FILE_SYNC', knowledgeFileId: 9 })
    })
    expect(rm).toHaveBeenCalledTimes(1)
  } finally {
    vi.unstubAllGlobals()
  }
})
