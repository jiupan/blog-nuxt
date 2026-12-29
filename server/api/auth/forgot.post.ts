import { sendRecoveryEmail } from '~~/server/services/users/account-credentials.service'
import { z } from 'zod'
import { parseRequest } from '~~/server/utils/api-error'
import { ok } from '~~/server/utils/response'
import { limitAccountMail, requireAccountMail } from '~~/server/services/users/account-email.service'
import { userEmailSchema } from '~~/server/services/users/user.schema'

export default defineEventHandler(async (event) => {
  requireAccountMail(event)
  limitAccountMail(event, 'forgot-password')
  const { email } = parseRequest(z.object({ email: userEmailSchema }), await readBody(event))
  // Lookup and delivery both happen outside the response path.
  event.waitUntil(sendRecoveryEmail(event, email).catch(() => {}))
  return ok(true)
})
