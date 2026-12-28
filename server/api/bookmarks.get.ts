import { definePublicRead } from '~~/server/utils/public-read'
import { getPublicBookmarks } from '~~/server/services/bookmarks/bookmark.service'
import { ok } from '~~/server/utils/response'

export default definePublicRead(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'no-cache')
  return ok(await getPublicBookmarks())
})
