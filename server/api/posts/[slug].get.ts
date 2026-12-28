import { definePublicRead } from '~~/server/utils/public-read'
import { ok } from '~~/server/utils/response'
import { setCacheControl } from '~~/server/utils/cache-control'
import { getPublicPostDetail } from '~~/server/services/posts/post-query.service'

export default definePublicRead(async (event) => {
  setCacheControl(event, 'no-store')
  const result = await getPublicPostDetail(getRouterParam(event, 'slug') || '')
  if (getQuery(event).format === 'rendered') return ok({ ...result, content: undefined })
  return ok(result)
})
