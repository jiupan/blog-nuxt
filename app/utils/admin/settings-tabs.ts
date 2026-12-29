export type SettingsForm = {
  site_title: string
  site_subtitle: string
  site_brand: string
  site_logo: string
  site_favicon: string
  hero_meme_group: string
  home_hero_layout: string
  home_hero_posts: string
  home_hero_fallback_cover: string
  home_post_card_style: string
  header_shortcuts: string
  seo_noindex: string
  seo_keywords: string
  seo_description: string
  footer_copyright: string
  footer_icp: string
  footer_bottom_links: string
  footer_actions: string
  footer_reading_enabled: string
  footer_featured_post_id: string
}

export const homeHeroLayoutOptions = [
  { label: '全宽', value: 'full' },
  { label: '单边（右侧显示侧栏）', value: 'single' }
]

export const settingTabs = [
  { label: '站点信息', value: 'basic', area: 'site', keys: ['site_title', 'site_subtitle', 'site_brand', 'site_logo', 'site_favicon'] },
  { label: '首页展示', value: 'home', area: 'site', keys: ['home_hero_layout', 'home_hero_posts', 'home_hero_fallback_cover', 'hero_meme_group', 'home_post_card_style'] },
  { label: '顶部快捷入口', value: 'headerShortcuts', area: 'site', keys: ['header_shortcuts'] },
  { label: '搜索与收录', value: 'seo', area: 'site', keys: ['seo_noindex', 'seo_keywords', 'seo_description'] },
  { label: '版权与备案', value: 'footer', area: 'footer', keys: ['footer_copyright', 'footer_icp', 'footer_bottom_links'] },
  { label: '图标入口', value: 'footerActions', area: 'footer', keys: ['footer_actions'] },
  { label: '继续阅读', value: 'footerReading', area: 'footer', keys: ['footer_reading_enabled', 'footer_featured_post_id'] }
] as const satisfies readonly { label: string; value: string; area: string; keys: readonly (keyof SettingsForm)[] }[]

export const siteSettingKeys: (keyof SettingsForm)[] = settingTabs.flatMap(tab => [...tab.keys] as (keyof SettingsForm)[])

export type SettingTab = typeof settingTabs[number]['value']

export const settingIcons: Record<string, string> = {
  basic: 'i-lucide-sliders-horizontal',
  home: 'i-lucide-house',
  headerShortcuts: 'i-lucide-panel-top',
  seo: 'i-lucide-search',
  footer: 'i-lucide-panel-bottom',
  footerActions: 'i-lucide-grid-2x2',
  footerReading: 'i-lucide-book-open'
}
export const settingDescriptions: Record<string, string> = {
  basic: '管理站点名称、顶部品牌、Logo 与浏览器标签页图标。',
  home: '管理轮播文章、默认封面和首页文章卡片样式。',
  headerShortcuts: '设置顶栏图标的显示、顺序和悬浮提示。',
  seo: '编辑搜索摘要和站点收录规则。',
  footer: '管理页脚最下方的版权、备案号和辅助链接。',
  footerActions: '管理页脚品牌区的图标入口。',
  footerReading: '设置页脚的文章推荐。'
}
