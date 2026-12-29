import { parseRequest } from '~~/server/utils/api-error'
import { ok } from '~~/server/utils/response'
import { registerAccount, registerSchema } from '~~/server/services/security/register.service'

export default defineEventHandler(async (event) => {
  const body = parseRequest(registerSchema, await readBody(event))
  return ok(await registerAccount(event, body), '注册成功')
})
