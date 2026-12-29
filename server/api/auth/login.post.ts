import { parseRequest } from '~~/server/utils/api-error'
import { ok } from '~~/server/utils/response'
import { loginAccount, loginSchema } from '~~/server/services/security/login.service'

export default defineEventHandler(async (event) => {
  const body = parseRequest(loginSchema, await readBody(event))
  return ok(await loginAccount(event, body))
})
