import { requireAdmin } from '~~/server/utils/auth'
import { parseRequest } from '~~/server/utils/api-error'
import { ok } from '~~/server/utils/response'
import { aiPostIdSchema } from '~~/server/services/ai/post-input.schema'
import { checkAdminPostLinks } from '~~/server/services/link-checker/post-links.service'

export default defineEventHandler(async (event) => {
  await requireAdmin(event)
  const body = parseRequest(aiPostIdSchema, await readBody(event))
  return ok(await checkAdminPostLinks(body.postId, useRuntimeConfig(event).public.siteUrl))
})
