import { prisma } from '../utils/prisma'

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'no-store')
  try {
    // A reachable database can still be missing a migration or a restored trigger.
    const [state] = await prisma.$queryRaw<Array<{ ready: boolean }>>`
      SELECT EXISTS (
        SELECT 1 FROM pg_trigger
        WHERE tgrelid = '"Post"'::regclass AND tgname = 'post_slug_history'
          AND tgenabled IN ('O', 'A')
      ) AS ready
      FROM (SELECT 1) probe
      LEFT JOIN "PostSlug" s ON false
      LEFT JOIN "KnowledgeFile" f ON false AND f."readerVisible"
    `
    if (!state?.ready) throw new Error('Schema not ready')
    return { status: 'ok' }
  } catch {
    setResponseStatus(event, 503)
    return { status: 'unavailable' }
  }
})
