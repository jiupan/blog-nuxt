import { withAiUsage } from '~~/server/utils/ai-usage'
import { parseRequest } from '~~/server/utils/api-error'
import { ok } from '~~/server/utils/response'
import { aiPostIdSchema } from '~~/server/services/ai/post-input.schema'
import { summarizePublishedPost } from '~~/server/services/ai/post-tools.service'

export default defineEventHandler(async (event) => {
  const { postId } = parseRequest(aiPostIdSchema, await readBody(event))
  const result = await withAiUsage(event, 'article-summary', () => summarizePublishedPost(postId))
  return ok(result)
})
