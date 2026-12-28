import { z } from 'zod'
import { assertSameOrigin } from '~~/server/utils/origin'
import { setCacheControl } from '~~/server/utils/cache-control'
import { parseRequest, rateLimited } from '~~/server/utils/api-error'
import { ok } from '~~/server/utils/response'
import { recordPostView } from '~~/server/services/posts/post-view.service'
import { consumeFixedWindow, createFixedWindowStore, getClientIp } from '~~/server/services/security/rate-limit.service'

const attempts = createFixedWindowStore()
const input = z.object({ visit: z.uuid(), slug: z.string().min(1).max(512) })

export default defineEventHandler(async event => {
  setCacheControl(event, 'private-no-store')
  assertSameOrigin(event)
  consumeFixedWindow(attempts, getClientIp(event), 60_000, 120, () => { throw rateLimited('请求过于频繁') })
  const { visit, slug } = parseRequest(input, {
    visit: (await readBody(event))?.visit,
    slug: getRouterParam(event, 'slug', { decode: true })
  })
  return ok({ viewCount: await recordPostView(slug, visit) })
})
