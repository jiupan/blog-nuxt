import { definePublicRead } from '~~/server/utils/public-read'
import { ok } from '~~/server/utils/response'
import { setCacheControl } from '~~/server/utils/cache-control'
import { getPublicMenu } from '~~/server/services/menus/menu.service'

export default definePublicRead(async (event) => {
  const query = getQuery(event)
  const result = await getPublicMenu(String(query.location || 'PRIMARY'))
  setCacheControl(event, 'public-navigation')
  return ok(result)
})
