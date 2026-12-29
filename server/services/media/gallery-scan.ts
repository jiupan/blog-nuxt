import type { GalleryImage } from '~~/types/dto/media'
import { readdir, stat } from 'node:fs/promises'
import { extname, join } from 'node:path'
import { prisma } from '../../utils/prisma'
import { readGalleryMetadata } from './gallery-metadata'
import { readMemeIndex } from './meme-index'
import { resolveUploadRoot, toUploadRelativePath, toUploadUrl } from './path-safety'
import type { PublicMemeImagePayload } from '~~/types/api'

const imageTypes: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.svg': 'image/svg+xml'
}

const publicMemeExtensions = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif'])

export async function listGalleryImages(): Promise<GalleryImage[]> {
  const uploadRoot = resolveUploadRoot(useRuntimeConfig().uploadDir)
  const images: GalleryImage[] = []
  const metadata = await readGalleryMetadata()

  await walkMediaFiles(uploadRoot, uploadRoot, async ({ filepath, name, extension }) => {
    const type = imageTypes[extension]
    if (!type) return

    const fileStat = await stat(filepath).catch(() => null)
    if (!fileStat?.isFile()) return

    const relativePath = toUploadRelativePath(uploadRoot, filepath)
    if (!relativePath) return

    images.push({
      name: metadata[relativePath]?.displayName || name,
      filename: name,
      randomEnabled: metadata[relativePath]?.randomEnabled !== false,
      path: relativePath,
      url: toUploadUrl(relativePath),
      size: fileStat.size,
      type,
      collection: metadata[relativePath]?.inRandomPool === true ? 'covers' : metadata[relativePath]?.inRandomPool === false ? 'images' : resolveCollection(relativePath),
      memeGroup: metadata[relativePath]?.memeGroup === null ? undefined : metadata[relativePath]?.memeGroup ?? resolveMemeGroup(relativePath),
      updatedAt: fileStat.mtime.toISOString()
    })
  })

  return sortByUpdatedAt(images)
}

export async function listPublicMemeImages(memeGroup?: string): Promise<PublicMemeImagePayload[]> {
  const uploadRoot = resolveUploadRoot(useRuntimeConfig().uploadDir)
  const images = await readMemeIndex(uploadRoot, () => scanMemes(uploadRoot))
  if (!memeGroup) return images
  return images.filter(image => image.memeGroup === (memeGroup === 'ungrouped' ? null : memeGroup))
}

async function scanMemes(uploadRoot: string) {
  const memeRoot = join(uploadRoot, 'memes')
  const images: PublicMemeImagePayload[] = []
  const metadata = await readGalleryMetadata()

  await walkMediaFiles(uploadRoot, memeRoot, async ({ filepath, name, extension }) => {
    if (!publicMemeExtensions.has(extension)) return

    const fileStat = await stat(filepath).catch(() => null)
    if (!fileStat?.isFile()) return

    const relativePath = toUploadRelativePath(uploadRoot, filepath)
    if (!relativePath) return
    const storedGroup = metadata[relativePath]?.memeGroup
    const resolvedGroup = storedGroup === undefined ? resolveMemeGroup(relativePath) : storedGroup

    images.push({
      name,
      url: toUploadUrl(relativePath),
      updatedAt: fileStat.mtime.toISOString(),
      memeGroup: resolvedGroup || null
    })
  })

  return sortByUpdatedAt(images)
}

export async function getRandomCoverUrl(excludePostId?: number): Promise<string | null> {
  const covers = (await listGalleryImages()).filter(image => image.collection === 'covers' && image.randomEnabled !== false)
  if (!covers.length) return null
  const recent = await prisma.post.findMany({
    where: { cover: { not: null }, ...(excludePostId ? { id: { not: excludePostId } } : {}) },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: Math.max(20, covers.length),
    select: { cover: true }
  })
  // 优先未被近期文章使用的封面；都用过时选最久未用的，仍保留同优先级内的随机性。
  const ranked = covers.map(image => ({ image, age: recent.findIndex(post => post.cover === image.url) }))
  const unused = ranked.filter(item => item.age === -1)
  const oldest = Math.max(...ranked.map(item => item.age))
  const candidates = unused.length ? unused : ranked.filter(item => item.age === oldest)
  return candidates[Math.floor(Math.random() * candidates.length)]?.image.url || null
}

async function walkMediaFiles(uploadRoot: string, dir: string, visitor: (file: { filepath: string, name: string, extension: string }) => Promise<void>) {
  const rootRelativePath = toUploadRelativePath(uploadRoot, dir)
  if (dir !== uploadRoot && !rootRelativePath) return

  const entries = await readdir(dir, { withFileTypes: true }).catch(() => [])

  for (const entry of entries) {
    if (dir === uploadRoot && entry.name === '.previews') continue
    const filepath = join(dir, entry.name)
    if (entry.isDirectory()) {
      await walkMediaFiles(uploadRoot, filepath, visitor)
      continue
    }

    if (!entry.isFile()) continue

    await visitor({
      filepath,
      name: entry.name,
      extension: extname(entry.name).toLowerCase()
    })
  }
}

function resolveCollection(relativePath: string): GalleryImage['collection'] {
  if (relativePath === 'memes' || relativePath.startsWith('memes/')) return 'memes'
  if (relativePath === 'covers' || relativePath.startsWith('covers/')) return 'covers'
  return 'images'
}

function resolveMemeGroup(relativePath: string) {
  const match = relativePath.match(/^memes\/([^/]+)\//)
  if (!match || /^\d{4}$/.test(match[1]!)) return undefined
  return match[1]
}

function sortByUpdatedAt<T extends { updatedAt: string }>(items: T[]) {
  return items.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
}
