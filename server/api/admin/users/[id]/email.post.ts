import { sendAdminUserEmail } from '~~/server/services/users/account-credentials.service'
import { z } from 'zod'
import { requireAdmin } from '~~/server/utils/auth'
import { parseRequest } from '~~/server/utils/api-error'
import { ok } from '~~/server/utils/response'
import { userIdSchema } from '~~/server/services/users/user.schema'
import { limitAccountMail, requireAccountMail } from '~~/server/services/users/account-email.service'

export default defineEventHandler(async (event) => {
  const admin = await requireAdmin(event)
  const userId = parseRequest(userIdSchema, getRouterParam(event, 'id'))
  const { purpose } = parseRequest(z.object({ purpose: z.enum(['RESET', 'INVITE']) }), await readBody(event))
  requireAccountMail(event)
  limitAccountMail(event, 'admin-user-email', userId)
  await sendAdminUserEmail(event, admin.id, userId, purpose)
  return ok(true)
})
