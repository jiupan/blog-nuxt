import { listPublicMemeImages } from '~~/server/services/media/gallery.service'
import { definePublicRead } from '~~/server/utils/public-read'
import { setCacheControl } from '~~/server/utils/cache-control'
import { ok } from '~~/server/utils/response'
import { homeHeroLimit } from '~~/shared/home-hero'

export default definePublicRead(async event => {
  const group = getQuery(event).group
  const images = await listPublicMemeImages()
  const groupImages = typeof group === 'string' && group ? await listPublicMemeImages(group) : []
  function sample(pool: typeof images, count: number) {
    const offset = Math.floor(Math.random() * pool.length)
    return Array.from({ length: Math.min(pool.length, count) }, (_, index) =>
      pool[(offset + index) % pool.length]!.url + '?preview=96')
  }
  setCacheControl(event, 'public-media-index')
  return ok({ cards: sample(images, 12), hero: sample(groupImages, homeHeroLimit) })
})
