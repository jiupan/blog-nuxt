import { requireAdmin } from '~~/server/utils/auth'
import { parseRequest } from '~~/server/utils/api-error'
import { ok } from '~~/server/utils/response'
import { editorRecommendationSchema } from '~~/server/services/ai/post-input.schema'
import { recommendRelatedPosts } from '~~/server/services/related-posts/recommendation.service'

export default defineEventHandler(async (event) => {
  await requireAdmin(event)
  const body = parseRequest(editorRecommendationSchema, await readBody(event))
  return ok(await recommendRelatedPosts(body))
})
