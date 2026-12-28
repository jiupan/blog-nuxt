import { definePublicRead } from '~~/server/utils/public-read'
import { z } from 'zod'
import { getTaxonomyOverview } from '../../services/taxonomy/taxonomy-overview.service'
import { setCacheControl } from '../../utils/cache-control'
import { ok } from '../../utils/response'

export default definePublicRead(async (event) => {
  const { kind } = await getValidatedRouterParams(event, z.object({ kind: z.enum(['categories', 'tags']) }).parse)
  const result = await getTaxonomyOverview(kind)
  setCacheControl(event, 'public-navigation')
  return ok(result)
})
