import { lstat, opendir, unlink } from 'node:fs/promises'
import { resolve, join } from 'node:path'

const day = 86400000
const generated = /^[a-f0-9]{64}-(?:96|360|640|960)\.webp(?:\.[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}\.tmp)?$/

export async function cleanupPreviews(root: string, limit = 512 * 1024 * 1024) {
  const directory = resolve(root, '.previews')
  const dir = await lstat(directory).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== 'ENOENT') throw error
  })
  if (!dir?.isDirectory()) return 0

  const now = Date.now()
  const candidates = []
  let bytes = 0
  let removed = 0
  for await (const entry of await opendir(directory)) {
    if (!entry.isFile() || !generated.test(entry.name)) continue
    const path = join(directory, entry.name)
    const info = await lstat(path).catch(() => null)
    if (!info?.isFile()) continue
    const temporary = entry.name.endsWith('.tmp')
    const lastUse = Math.max(info.atimeMs, info.mtimeMs)
    if (!temporary) bytes += info.size
    if (now - lastUse < (temporary ? day : day / 24)) continue
    candidates.push({ path, lastUse, temporary, info })
  }
  for (const { path, lastUse, temporary, info } of candidates.sort((a, b) => a.lastUse - b.lastUse)) {
    if (!temporary && bytes <= limit && now - lastUse < 30 * day) continue
    // A request may have regenerated or read the preview since the scan.
    const current = await lstat(path).catch(() => null)
    if (!current?.isFile() || current.ino !== info.ino || current.mtimeMs !== info.mtimeMs || current.atimeMs !== info.atimeMs) continue
    await unlink(path).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== 'ENOENT') throw error
    })
    removed++
    if (!temporary) bytes -= info.size
  }
  return removed
}
