import { buildPublishedPostWhere } from '../posts/post-visibility'
import { getKnowledgeErrorMessage } from './knowledge-error'
import { PostStatus } from '@prisma/client'
import { prisma } from '../../utils/prisma'
import { hashPostKnowledgeSource, preparePostIndex, type RebuildIndexResult } from '../rag/indexer.service'
import { replacePostChunks } from '../rag/post-chunk.repository'
import { syncKnowledgeFileContent } from '../knowledge-files/knowledge-file.service'
import { postInclude } from '../posts/post-fields'
import { getIndexablePost } from './knowledge-post'

export async function executeFullKnowledgeSync(
  onProgress: (progress: { completedItems: number, successItems: number, failedItems: number }) => Promise<void>
) {
  const [documents, files] = await Promise.all([
    prisma.knowledgeDocument.findMany({ where: { enabled: true }, select: { postId: true } }),
    prisma.knowledgeFile.findMany({ where: { enabled: true }, select: { id: true } })
  ])
  let successItems = 0
  let failedItems = 0
  for (const { postId } of documents) {
    try {
      await executeKnowledgePostSync(postId)
      successItems += 1
    } catch (error) {
      failedItems += 1
      await prisma.knowledgeDocument.updateMany({ where: { postId, enabled: true }, data: { status: 'FAILED', lastError: getKnowledgeErrorMessage(error) } })
    }
    await onProgress({ completedItems: successItems + failedItems, successItems, failedItems })
  }
  for (const { id } of files) {
    try {
      await syncKnowledgeFileContent(id)
      successItems += 1
    } catch (error) {
      failedItems += 1
      await prisma.knowledgeFile.updateMany({ where: { id, enabled: true }, data: { status: 'FAILED', lastError: getKnowledgeErrorMessage(error) } })
    }
    await onProgress({ completedItems: successItems + failedItems, successItems, failedItems })
  }
  return { completedItems: successItems + failedItems, successItems, failedItems }
}

export async function executeKnowledgePostSync(postId: number) {
  const post = await getIndexablePost(postId)
  const sourceHash = hashPostKnowledgeSource(post)
  const started = await prisma.knowledgeDocument.updateMany({
    where: { postId, enabled: true },
    data: { status: 'SYNCING', sourceHash, lastError: null }
  })
  // A stale queued job must never re-enable an article.
  if (!started.count) return null
  const { chunks, embeddings, embeddingModel, embeddingDim } = await preparePostIndex(post)
  return prisma.$transaction(async tx => {
    // Lock the document before replacing chunks, in the same order as disable.
    const committed = await tx.knowledgeDocument.updateMany({
      where: { postId, enabled: true, status: 'SYNCING', sourceHash },
      data: {
        status: 'SYNCED', indexedHash: sourceHash, chunkCount: chunks.length,
        tokenCount: chunks.reduce((sum, chunk) => sum + chunk.tokenCount, 0),
        embeddingModel, embeddingDim, lastIndexedAt: new Date(), lastError: null
      }
    })
    if (!committed.count) return null
    const latest = await tx.post.findUnique({ where: { id: postId }, include: postInclude })
    if (!latest || latest.status !== PostStatus.PUBLISHED || hashPostKnowledgeSource(latest) !== sourceHash
      || latest.slug !== post.slug || latest.summary !== post.summary) {
      throw new Error('文章在同步期间发生更新，任务将自动重试')
    }
    await replacePostChunks(tx, postId, chunks, embeddings, embeddingModel, embeddingDim)
    return { chunks: chunks.length, embeddingModel, embeddingDim }
  })
}

// Preserve the synchronous, articles-only response of the legacy admin API.
export async function rebuildPublishedPostIndex(): Promise<RebuildIndexResult> {
  const documents = await prisma.knowledgeDocument.findMany({
    where: { enabled: true, post: buildPublishedPostWhere() },
    select: { postId: true }
  })
  const result = { indexedPosts: 0, chunks: 0, embeddingModel: '', embeddingDim: 1536 }
  for (const { postId } of documents) {
    try {
      const index = await executeKnowledgePostSync(postId)
      if (!index) continue
      result.indexedPosts++
      result.chunks += index.chunks
      result.embeddingModel = index.embeddingModel
      result.embeddingDim = index.embeddingDim
    } catch (error) {
      await prisma.knowledgeDocument.updateMany({
        where: { postId, enabled: true, status: 'SYNCING' },
        data: { status: 'FAILED', lastError: getKnowledgeErrorMessage(error) }
      })
      throw error
    }
  }
  return result
}
