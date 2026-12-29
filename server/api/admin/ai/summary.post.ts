import { requireAdmin } from '~~/server/utils/auth'
import { parseRequest } from '~~/server/utils/api-error'
import { ok } from '~~/server/utils/response'
import { editorPostSchema } from '~~/server/services/ai/post-input.schema'
import { summarizeDraft } from '~~/server/services/ai/post-tools.service'

export default defineEventHandler(async (event) => {
  await requireAdmin(event)
  const body = parseRequest(editorPostSchema, await readBody(event))
  return ok(await summarizeDraft(body))
})
