import { prisma } from '../../utils/prisma'
import { validationError } from '../../utils/api-error'
import { listGalleryImages } from '../media/gallery-scan'
import { buildPublishedPostWhere } from '../posts/post-visibility'
import { parseHomeHeroSelection } from '~~/shared/home-hero'
import { aiSecretKeys } from '~~/types/dto/settings'
import { settingKeys, settingsInputSchema } from './settings.schema'
import { getSettingsMap, knowledgeSettingKeys, readAiSetting } from './settings-read'

export {
  type AiProviderSettings,
  type EmbeddingSettings,
  type RerankSettings,
  type KnowledgeRuntimeSettings,
  getAiProviderSettings,
  getEmbeddingSettings,
  getRerankSettings,
  getKnowledgeRuntimeSettings
} from './runtime-settings'
export {
  getSettingsMap,
  getPublicSettings,
  getAdminSettings,
  getAnimatedAvatarCompression,
  getKnowledgeAdminSettings
} from './settings-read'

export async function saveKnowledgeSettings(input: unknown) {
  const source = input && typeof input === 'object' ? input as Record<string, unknown> : {}
  const scopedInput = Object.fromEntries(knowledgeSettingKeys.filter((key) => source[key] !== undefined).map((key) => [key, source[key]]))
  return saveSettings(scopedInput)
}

export async function saveSettings(input: unknown) {
  const parsed = settingsInputSchema.safeParse(input)
  if (!parsed.success) {
    throw validationError('设置数据不合法', {
      issues: parsed.error.issues.map((issue) => ({
        path: issue.path,
        message: issue.message
      }))
    })
  }

  if (parsed.data.footer_featured_post_id) {
    const post = await prisma.post.findFirst({
      where: buildPublishedPostWhere({ id: Number(parsed.data.footer_featured_post_id) }),
      select: { id: true }
    })
    if (!post) throw validationError('请重新选择一篇已公开的文章')
  }

  if (parsed.data.home_hero_posts !== undefined) {
    const ids = parseHomeHeroSelection(parsed.data.home_hero_posts)?.map(item => item.postId) ?? []
    if (ids.length && await prisma.post.count({ where: buildPublishedPostWhere({ id: { in: ids } }) }) !== ids.length) {
      throw validationError('轮播只支持已公开的文章，请检查所选文章')
    }
  }

  const fallback = parsed.data.home_hero_fallback_cover
  if (fallback && !(await listGalleryImages()).some(image => image.url === fallback)) {
    throw validationError('默认轮播封面不存在，请重新选择')
  }

  const current = await getSettingsMap()
  const ops = settingKeys
    .filter((key) => parsed.data[key] !== undefined)
    .filter((key) => parsed.data[key] !== '' || !aiSecretKeys.some(secret => secret === key))
    .map((key) => {
      const value = parsed.data[key] || ''
      return prisma.setting.upsert({
        where: { key },
        update: { value },
        create: { key, value }
      })
    })

  await Promise.all(ops)

  const embeddingChanged = (['ai_embedding_model', 'ai_embedding_dimensions', 'ai_embedding_base_url'] as const)
    .some((key) => {
      const next = parsed.data[key]
      return next !== undefined && readAiSetting(current, key) !== readAiSetting({ ...current, [key]: next }, key)
    })
  if (embeddingChanged) {
    await Promise.all([
      prisma.knowledgeDocument.updateMany({ where: { enabled: true, indexedHash: { not: null } }, data: { status: 'STALE' } }),
      prisma.knowledgeDocument.updateMany({ where: { enabled: true, indexedHash: null }, data: { status: 'PENDING' } }),
      prisma.knowledgeFile.updateMany({ where: { enabled: true, chunkCount: { gt: 0 } }, data: { status: 'STALE' } }),
      prisma.knowledgeFile.updateMany({ where: { enabled: true, chunkCount: 0 }, data: { status: 'PENDING' } })
    ])
  }
}
