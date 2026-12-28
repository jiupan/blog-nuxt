import { Prisma } from '@prisma/client'
import { createError, defineEventHandler, setHeader, type H3Event } from 'h3'

// Keep the real HTTP status for missing content and unexpected rendering errors.
export function definePublicRead<T>(handler: (event: H3Event) => Promise<T>) {
  return defineEventHandler(async (event) => {
    try {
      return await handler(event)
    } catch (error) {
      setHeader(event, 'Cache-Control', 'no-store')
      const cause = error as { code?: string, errorCode?: string }
      const code = cause?.errorCode || cause?.code
      // Prisma 6 may omit P1001 when the initial connection fails.
      if (error instanceof Prisma.PrismaClientInitializationError
        || (code && ['P1001', 'P1002', 'P1008', 'P1017', 'P2024', 'P2037'].includes(code))) {
        throw createError({ statusCode: 503, message: '服务暂时不可用，请稍后重试', cause: error })
      }
      throw error
    }
  })
}
