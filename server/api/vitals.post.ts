import { z } from 'zod'
import { assertSameOrigin } from '../utils/origin'
import { parseRequest, rateLimited } from '../utils/api-error'
import { consumeFixedWindow, createFixedWindowStore, getClientIp } from '../services/security/rate-limit.service'

const attempts = createFixedWindowStore()
const schema = z.object({
  page: z.enum(['home', 'article', 'list']),
  name: z.enum(['LCP', 'INP', 'CLS']),
  value: z.number().min(0).max(3600000)
}).strict()

export default defineEventHandler(async event => {
  const rate = Number(useRuntimeConfig(event).public.vitalsSampleRate)
  if (!(rate > 0 && rate <= 1)) return sendNoContent(event)
  assertSameOrigin(event)
  consumeFixedWindow(attempts, getClientIp(event), 60_000, 300, () => { throw rateLimited('请求过于频繁') })
  const sample = parseRequest(schema, await readBody(event))
  console.info(JSON.stringify({ type: 'web-vital', ...sample }))
  return sendNoContent(event)
})
