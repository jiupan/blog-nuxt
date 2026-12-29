import type { GalleryUsage } from '~~/types/dto/media'
import { unlink } from 'node:fs/promises'
import { extname } from 'node:path'
import { prisma } from '../../utils/prisma'
import { updateGalleryMetadata } from './gallery-metadata'
import { invalidateMemeIndex } from './meme-index'
import { removePreviews } from './previews'
import { badRequest, conflict, notFound } from '../../utils/api-error'
import { resolveUploadPath, resolveUploadRoot, toUploadUrl } from './path-safety'
import { listGalleryImages } from './gallery-scan'
import { requireMemeGroup } from './meme-groups'

export { listGalleryImages, listPublicMemeImages, getRandomCoverUrl } from './gallery-scan'
export { listMemeGroups, createMemeGroup, requireMemeGroup, deleteMemeGroup } from './meme-groups'

export async function deleteGalleryImage(requestedPath: string) {
  const uploadRoot = resolveUploadRoot(useRuntimeConfig().uploadDir)
  const { filepath, relativePath } = resolveUploadPath(uploadRoot, requestedPath)
  if (!(await listGalleryImages()).some(image => image.path === relativePath)) throw notFound('图片不存在或不可删除')

  const usage = await getGalleryImageUsage(relativePath)
  if (usage.posts.length || usage.settings.length || usage.bookmarks.length) throw conflict('图片仍被文章、站点设置或网站导航引用，请先替换引用')

  await unlink(filepath).catch(() => {
    throw notFound('图片不存在或已删除')
  })
  invalidateMemeIndex()
  await removePreviews(uploadRoot, filepath)

  return {
    path: relativePath
  }
}

export async function getGalleryImageUsage(requestedPath: string): Promise<GalleryUsage> {
  const { relativePath } = resolveUploadPath(resolveUploadRoot(useRuntimeConfig().uploadDir), requestedPath)
  const url = toUploadUrl(relativePath)
  const [posts, settings, bookmarks] = await Promise.all([
    prisma.post.findMany({ where: { OR: [{ cover: { contains: url } }, { content: { contains: url } }] }, select: { id: true, title: true, slug: true, cover: true } }),
    prisma.setting.findMany({ where: { value: { contains: url } }, select: { key: true } }),
    prisma.bookmark.findMany({ where: { OR: [{ avatar: { contains: url } }, { cover: { contains: url } }] }, select: { id: true, title: true } })
  ])
  return { posts: posts.map(post => ({ id: post.id, title: post.title, slug: post.slug, use: post.cover?.includes(url) ? '封面' : '正文' })), settings: settings.map(item => item.key), bookmarks }
}

export async function updateGalleryImages(paths: string[], changes: { inRandomPool?: boolean, randomEnabled?: boolean, memeGroup?: string | null }) {
  const images = await listGalleryImages()
  if (changes.memeGroup) await requireMemeGroup(changes.memeGroup)
  const normalized = paths.map(path => {
    const relative = resolveUploadPath(resolveUploadRoot(useRuntimeConfig().uploadDir), path).relativePath
    const image = images.find(item => item.path === relative)
    if (!image) throw notFound('图片不存在')
    if (changes.memeGroup !== undefined && image.collection !== 'memes') throw badRequest('只有表情素材可以调整分组')
    if ((changes.inRandomPool !== undefined || changes.randomEnabled !== undefined) && image.collection === 'memes') throw badRequest('表情素材不能加入随机封面池')
    if (changes.inRandomPool && !['.jpg', '.jpeg', '.png', '.webp'].includes(extname(relative).toLowerCase())) throw badRequest('随机封面仅支持 jpg/png/webp 图片')
    return relative
  })
  await updateGalleryMetadata(normalized, changes)
  invalidateMemeIndex()
}
