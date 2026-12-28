import { parseRequest } from '~~/server/utils/api-error'
import { z } from 'zod'
import { requireLabUser, withAiUsage } from '~~/server/utils/ai-usage'
import { ok } from '~~/server/utils/response'
import { setCacheControl } from '~~/server/utils/cache-control'
import { askBlog } from '~~/server/services/rag/ask.service'
import { prisma } from '~~/server/utils/prisma'

const bodySchema = z.object({
  question: z.string().trim().min(5, '问题至少需要 5 个字').max(300, '问题不能超过 300 个字')
})

export default defineEventHandler(async (event) => {
  setCacheControl(event, 'private-no-store')
  const body = parseRequest(bodySchema, await readBody(event))
  const user = await requireLabUser(event)
  const startedAt = performance.now()
  try {
    const result = await withAiUsage(event, 'ask-blog', account => askBlog(body.question, account.role === 'ADMIN'))
    await prisma.ragQueryLog.create({
      data: {
        userId: user.id,
        question: body.question,
        answer: result.answer,
        status: result.citations.length ? 'SUCCESS' : 'NO_KNOWLEDGE',
        citations: result.citations,
        durationMs: Math.round(performance.now() - startedAt)
      }
    })
    return ok(result)
  } catch (error) {
    await prisma.ragQueryLog.create({
      data: {
        userId: user.id,
        question: body.question,
        status: 'FAILED',
        durationMs: Math.round(performance.now() - startedAt),
        error: '问答请求失败'
      }
    }).catch(() => null)
    throw error
  }
})
