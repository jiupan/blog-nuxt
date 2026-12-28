import { spawn } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { lstat, open, readdir, rename, statfs, unlink } from 'node:fs/promises'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { PrismaClient } from '@prisma/client'

const mb = 1024 * 1024

function setting(value, fallback, max) {
  if (value == null || value === '') return fallback
  if (!/^[1-9]\d*$/.test(value) || Number(value) > max) throw new Error('invalid backup setting')
  return Number(value)
}

async function pendingSize() {
  const dirs = (await readdir('prisma/migrations', { withFileTypes: true })).filter(entry => entry.isDirectory())
  if (!dirs.length) throw new Error('missing migrations')
  const db = new PrismaClient()
  try {
    const [schema] = await db.$queryRaw`SELECT EXISTS (
      SELECT FROM pg_catalog.pg_tables WHERE schemaname = current_schema() AND tablename = '_prisma_migrations'
    ) AS initialized`
    if (schema.initialized) {
      const rows = await db.$queryRaw`SELECT migration_name, finished_at FROM "_prisma_migrations" WHERE rolled_back_at IS NULL`
      if (rows.some(row => !row.finished_at)) throw new Error('unresolved migration')
      const applied = new Set(rows.map(row => row.migration_name))
      if (dirs.every(entry => applied.has(entry.name))) return null
    }
    const [row] = await db.$queryRaw`SELECT pg_database_size(current_database()) AS bytes`
    return Number(row.bytes)
  } finally {
    await db.$disconnect()
  }
}

// Use the application connection, including external databases. Keep secrets out of argv.
function connection() {
  const url = new URL(process.env.DATABASE_URL)
  const host = url.searchParams.get('host') || url.hostname.replace(/^\[|\]$/g, '')
  const port = url.port || '5432'
  const database = decodeURIComponent(url.pathname.slice(1))
  if (!host || !database || !url.username || database.includes('=')) throw new Error('invalid target')
  const key = createHash('sha256').update(JSON.stringify([host, port, database])).digest('hex').slice(0, 16)
  return {
    prefix: 'blog-' + key + '-',
    env: {
      PATH: process.env.PATH,
      LD_LIBRARY_PATH: process.env.LD_LIBRARY_PATH,
      PGHOST: host,
      PGPORT: port,
      PGDATABASE: database,
      PGUSER: decodeURIComponent(url.username),
      PGPASSWORD: decodeURIComponent(url.password),
      PGCONNECT_TIMEOUT: '15',
      PGSSLMODE: url.searchParams.get('sslmode') || 'prefer'
    }
  }
}

function run(binary, args, env) {
  return new Promise((resolve, reject) => {
    const child = spawn(binary, args, { env, stdio: 'ignore' })
    child.once('error', reject)
    child.once('close', code => code === 0 ? resolve() : reject(new Error(binary)))
  })
}

async function rotate(directory, prefix, newest, keep) {
  const previous = []
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.startsWith(prefix) || entry.name === newest) continue
    const suffix = entry.name.slice(prefix.length)
    if (/^\d{8}T\d{9}Z-[a-f0-9]{64}\.dump$/.test(suffix)) previous.push(entry.name)
    if (/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}\.part$/.test(suffix)) {
      const file = join(directory, entry.name)
      if (Date.now() - (await lstat(file)).mtimeMs > 86400000) await unlink(file)
    }
  }
  for (const name of previous.sort().reverse().slice(keep - 1)) await unlink(join(directory, name))
}

async function freeBytes(directory) {
  const fs = await statfs(directory)
  return fs.bavail * fs.bsize
}

export async function backup(directory) {
  process.umask(0o077)
  let step = '检查迁移历史'
  try {
    const size = await pendingSize()
    if (size === null) {
      console.log('没有待执行的迁移，跳过数据库备份。')
      return
    }
    step = '检查备份配置和目录'
    const keep = setting(process.env.BACKUP_KEEP, 5, 100)
    const reserve = setting(process.env.BACKUP_MIN_FREE_MB, 512, 1048576) * mb
    const { env, prefix } = connection()
    if (!(await lstat(directory)).isDirectory()) throw new Error('missing mount')
    const free = await freeBytes(directory)
    console.log('数据库大小 %d MiB，备份目录可用 %d MiB，预留 %d MiB。', Math.ceil(size / mb), Math.floor(free / mb), reserve / mb)
    if (free < size + reserve) {
      step = `检查磁盘空间（可用 ${Math.floor(free / mb)} MiB，预计至少需要 ${Math.ceil((size + reserve) / mb)} MiB）`
      throw new Error('disk space')
    }

    const part = join(directory, prefix + randomUUID() + '.part')
    let newest
    try {
      step = '导出 PostgreSQL 数据库'
      await run('pg_dump', ['-w', '-Fc', '-Z6', '--lock-wait-timeout=30s', '-f', part], env)
      step = '校验备份内容'
      const archive = await lstat(part)
      if (!archive.isFile() || archive.size === 0) throw new Error('empty archive')
      await run('pg_restore', ['--exit-on-error', '--file=/dev/null', part], env)
      const hash = createHash('sha256')
      for await (const chunk of createReadStream(part)) hash.update(chunk)
      step = '检查备份后的剩余磁盘空间'
      if (await freeBytes(directory) < reserve) throw new Error('disk space')
      step = '保存备份'
      const timestamp = new Date().toISOString().replace(/[-:.]/g, '')
      newest = prefix + timestamp + '-' + hash.digest('hex') + '.dump'
      await rename(part, join(directory, newest))
      const dir = await open(directory, 'r')
      try { await dir.sync() } finally { await dir.close() }
      console.log('已校验数据库备份 %s（%d KiB）', newest, Math.ceil(archive.size / 1024))
    } finally {
      await unlink(part).catch(() => {})
    }
    await rotate(directory, prefix, newest, keep).catch(() => console.warn('WARNING: 历史备份清理未完成，请检查目录权限。'))
  } catch {
    console.error('ERROR: ' + step + '失败，停止迁移和应用更新。')
    process.exitCode = 1
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await backup('/var/backups/blog')
