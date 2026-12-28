import { createHash } from 'node:crypto'
import { renderMarkdown, type RenderedMarkdown } from '../../utils/markdown'

// Only public, sanitized Markdown. No post metadata, viewer state or counters.
const renders = new Map<string, { result: RenderedMarkdown, bytes: number }>()
const pending = new Map<string, Promise<RenderedMarkdown>>()
const maxBytes = 16 * 1024 * 1024
let bytes = 0

export async function renderPostMarkdown(content: string) {
  const key = createHash('sha256').update(content).digest('hex')
  const cached = renders.get(key)
  if (cached) {
    renders.delete(key)
    renders.set(key, cached)
    return cached.result
  }
  const running = pending.get(key)
  if (running) return running
  const task = renderMarkdown(content)
  pending.set(key, task)
  try {
    const result = await task
    const size = Buffer.byteLength(JSON.stringify(result))
    if (size > maxBytes) return result
    while (renders.size >= 128 || bytes + size > maxBytes) {
      const oldest = renders.keys().next().value!
      bytes -= renders.get(oldest)!.bytes
      renders.delete(oldest)
    }
    renders.set(key, { result, bytes: size })
    bytes += size
    return result
  } finally {
    pending.delete(key)
  }
}
