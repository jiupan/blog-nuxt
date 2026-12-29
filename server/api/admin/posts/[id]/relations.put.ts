import { z } from 'zod'
import { requireAdmin } from '~~/server/utils/auth'
import { ok } from '~~/server/utils/response'
import { badRequest, parseRequest } from '~~/server/utils/api-error'
import { relationSources, relationTypes } from '~~/shared/post-relations'
import { savePostRelations } from '~~/server/services/related-posts/relation.service'

const bodySchema = z.object({
  items: z.array(z.object({
    relatedPostId: z.number().int().positive(),
    type: z.enum(relationTypes),
    reason: z.string().max(160).optional().nullable(),
    sort: z.number().int().min(0),
    source: z.enum(relationSources).optional().default('AI')
  })).max(12).default([])
})

export default defineEventHandler(async (event) => {
  await requireAdmin(event)
  const postId = Number(getRouterParam(event, 'id'))

  if (!Number.isInteger(postId) || postId <= 0) {
    throw badRequest('文章 ID 不正确')
  }

  const body = parseRequest(bodySchema, await readBody(event))
  const relations = await savePostRelations(postId, body.items)

  return ok(relations, '关联文章已保存')
})
