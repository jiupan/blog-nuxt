import { definePublicRead } from '~~/server/utils/public-read'
import { parseRequest } from '~~/server/utils/api-error'
import { ok } from '~~/server/utils/response'
import { setCacheControl } from '~~/server/utils/cache-control'
import { listPostOptions, postOptionsQuerySchema } from '~~/server/services/posts/post-query.service'

export default definePublicRead(async (event) => {
  const result = await listPostOptions(parseRequest(postOptionsQuerySchema, getQuery(event)))
  setCacheControl(event, 'public-content')
  return ok(result)
})
