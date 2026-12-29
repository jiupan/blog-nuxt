import type { H3Event } from 'h3'
import argon2 from 'argon2'
import { z } from 'zod'
import { Prisma } from '@prisma/client'
import { prisma } from '../../utils/prisma'
import { conflict, rateLimited } from '../../utils/api-error'
import { authPolicy, registerRateLimitPolicy } from './security-policy'
import { publicAccount, startAccountSession } from './account-session.service'
import { accountMailAvailable, sendAccountEmail } from '../users/account-email.service'
import { usernameSchema, userEmailSchema, userPasswordSchema } from '../users/user.schema'
import {
  consumeFixedWindow,
  createFixedWindowStore,
  getClientIp
} from './rate-limit.service'

const registerAttempts = createFixedWindowStore()

export const registerSchema = z.object({
  username: usernameSchema,
  email: userEmailSchema,
  password: userPasswordSchema
})

export async function registerAccount(event: H3Event, body: z.infer<typeof registerSchema>) {
  const email = body.email.toLowerCase()
  consumeFixedWindow(registerAttempts, getClientIp(event), registerRateLimitPolicy.windowMs, registerRateLimitPolicy.limit, () => {
    throw rateLimited('注册过于频繁，请稍后再试')
  })

  const exists = await prisma.user.findFirst({
    where: { username: body.username },
    select: { id: true }
  })

  if (exists) {
    throw conflict('用户名已被注册')
  }

  const passwordHash = await argon2.hash(body.password, {
    type: argon2.argon2id
  })

  const user = await prisma.user.create({
    data: {
      username: body.username,
      pendingEmail: email,
      passwordHash,
      role: authPolicy.userRole,
      status: 'ACTIVE'
    }
  }).catch((error: unknown) => {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') throw conflict('用户名已被注册')
    throw error
  })

  await startAccountSession(event, user)
  const emailAvailable = accountMailAvailable(event)
  const verificationSent = emailAvailable && await sendAccountEmail(event, user.id, email, 'VERIFY').then(() => true, () => false)
  return { ...publicAccount(user), emailAvailable, verificationSent }
}
