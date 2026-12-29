import { badRequest } from '../../utils/api-error'
import { prisma } from '../../utils/prisma'
import { hashPostKnowledgeSource } from '../rag/indexer.service'
import { enqueueKnowledgeJob, finishDisabledJobs } from './knowledge-job.service'
import { getIndexablePost, getExistingPost } from './knowledge-post'

export {
  knowledgeListQuerySchema,
  getKnowledgeOverview,
  listKnowledgeDocuments,
  getKnowledgeDocument,
  listKnowledgeJobs,
  listRagQueryLogs
} from './knowledge-query.service'
export { executeFullKnowledgeSync, executeKnowledgePostSync, rebuildPublishedPostIndex } from './knowledge-sync.service'

export async function setKnowledgeEnabled(postId: number, enabled: boolean, createOnly = false) {
  const post = enabled ? await getIndexablePost(postId) : await getExistingPost(postId)
  const sourceHash = hashPostKnowledgeSource(post)

  if (!enabled) {
    await prisma.$transaction([
      prisma.knowledgeDocument.upsert({
        where: { postId },
        create: { postId, enabled: false, status: 'DISABLED', sourceHash },
        update: { enabled: false, status: 'DISABLED', sourceHash, indexedHash: null, chunkCount: 0, tokenCount: 0, lastError: null }
      }),
      finishDisabledJobs({ postId }),
      prisma.postChunk.deleteMany({ where: { postId } })
    ])
  } else {
    await prisma.knowledgeDocument.upsert({
      where: { postId },
      create: { postId, enabled: true, status: 'PENDING', sourceHash },
      update: createOnly ? {} : { enabled: true, sourceHash, status: 'PENDING', lastError: null }
    })
  }

  return prisma.knowledgeDocument.findUnique({ where: { postId } })
}

export async function syncKnowledgePost(postId: number) {
  await getIndexablePost(postId)
  const document = await prisma.knowledgeDocument.findUnique({ where: { postId } })
  if (!document?.enabled) throw badRequest('请先启用该文章的知识库索引')
  return enqueueKnowledgeJob({ type: 'SINGLE_POST', postId, totalItems: 1 })
}

export async function queueKnowledgePostSync(postId: number) {
  return enqueueKnowledgeJob({ type: 'SINGLE_POST', postId, totalItems: 1 })
}

export async function queueAllKnowledgeDocumentsSync() {
  const [documents, files] = await Promise.all([
    prisma.knowledgeDocument.count({ where: { enabled: true } }),
    prisma.knowledgeFile.count({ where: { enabled: true } })
  ])
  return enqueueKnowledgeJob({ type: 'FULL_REBUILD', totalItems: documents + files })
}
