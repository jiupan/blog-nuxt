import { chunkPost, hashPostKnowledgeSource, type ChunkInputPost } from './chunker.service'
import { embedTexts, resolveEmbeddingConfig } from '~~/server/services/embeddings/embedding.service'
import { getPostChunkIndexStats } from './post-chunk.repository'

export type RebuildIndexResult = {
  indexedPosts: number
  chunks: number
  embeddingModel: string
  embeddingDim: number
}

export async function preparePostIndex(post: ChunkInputPost) {
  const chunks = chunkPost(post)
  const embeddingConfig = await resolveEmbeddingConfig()

  // Keep batches compatible with embedding providers that accept at most 10 inputs.
  const batchSize = 10
  const allEmbeddings: number[][] = []
  for (let offset = 0; offset < chunks.length; offset += batchSize) {
    const batch = chunks.slice(offset, offset + batchSize)
    const { embeddings } = await embedTexts(batch.map((chunk) => chunk.embeddingText))

    allEmbeddings.push(...embeddings)
  }

  return {
    chunks,
    embeddings: allEmbeddings,
    embeddingModel: embeddingConfig.model,
    embeddingDim: embeddingConfig.dimensions
  }
}

export { hashPostKnowledgeSource }

export async function getIndexStatus() {
  const stats = await getPostChunkIndexStats()

  return {
    indexedPosts: stats.indexedPostCount,
    chunks: stats.chunkCount,
    staleChunks: stats.staleCount,
    lastIndexedAt: stats.lastIndexedAt,
    models: stats.models
  }
}
