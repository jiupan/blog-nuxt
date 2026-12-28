import { definePublicRead } from '~~/server/utils/public-read'
import { ok } from '~~/server/utils/response'
import { setCacheControl } from '~~/server/utils/cache-control'
import { getPublicSettings } from '~~/server/services/settings/settings.service'

export default definePublicRead(async (event) => {
  const result = await getPublicSettings()
  setCacheControl(event, 'public-navigation')
  return ok(result)
})
