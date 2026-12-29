import { requestEmailVerification } from '~~/server/services/users/account-credentials.service'
import { z } from 'zod'
import { requireUser } from '~~/server/utils/auth'
import { parseRequest } from '~~/server/utils/api-error'
import { ok } from '~~/server/utils/response'
import { limitAccountMail, requireAccountMail } from '~~/server/services/users/account-email.service'
import { userEmailSchema } from '~~/server/services/users/user.schema'

const schema = z.object({ email: userEmailSchema.optional(), password: z.string().min(1).optional() })

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  requireAccountMail(event)
  limitAccountMail(event, 'verify-email', user.id)
  const input = parseRequest(schema, await readBody(event))
  await requestEmailVerification(event, user, input)
  return ok(true)
})
