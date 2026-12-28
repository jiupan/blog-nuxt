import { getRandomFooterPost } from '~~/server/services/posts/footer-reading.service'
import { setCacheControl } from '~~/server/utils/cache-control'
import { ok } from '~~/server/utils/response'
import { definePublicRead } from '~~/server/utils/public-read'
import { normalizePostSlug } from '~~/server/utils/slug'

export default definePublicRead(async event => {
  setCacheControl(event, 'no-store')
  const { exclude } = getQuery(event)
  return ok(await getRandomFooterPost(typeof exclude === 'string' ? normalizePostSlug(exclude) : ''))
})
