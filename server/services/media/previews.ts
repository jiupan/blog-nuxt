import { createHash, randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, stat, unlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import sharp from 'sharp'

const widths = [96, 360, 640, 960]
const pending = new Map<string, Promise<Buffer | null>>()
const queue: Array<() => void> = []
let running = 0

function previewPath(root: string, source: string, width: number) {
  const key = createHash('sha256').update(source).digest('hex')
  return join(root, '.previews', key + '-' + width + '.webp')
}

// Bound CPU and queue size. A missed preview must never prevent serving the source.
async function generate(root: string, source: string, file: string, width: number) {
  if (running >= 2) await new Promise<void>(resolve => queue.push(resolve))
  else running++
  try {
    // Reading a buffer avoids libvips retaining an open handle on Windows.
    if ((await stat(source)).size > 50 * 1024 * 1024) return null
    const image = sharp(await readFile(source), { limitInputPixels: 40_000_000 })
    const info = await image.metadata()
    const animated = (info.pages ?? 1) > 1
    if (animated && width !== 96) return null
    if (!animated && info.width <= width && info.format === 'webp') return null
    const data = await image.rotate().resize({ width, withoutEnlargement: true }).webp({ quality: 79 }).toBuffer()
    const temporary = file + '.' + randomUUID() + '.tmp'
    try {
      await mkdir(join(root, '.previews'), { recursive: true })
      await writeFile(temporary, data, { flag: 'wx' })
      await rename(temporary, file)
    } catch {
      await unlink(temporary).catch(() => undefined)
    }
    return data
  } finally {
    const next = queue.shift()
    if (next) next()
    else running--
  }
}

export async function getPreview(root: string, source: string, width: number, mtime: number) {
  if (!widths.includes(width) || !/\.(?:jpe?g|png|webp|gif)$/i.test(source)) return null
  const file = previewPath(root, source, width)
  const cached = await stat(file).catch(() => null)
  if (cached && cached.mtimeMs >= mtime) return readFile(file).catch(() => null)
  const active = pending.get(file)
  if (active) return active
  if (pending.size >= 64) return null
  const request = generate(root, source, file, width)
    .catch(() => null)
    .finally(() => pending.delete(file))
  pending.set(file, request)
  return request
}

export async function warmPreviews(root: string, source: string, meme: boolean) {
  const info = await stat(source).catch(() => null)
  if (!info?.isFile()) return
  for (const width of meme ? [96] : [360, 640, 960]) {
    await getPreview(root, source, width, info.mtimeMs)
  }
}

export async function removePreviews(root: string, source: string) {
  for (const width of widths) {
    const file = previewPath(root, source, width)
    await pending.get(file)
    await unlink(file).catch(() => undefined)
  }
}
