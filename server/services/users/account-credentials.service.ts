import type { H3Event } from 'h3'
import type { User } from '@prisma/client'
import argon2 from 'argon2'
import { prisma } from '../../utils/prisma'
import { badRequest, notFound, unauthorized } from '../../utils/api-error'
import { revokeUserSessions } from '../security/account-session.service'
import { limitAccountMail, sendAccountEmail } from './account-email.service'
import { createUserAuditLog, getUserAuditContext, USER_AUDIT_ACTIONS } from './user-audit.service'

type EmailAccount = Pick<User, 'id' | 'pendingEmail' | 'email' | 'emailVerifiedAt'>

async function verifyCurrentPassword(userId: number, password?: string) {
  const account = await prisma.user.findUnique({ where: { id: userId }, select: { passwordHash: true } })
  if (!account || !password || !await argon2.verify(account.passwordHash, password)) throw unauthorized('当前密码不正确')
  return account.passwordHash
}

export async function requestEmailVerification(event: H3Event, user: EmailAccount, input: { email?: string, password?: string }) {
  const email = input.email?.toLowerCase() || user.pendingEmail || user.email
  if (!email) throw badRequest('请填写邮箱')
  if (user.email === email && user.emailVerifiedAt) throw badRequest('该邮箱已验证')

  if (input.email) {
    const currentHash = await verifyCurrentPassword(user.id, input.password)
    const updated = await prisma.user.updateMany({
      where: { id: user.id, status: 'ACTIVE', passwordHash: currentHash },
      data: { pendingEmail: email }
    })
    if (updated.count !== 1) throw unauthorized()
  }
  await sendAccountEmail(event, user.id, email, 'VERIFY')
}

export async function changeAccountPassword(event: H3Event, user: Pick<User, 'id' | 'emailVerifiedAt'>, body: { currentPassword: string, password: string }) {
  const currentHash = await verifyCurrentPassword(user.id, body.currentPassword)
  const passwordHash = await argon2.hash(body.password, { type: argon2.argon2id })
  await prisma.$transaction(async tx => {
    const result = await tx.user.updateMany({
      where: { id: user.id, status: 'ACTIVE', passwordHash: currentHash },
      data: { passwordHash, ...(user.emailVerifiedAt ? { pendingEmail: null } : {}) }
    })
    if (result.count !== 1) throw unauthorized()
    await revokeUserSessions(user.id, tx)
    await tx.accountEmailToken.deleteMany({ where: { userId: user.id } })
  })
  await clearUserSession(event)
}

export async function sendAdminUserEmail(event: H3Event, operatorId: number, userId: number, purpose: 'RESET' | 'INVITE') {
  const user = await prisma.user.findUnique({ where: { id: userId } })
  if (!user) throw notFound('用户不存在')
  if (user.status !== 'ACTIVE') throw badRequest('请先启用账号')
  const email = purpose === 'RESET'
    ? (user.emailVerifiedAt ? user.email : null)
    : (!user.lastLoginAt && !user.emailVerifiedAt ? user.pendingEmail : null)
  if (!email) throw badRequest(purpose === 'RESET' ? '账号没有已验证的邮箱' : '此账号无法重新发送邀请')
  await sendAccountEmail(event, user.id, email, purpose)
  await prisma.$transaction(tx => createUserAuditLog(tx, {
    operatorId, targetUserId: user.id,
    action: purpose === 'RESET' ? USER_AUDIT_ACTIONS.resetSent : USER_AUDIT_ACTIONS.inviteSent,
    context: getUserAuditContext(event)
  }))
}

export async function sendRecoveryEmail(event: H3Event, email: string) {
  const user = await prisma.user.findFirst({
    where: { email: email.toLowerCase(), emailVerifiedAt: { not: null }, status: 'ACTIVE' },
    select: { id: true, email: true }
  })
  if (user?.email) {
    limitAccountMail(event, 'send-recovery', user.id)
    await sendAccountEmail(event, user.id, user.email, 'RESET')
  }
}
