import { requireAdmin } from '~~/server/utils/auth'
import { parseRequest } from '~~/server/utils/api-error'
import { ok } from '~~/server/utils/response'
import { editorSeoSchema } from '~~/server/services/ai/post-input.schema'
import { checkDraftSeo } from '~~/server/services/ai/post-tools.service'

export default defineEventHandler(async (event) => {
  await requireAdmin(event)
  const body = parseRequest(editorSeoSchema, await readBody(event))
  return ok(await checkDraftSeo(body))
})
