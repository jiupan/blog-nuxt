import { withAiUsage } from '~~/server/utils/ai-usage'
import { parseRequest } from '~~/server/utils/api-error'
import { ok } from '~~/server/utils/response'
import { aiPostIdSchema } from '~~/server/services/ai/post-input.schema'
import { recommendForPublishedPost } from '~~/server/services/related-posts/recommendation.service'

export default defineEventHandler(async (event) => {
  const { postId } = parseRequest(aiPostIdSchema, await readBody(event))
  const result = await withAiUsage(event, 'article-recommend', () => recommendForPublishedPost(postId))
  return ok(result)
})
