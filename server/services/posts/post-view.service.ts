import { prisma } from '../../utils/prisma'

const recent = new Map<string, number>()

export async function recordPostView(slug: string, visit: string) {
  const key = slug + ':' + visit
  const now = Date.now()
  // All entries have the same lifetime. Remove expired reservations in insertion order.
  for (const [id, expires] of recent) {
    if (expires > now) break
    recent.delete(id)
  }
  if (recent.has(key) || recent.size >= 50_000) return null
  recent.set(key, now + 30 * 60_000)
  try {
    // Do not touch updatedAt or contentUpdatedAt. Recheck visibility at write time.
    const [post] = await prisma.$queryRaw<Array<{ viewCount: number }>>`
      UPDATE "Post" SET "viewCount" = "viewCount" + 1
      WHERE "slug" = ${slug} AND "status" = 'PUBLISHED' AND "publishedAt" <= timezone('UTC', now())
      RETURNING "viewCount"
    `
    if (!post) recent.delete(key)
    return post?.viewCount ?? null
  } catch (error) {
    recent.delete(key)
    throw error
  }
}
