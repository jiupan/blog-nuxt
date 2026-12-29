import { changeAccountPassword } from '~~/server/services/users/account-credentials.service'
import { z } from 'zod'
import { requireUser } from '~~/server/utils/auth'
import { parseRequest } from '~~/server/utils/api-error'
import { ok } from '~~/server/utils/response'
import { userPasswordSchema } from '~~/server/services/users/user.schema'
import { limitAccountMail } from '~~/server/services/users/account-email.service'

const schema = z.object({ currentPassword: z.string().min(1), password: userPasswordSchema })

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  limitAccountMail(event, 'change-password', user.id)
  const body = parseRequest(schema, await readBody(event))
  await changeAccountPassword(event, user, body)
  return ok(true)
})
