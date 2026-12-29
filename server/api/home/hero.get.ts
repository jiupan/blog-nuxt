import { definePublicRead } from '~~/server/utils/public-read'
import { setCacheControl } from '~~/server/utils/cache-control'
import { ok } from '~~/server/utils/response'
import { getHomeHero } from '~~/server/services/posts/home-hero.service'

export default definePublicRead(async (event) => {
  const config = useRuntimeConfig(event)
  const hero = await getHomeHero(config.public.siteUrl, config.uploadDir)
  setCacheControl(event, 'public-content')
  return ok(hero)
})
