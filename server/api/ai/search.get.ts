import { parseRequest } from '~~/server/utils/api-error'
import { z } from 'zod'
import { withAiUsage } from '~~/server/utils/ai-usage'
import { ok } from '~~/server/utils/response'
import { setCacheControl } from '~~/server/utils/cache-control'
import { searchPostChunks } from '~~/server/services/rag/retrieval.service'

const querySchema = z.object({
  q: z.string().min(1),
  categoryId: z.coerce.number().int().min(1).optional(),
  tagId: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(20).default(10)
})

export default defineEventHandler(async (event) => {
  setCacheControl(event, 'private-no-store')
  const query = parseRequest(querySchema, getQuery(event))
  const items = await withAiUsage(event, 'semantic-search', user => {
    return searchPostChunks({
      includePrivateFiles: user.role === 'ADMIN',
      query: query.q,
      categoryId: query.categoryId,
      tagId: query.tagId,
      limit: query.limit
    })
  })

  return ok({
    items,
    total: items.length
  })
})
