import { definePublicRead } from '~~/server/utils/public-read'
import { ok } from '~~/server/utils/response'
import { setCacheControl } from '~~/server/utils/cache-control'
import { countPublicPosts } from '~~/server/services/posts/post-query.service'

export default definePublicRead(async (event) => {
  const result = { total: await countPublicPosts() }
  setCacheControl(event, 'public-content')
  return ok(result)
})
