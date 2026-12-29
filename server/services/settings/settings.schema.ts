import { z } from 'zod'
import { animatedAvatarCompression, embeddingDimensions } from '~~/types/dto/settings'
import { defaultHeaderShortcuts, validateHeaderShortcuts } from '~~/shared/header-shortcuts'
import { homeHeroLayouts, isHomeHeroCover, parseHomeHeroSelection } from '~~/shared/home-hero'
import { aboutLimits, defaultAboutProfile, parseAboutProfile } from '~~/shared/about-profile'

export const settingsDefaults = {
  site_title: 'Jiupan Blog',
  site_subtitle: '个人博客',
  site_brand: 'DYU',
  about_profile: defaultAboutProfile,
  sidebar_description: '个人博客',
  sidebar_author_name: '',
  sidebar_author_subtitle: '独立写作者',
  sidebar_author_description: '',
  sidebar_author_avatar: '',
  sidebar_avatar_webp_max_edge: String(animatedAvatarCompression.maxEdge.default),
  sidebar_avatar_webp_quality: String(animatedAvatarCompression.quality.default),
  sidebar_author_signature: '',
  sidebar_modules: '[{"key":"author","visible":true},{"key":"featured","visible":true},{"key":"categories","visible":true},{"key":"tags","visible":true}]',
  site_logo: '',
  site_favicon: '',
  hero_meme_group: '',
  home_hero_layout: 'full',
  home_hero_posts: '[]',
  home_hero_fallback_cover: '',
  home_post_card_style: 'grid',
  header_shortcuts: defaultHeaderShortcuts,
  seo_noindex: 'false',
  seo_keywords: '',
  seo_description: '',
  footer_copyright: '©2026 {siteName}',
  footer_icp: '',
  footer_reading_enabled: 'true',
  footer_featured_post_id: '',
  footer_bottom_links: '归档|/archive\n关于|/about',
  footer_actions: '[{"label":"归档","to":"/archive","icon":"i-lucide-archive"},{"label":"我的","to":"/about","icon":"i-lucide-user-round"},{"label":"书签","to":"/link","icon":"i-lucide-link"}]',
  ai_api_key: '',
  ai_base_url: 'https://api.deepseek.com',
  ai_model: 'deepseek-v4-flash',
  ai_embedding_api_key: '',
  ai_embedding_base_url: 'https://api.openai.com/v1',
  ai_embedding_model: 'text-embedding-3-small',
  ai_embedding_dimensions: embeddingDimensions,
  ai_rerank_enabled: 'false',
  ai_rerank_api_key: '',
  ai_rerank_base_url: 'https://api.cohere.com/v2',
  ai_rerank_model: 'rerank-v3.5',
  ai_rerank_top_n: '8',
  rag_top_k: '10',
  rag_context_limit: '8',
  rag_system_prompt: '你是个人博客的站内问答助手。你只能根据提供的博客片段回答，必须返回严格 JSON。',
  rag_no_answer_prompt: '当前博客中没有找到足够依据回答这个问题。',
  rag_daily_user_limit: '20',
  rag_ip_hourly_limit: '60'
} as const

export type SettingsKey = keyof typeof settingsDefaults
export type SettingsMap = Record<SettingsKey, string>

export const settingKeys = Object.keys(settingsDefaults) as SettingsKey[]

export const publicSettingKeys = [
  'site_title',
  'site_subtitle',
  'site_brand',
  'sidebar_description',
  'sidebar_author_name',
  'sidebar_author_subtitle',
  'sidebar_author_description',
  'sidebar_author_avatar',
  'sidebar_author_signature',
  'sidebar_modules',
  'site_logo',
  'site_favicon',
  'hero_meme_group',
  'home_hero_layout',
  'home_post_card_style',
  'header_shortcuts',
  'seo_noindex',
  'seo_keywords',
  'seo_description',
  'footer_copyright',
  'footer_icp',
  'footer_bottom_links',
  'footer_actions'
] as const satisfies readonly SettingsKey[]

