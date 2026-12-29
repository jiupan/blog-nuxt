import type { H3Event } from 'h3'
import { requireLabUser, withLabUserUsage } from '../../utils/ai-usage'
import { prisma } from '../../utils/prisma'
import { askBlog } from './ask.service'

export async function runBlogQuestion(event: H3Event, question: string) {
  const user = await requireLabUser(event)
  const startedAt = performance.now()
  try {
    const result = await withLabUserUsage(event, user, 'ask-blog', (account, settings) =>
      askBlog(question, account.role === 'ADMIN', settings)
    )
    await prisma.ragQueryLog.create({
      data: {
        userId: user.id,
        question,
        answer: result.answer,
        status: result.citations.length ? 'SUCCESS' : 'NO_KNOWLEDGE',
        citations: result.citations,
        durationMs: Math.round(performance.now() - startedAt)
      }
    })
    return result
  } catch (error) {
    await prisma.ragQueryLog.create({
      data: {
        userId: user.id,
        question,
        status: 'FAILED',
        durationMs: Math.round(performance.now() - startedAt),
        error: '问答请求失败'
      }
    }).catch(() => null)
    throw error
  }
}
