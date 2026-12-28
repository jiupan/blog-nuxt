import { definePublicRead } from '~~/server/utils/public-read'
import { ok } from '~~/server/utils/response'
import { setCacheControl } from '~~/server/utils/cache-control'
import { listPublicMemeImages } from '~~/server/services/media/gallery.service'

export default definePublicRead(async (event) => {
  const group = getQuery(event).group
  const result = await listPublicMemeImages(typeof group === 'string' && group ? group : undefined)
  setCacheControl(event, 'public-media-index')
  return ok(result)
})
