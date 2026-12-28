import { parseRequest } from '~~/server/utils/api-error'
import { requireAdmin } from '~~/server/utils/auth'
import { ok } from '~~/server/utils/response'
import { applyPostAction, postActionSchema } from '~~/server/services/posts/post.service'

export default defineEventHandler(async event => {
  await requireAdmin(event)
  const id = Number(getRouterParam(event, 'id'))
  const body = parseRequest(postActionSchema, await readBody(event))
  return ok(await applyPostAction(id, body))
})
