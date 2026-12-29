import { parseRequest } from '~~/server/utils/api-error'
import { z } from 'zod'
import { ok } from '~~/server/utils/response'
import { setCacheControl } from '~~/server/utils/cache-control'
import { runBlogQuestion } from '~~/server/services/rag/ask-workflow.service'

const bodySchema = z.object({
  question: z.string().trim().min(5, '问题至少需要 5 个字').max(300, '问题不能超过 300 个字')
})

export default defineEventHandler(async (event) => {
  setCacheControl(event, 'private-no-store')
  const body = parseRequest(bodySchema, await readBody(event))
  return ok(await runBlogQuestion(event, body.question))
})
