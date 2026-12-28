import { z } from 'zod'
import { requireAdmin } from '~~/server/utils/auth'
import { parseRequest } from '~~/server/utils/api-error'
import { ok } from '~~/server/utils/response'
import { setKnowledgeFileVisibility } from '~~/server/services/knowledge-files/knowledge-file.service'

export default defineEventHandler(async (event) => {
  await requireAdmin(event)
  const body = parseRequest(z.object({ readerVisible: z.boolean() }), await readBody(event))
  return ok(await setKnowledgeFileVisibility(Number(getRouterParam(event, 'id')), body.readerVisible))
})
