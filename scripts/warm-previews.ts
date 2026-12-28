import { readdir } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { warmPreviews } from '../server/services/media/previews'

// Optional, sequential prewarming. Live requests can also populate this cache.
const directory = process.argv[2]
if (!directory) throw new Error('请指定上传目录，例如 npm run media:previews -- ./uploads')
const root = resolve(directory)
let processed = 0
async function visit(folder: string, meme = false) {
  for (const entry of await readdir(folder, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || entry.isSymbolicLink()) continue
    const source = join(folder, entry.name)
    if (entry.isDirectory()) {
      if (folder === root && entry.name === 'avatars') continue
      await visit(source, meme || (folder === root && entry.name === 'memes'))
    } else if (entry.isFile() && /\.(?:jpe?g|png|webp|gif)$/i.test(entry.name)) {
      await warmPreviews(root, source, meme)
      processed++
    }
  }
}

await visit(root)
console.log(`已检查 ${processed} 个图片文件，原图保持不变。`)
