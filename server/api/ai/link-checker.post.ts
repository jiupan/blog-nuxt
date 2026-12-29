import { withAiUsage } from '~~/server/utils/ai-usage'
import { parseRequest } from '~~/server/utils/api-error'
import { ok } from '~~/server/utils/response'
import { aiPostIdSchema } from '~~/server/services/ai/post-input.schema'
import { checkPublishedPostLinks } from '~~/server/services/link-checker/post-links.service'

export default defineEventHandler(async (event) => {
  const { postId } = parseRequest(aiPostIdSchema, await readBody(event))
  const result = await withAiUsage(event, 'dead-link-checker', () => checkPublishedPostLinks(postId, useRuntimeConfig(event).public.siteUrl))
  return ok(result)
})
