import type { PublicMemeImagePayload } from '~~/types/api'

let current: { root: string, expires: number, images: Promise<PublicMemeImagePayload[]> } | undefined

export function invalidateMemeIndex() {
  current = undefined
}

// Share a single scan across requests, with a short TTL for out-of-process changes.
export function readMemeIndex(root: string, scan: () => Promise<PublicMemeImagePayload[]>) {
  if (!current || current.root !== root || current.expires <= Date.now()) {
    const images = scan().catch(error => {
      if (current?.images === images) invalidateMemeIndex()
      throw error
    })
    current = { root, expires: Date.now() + 60_000, images }
  }
  return current.images
}
