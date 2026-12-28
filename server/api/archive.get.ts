import { definePublicRead } from '~~/server/utils/public-read'
import { parseRequest } from '~~/server/utils/api-error'
import { ok } from '~~/server/utils/response'
import { setCacheControl } from '~~/server/utils/cache-control'
import { listPublicArchive, publicArchiveQuerySchema } from '~~/server/services/posts/post-query.service'

export default definePublicRead(async (event) => {
  const query = parseRequest(publicArchiveQuerySchema, getQuery(event))
  const result = await listPublicArchive(query)
  setCacheControl(event, 'public-content')
  return ok(result)
})
