import type { MenuGroup, MenuItem, MenuItemType, MenuLocation } from '~~/types/dto/menu'

const locationOptions: Array<{ label: string; value: MenuLocation }> = [
  { label: '主导航菜单', value: 'PRIMARY' },
  { label: '底部链接菜单', value: 'FOOTER' },
  { label: '移动端备用菜单', value: 'MOBILE' },
  { label: '自定义菜单', value: 'CUSTOM' }
]

export const itemTypeOptions: Array<{ label: string; value: MenuItemType }> = [
  { label: '自定义链接', value: 'CUSTOM' },
  { label: '首页', value: 'HOME' },
  { label: '归档', value: 'ARCHIVE' },
  { label: '分类', value: 'CATEGORY' },
  { label: '标签', value: 'TAG' },
  { label: '页面', value: 'PAGE' }
]

export const pageOptions = [
  { label: '关于', url: '/about', slug: 'about' },
  { label: '网站导航', url: '/link', slug: 'link' },
  { label: '文章归档', url: '/archive', slug: 'archive' },
  { label: '后台', url: '/admin', slug: 'admin' }
]

export const iconPresets: Array<{ label: string; name: string }> = [
  { label: '首页', name: 'i-lucide-house' },
  { label: '文章', name: 'i-lucide-file-text' },
  { label: '标签', name: 'i-lucide-tag' },
  { label: '用户', name: 'i-lucide-user' },
  { label: '搜索', name: 'i-lucide-search' },
  { label: '设置', name: 'i-lucide-settings' },
  { label: '链接', name: 'i-lucide-link' },
  { label: '说明', name: 'i-lucide-info' },
  { label: '评论', name: 'i-lucide-message-square' },
  { label: '归档', name: 'i-lucide-archive' },
  { label: '外链', name: 'i-lucide-monitor' },
  { label: '分类', name: 'i-lucide-grid-2x2' }
]

export function sortMenus(value: MenuGroup[]) {
  const locationOrder: Record<MenuLocation, number> = {
    PRIMARY: 0,
    FOOTER: 1,
    MOBILE: 2,
    CUSTOM: 3
  }
  return value.slice().sort((a, b) => {
    const locationDiff =
      locationOrder[normalizeMenuLocation(a.location)] -
      locationOrder[normalizeMenuLocation(b.location)]
    return locationDiff || (a.id || 0) - (b.id || 0)
  })
}

export function normalizeItems(items: MenuItem[]) {
  return items.slice().sort((a, b) => {
    if ((a.parentId || 0) !== (b.parentId || 0)) return (a.parentId || 0) - (b.parentId || 0)
    if (a.sort !== b.sort) return a.sort - b.sort
    return (a.id || 0) - (b.id || 0)
  })
}

export function locationLabel(value: MenuLocation) {
  return locationOptions.find((option) => option.value === value)?.label || value
}

export function normalizeMenuLocation(value?: string | null): MenuLocation {
  return value === 'PRIMARY' || value === 'FOOTER' || value === 'MOBILE' || value === 'CUSTOM'
    ? value
    : 'CUSTOM'
}

export function typeLabel(value: MenuItemType) {
  return itemTypeOptions.find((option) => option.value === value)?.label || value
}

export function itemUrl(item: MenuItem) {
  if (item.url) return item.url
  if (item.type === 'HOME') return '/'
  if (item.type === 'ARCHIVE') return '/archive'
  if (item.type === 'CATEGORY' && item.targetSlug) return `/categories/${item.targetSlug}`
  if (item.type === 'CATEGORY') return '全部分类'
  if (item.type === 'TAG' && item.targetSlug) return `/tags/${item.targetSlug}`
  if (item.type === 'TAG') return '全部标签'
  return '未设置链接'
}

export function itemIcon(item: MenuItem) {
  if (item.icon) return item.icon
  if (item.type === 'HOME') return 'i-lucide-house'
  if (item.type === 'ARCHIVE') return 'i-lucide-archive'
  if (item.type === 'CATEGORY') return 'i-lucide-grid-2x2'
  if (item.type === 'TAG') return 'i-lucide-tag'
  if (item.type === 'POST') return 'i-lucide-newspaper'
  if (item.type === 'PAGE') return 'i-lucide-file-text'
  return item.url?.startsWith('http') ? 'i-lucide-monitor' : 'i-lucide-link'
}

export function createTempId() {
  return -Date.now() - Math.floor(Math.random() * 1000)
}
