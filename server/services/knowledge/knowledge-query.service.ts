import { KnowledgeDocumentStatus } from '@prisma/client'
import type { Prisma } from '@prisma/client'
import { z } from 'zod'
import { notFound } from '../../utils/api-error'
import { prisma } from '../../utils/prisma'
import { refreshKnowledgeDocumentState } from './knowledge-state.service'

export const knowledgeListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().optional(),
  status: z.nativeEnum(KnowledgeDocumentStatus).optional()
})

export async function getKnowledgeOverview() {
  const today = new Date()
  today.setHours(0, 0, 0, 0)

  const [documents, files, chunkStats, fileChunkStats, pending, pendingFiles, failed, failedFiles, todayQueries, recentJobs, recentQueries] = await Promise.all([
    prisma.knowledgeDocument.count({ where: { enabled: true } }),
    prisma.knowledgeFile.count({ where: { enabled: true } }),
    prisma.postChunk.aggregate({ _count: { id: true }, _sum: { tokenCount: true }, where: { status: 'ACTIVE' } }),
    prisma.knowledgeFileChunk.aggregate({ _count: { id: true }, _sum: { tokenCount: true }, where: { status: 'ACTIVE' } }),
    prisma.knowledgeDocument.count({ where: { enabled: true, status: { in: ['PENDING', 'STALE'] } } }),
    prisma.knowledgeFile.count({ where: { enabled: true, status: { in: ['PENDING', 'STALE'] } } }),
    prisma.knowledgeDocument.count({ where: { enabled: true, status: 'FAILED' } }),
    prisma.knowledgeFile.count({ where: { enabled: true, status: 'FAILED' } }),
    prisma.ragQueryLog.count({ where: { createdAt: { gte: today } } }),
    prisma.knowledgeSyncJob.findMany({ take: 6, orderBy: { createdAt: 'desc' }, include: { post: { select: { title: true } }, knowledgeFile: { select: { name: true } } } }),
    prisma.ragQueryLog.findMany({ take: 6, orderBy: { createdAt: 'desc' }, select: { id: true, question: true, status: true, durationMs: true, createdAt: true } })
  ])

  return {
    stats: {
      documents,
      files,
      chunks: chunkStats._count.id + fileChunkStats._count.id,
      tokens: (chunkStats._sum.tokenCount || 0) + (fileChunkStats._sum.tokenCount || 0),
      pending: pending + pendingFiles,
      failed: failed + failedFiles,
      todayQueries
    },
    recentJobs,
    recentQueries
  }
}

export async function listKnowledgeDocuments(input: z.infer<typeof knowledgeListQuerySchema>) {
  const where: Prisma.KnowledgeDocumentWhereInput = {
    ...(input.status ? { status: input.status } : {}),
    ...(input.search ? { post: { title: { contains: input.search, mode: 'insensitive' } } } : {})
  }
  const [items, total] = await Promise.all([
    prisma.knowledgeDocument.findMany({
      where,
      include: { post: { select: { id: true, title: true, slug: true, status: true, updatedAt: true } } },
      orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
      skip: (input.page - 1) * input.pageSize,
      take: input.pageSize
    }),
    prisma.knowledgeDocument.count({ where })
  ])
  return { items, total, page: input.page, pageSize: input.pageSize }
}

export async function getKnowledgeDocument(postId: number) {
  await refreshKnowledgeDocumentState(postId)
  const document = await prisma.knowledgeDocument.findUnique({
    where: { postId },
    include: { post: { select: { id: true, title: true, slug: true, status: true, updatedAt: true } } }
  })
  if (!document) throw notFound('文章尚未加入知识库')
  const chunks = await prisma.postChunk.findMany({
    where: { postId },
    orderBy: { chunkIndex: 'asc' },
    select: { id: true, chunkIndex: true, headingPath: true, content: true, contentHash: true, tokenCount: true, status: true, indexedAt: true }
  })
  return { ...document, chunks }
}

export async function listKnowledgeJobs() {
  return prisma.knowledgeSyncJob.findMany({ take: 100, orderBy: { createdAt: 'desc' }, include: { post: { select: { title: true } }, knowledgeFile: { select: { name: true } } } })
}

export async function listRagQueryLogs() {
  return prisma.ragQueryLog.findMany({ take: 100, orderBy: { createdAt: 'desc' }, include: { user: { select: { username: true } } } })
}