const optionalUrl = z.string().url().or(z.literal('')).optional()
const optionalSecret = z.string().trim().nullable().optional()
const optionalIntegerSetting = ({ min, max }: { min: number; max: number }) => z.string()
  .refine(value => /^\d+$/.test(value) && Number(value) >= min && Number(value) <= max, `请输入 ${min}–${max} 之间的整数`)
  .optional()

export const settingsInputSchema = z.object({
  site_title: z.string().optional(),
  site_subtitle: z.string().optional(),
  site_brand: z.string().optional(),
  about_profile: z.string().max(aboutLimits.payload).transform((value, ctx) => {
    const profile = parseAboutProfile(value)
    if (profile?.success) return JSON.stringify(profile.data)
    ctx.addIssue({ code: 'custom', message: '请检查关于页资料和技术栈' })
    return z.NEVER
  }).optional(),
  sidebar_description: z.string().optional(),
  sidebar_author_name: z.string().optional(),
  sidebar_author_subtitle: z.string().optional(),
  sidebar_author_description: z.string().optional(),
  sidebar_author_avatar: z.string().optional(),
  sidebar_avatar_webp_max_edge: optionalIntegerSetting(animatedAvatarCompression.maxEdge),
  sidebar_avatar_webp_quality: optionalIntegerSetting(animatedAvatarCompression.quality),
  sidebar_author_signature: z.string().optional(),
  sidebar_modules: z.string().optional(),
  site_logo: z.string().optional(),
  site_favicon: z.string().optional(),
  hero_meme_group: z.string().max(64).optional(),
  home_hero_layout: z.enum(homeHeroLayouts).optional(),
  home_hero_fallback_cover: z.string().max(1024).refine(value => !value || isHomeHeroCover(value), '请选择图库中的封面图片').optional(),
  home_hero_posts: z.string().max(1024).refine(value => !!parseHomeHeroSelection(value), '请检查轮播文章及主题色，文章不能重复').optional(),
  home_post_card_style: z.enum(['grid', 'archive']).optional(),
  header_shortcuts: z.string().max(4096).refine(value => !!validateHeaderShortcuts(value), '顶部快捷入口设置不合法').optional(),
  seo_noindex: z.enum(['true', 'false']).optional(),
  seo_keywords: z.string().optional(),
  seo_description: z.string().optional(),
  footer_copyright: z.string().optional(),
  footer_icp: z.string().trim().max(80).optional(),
  footer_reading_enabled: z.enum(['true', 'false']).optional(),
  footer_featured_post_id: z.string().refine(value => value === '' || (/^[1-9]\d*$/.test(value) && Number(value) <= 2147483647), '请选择已公开的文章').optional(),
  footer_bottom_links: z.string().optional(),
  footer_actions: z.string().optional(),
  ai_api_key: optionalSecret,
  ai_base_url: optionalUrl,
  ai_model: z.string().optional(),
  ai_embedding_api_key: optionalSecret,
  ai_embedding_base_url: optionalUrl,
  ai_embedding_model: z.string().optional(),
  ai_embedding_dimensions: z.literal(embeddingDimensions, '当前数据库仅支持 1536 维').optional(),
  ai_rerank_enabled: z.enum(['true', 'false']).optional(),
  ai_rerank_api_key: optionalSecret,
  ai_rerank_base_url: optionalUrl,
  ai_rerank_model: z.string().optional(),
  ai_rerank_top_n: z.string().optional(),
  rag_top_k: z.string().optional(),
  rag_context_limit: z.string().optional(),
  rag_system_prompt: z.string().optional(),
  rag_no_answer_prompt: z.string().optional(),
  rag_daily_user_limit: z.string().optional(),
  rag_ip_hourly_limit: z.string().optional()
}).strict()

export type PublicSettingsMap = Pick<SettingsMap, typeof publicSettingKeys[number]>
