import type { MemeGroup } from '~~/types/dto/media'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { updateGalleryMetadata } from './gallery-metadata'
import { invalidateMemeIndex } from './meme-index'
import { badRequest, notFound } from '../../utils/api-error'
import { resolveUploadRoot } from './path-safety'
import { listGalleryImages } from './gallery-scan'

const memeGroupsFilename = '.groups.json'

export async function listMemeGroups(): Promise<MemeGroup[]> {
  const uploadRoot = resolveUploadRoot(useRuntimeConfig().uploadDir)
  const filepath = join(uploadRoot, 'memes', memeGroupsFilename)
  const content = await readFile(filepath, 'utf8').catch(() => '[]')
  try {
    const value = JSON.parse(content)
    return Array.isArray(value) ? value.filter(group => typeof group?.id === 'string' && typeof group?.name === 'string') : []
  } catch {
    return []
  }
}

export async function createMemeGroup(name: string): Promise<MemeGroup> {
  const normalizedName = name.trim()
  if (!normalizedName || normalizedName.length > 30) throw badRequest('分组名称需为 1 到 30 个字符')
  const groups = await listMemeGroups()
  if (groups.some(group => group.name.toLowerCase() === normalizedName.toLowerCase())) throw badRequest('该表情包分组已存在')
  const base = normalizedName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'group'
  let id = base.slice(0, 48)
  let suffix = 2
  while (groups.some(group => group.id === id)) id = `${base.slice(0, 44)}-${suffix++}`
  const group = { id, name: normalizedName }
  await saveMemeGroups([...groups, group])
  return group
}

export async function requireMemeGroup(id: string) {
  const group = (await listMemeGroups()).find(item => item.id === id)
  if (!group) throw badRequest('表情包分组不存在')
  return group
}

export async function deleteMemeGroup(id: string) {
  const groups = await listMemeGroups()
  const group = groups.find(item => item.id === id)
  if (!group) throw notFound('表情包分组不存在')
  const images = await listGalleryImages()
  await updateGalleryMetadata(images.filter(image => image.collection === 'memes' && image.memeGroup === id).map(image => image.path), { memeGroup: null })
  await saveMemeGroups(groups.filter(item => item.id !== id))
  return group
}

async function saveMemeGroups(groups: MemeGroup[]) {
  const memeRoot = join(resolveUploadRoot(useRuntimeConfig().uploadDir), 'memes')
  await mkdir(memeRoot, { recursive: true })
  await writeFile(join(memeRoot, memeGroupsFilename), JSON.stringify(groups, null, 2), 'utf8')
  invalidateMemeIndex()
}
