// Manual, opt-in redaction. Never delete rows or change account/quota totals.
import { Prisma, PrismaClient } from '@prisma/client'

const days = Number(process.env.AI_LOG_RETENTION_DAYS || 0)
const from = process.env.AI_LOG_RETENTION_FROM || ''
const apply = process.argv.includes('--apply')
if (days === 0) {
  console.log('AI log redaction disabled')
} else {
  if (!Number.isInteger(days) || days < 1 || days > 36500 || !/^\d{4}-\d{2}-\d{2}$/.test(from)
    || new Date(from).toISOString().slice(0, 10) !== from) throw new Error('Invalid retention window')
  const db = new PrismaClient()
  try {
    const marker = '[已按留存策略脱敏]'
    const where = {
      createdAt: { gte: new Date(from), lt: new Date(Date.now() - days * 86400000) },
      question: { not: marker }
    }
    const count = await db.ragQueryLog.count({ where })
    console.log({ apply, count, from, days })
    if (apply && count) {
      const rows = await db.ragQueryLog.findMany({ where, select: { id: true }, orderBy: { id: 'asc' }, take: 500 })
      const result = await db.ragQueryLog.updateMany({
        where: { ...where, id: { in: rows.map(row => row.id) } },
        data: {
          question: marker, rewrittenQuestion: null, answer: null, error: null,
          citations: Prisma.DbNull, retrievedChunks: Prisma.DbNull
        }
      })
      console.log({ redacted: result.count })
    }
  } finally {
    await db.$disconnect()
  }
}
