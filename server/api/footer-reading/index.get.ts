import { getFooterReading } from '~~/server/services/posts/footer-reading.service'
import { setCacheControl } from '~~/server/utils/cache-control'
import { ok } from '~~/server/utils/response'
import { definePublicRead } from '~~/server/utils/public-read'

export default definePublicRead(async event => {
  setCacheControl(event, 'no-store')
  return ok(await getFooterReading())
})
