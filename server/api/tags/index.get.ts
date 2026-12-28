import { definePublicRead } from '~~/server/utils/public-read'
import { ok } from '~~/server/utils/response'
import { setCacheControl } from '~~/server/utils/cache-control'
import { listPublicTags } from '~~/server/services/taxonomy/taxonomy.service'

export default definePublicRead(async (event) => {
  const result = await listPublicTags()
  setCacheControl(event, 'public-navigation')
  return ok(result)
})
