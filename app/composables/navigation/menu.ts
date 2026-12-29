import type { MenuGroup as ApiMenuGroup, MenuItem as ApiMenuItem } from '~~/types/dto/menu'
import type { TaxonomyItem as ApiTaxonomyItem } from '~~/types/dto/taxonomy'

export type TaxonomyItem = ApiTaxonomyItem

export type MenuItem = Omit<ApiMenuItem, 'id' | 'sort'> & {
  id: number
  sort: number
}

export type MenuTreeItem = MenuItem & {
  children: MenuItem[]
}

export type MenuGroup = Omit<ApiMenuGroup, 'id' | 'items'> & {
  id: number
  items: MenuItem[]
}

export type FooterLink = {
  label: string
  to: string
}

export type FooterGroup = {
  title: string
  links: FooterLink[]
}

export type FooterActionLink = {
  label: string
  to: string
  icon: string
  image: string
  targetBlank: boolean
}

export type FooterCopyrightPart = {
  type: 'text' | 'siteName'
  text: string
}

export type MobileMenuItem = {
  key: string
  title: string
  to: string
  icon?: string
  fallbackIcon: string
  targetBlank?: boolean
}

const footerLinkLimit = 4

export function footerLinksFor(root: MenuItem, children: MenuItem[], categories: TaxonomyItem[], tags: TaxonomyItem[]) {
  const sourceItems = children.length ? children : [root]
  const links = sourceItems.flatMap((item) => expandedFooterLinks(item, categories, tags))
  return children.length ? links : links.slice(0, footerLinkLimit)
}

function expandedFooterLinks(item: MenuItem, categories: TaxonomyItem[], tags: TaxonomyItem[]) {
  if (item.type === 'CATEGORY' && !item.targetSlug && !item.url) {
    return categories.slice(0, footerLinkLimit).map((category) => ({
      label: category.name,
      to: `/categories/${category.slug}`
    }))
  }

  if (item.type === 'TAG' && !item.targetSlug && !item.url) {
    return tags.slice(0, footerLinkLimit).map((tag) => ({
      label: tag.name,
      to: `/tags/${tag.slug}`
    }))
  }

  return [{
    label: item.title,
    to: item.url || resolveFooterItemPath(item)
  }]
}

export function resolveFooterItemPath(item: MenuItem) {
  if (item.type === 'HOME') return '/'
  if (item.type === 'ARCHIVE') return '/archive'
  if (item.type === 'CATEGORY' && item.targetSlug) return `/categories/${item.targetSlug}`
  if (item.type === 'TAG' && item.targetSlug) return `/tags/${item.targetSlug}`
  if ((item.type === 'POST' || item.type === 'PAGE') && item.targetSlug) return `/${item.targetSlug}`
  return '/'
}

export function iconForMenuItem(item: MenuItem) {
  if (item.type === 'HOME') return 'i-lucide-house'
  if (item.type === 'ARCHIVE') return 'i-lucide-archive'
  if (item.type === 'CATEGORY') return 'i-lucide-folder'
  if (item.type === 'TAG') return 'i-lucide-tag'
  if (item.type === 'POST') return 'i-lucide-newspaper'
  if (item.type === 'PAGE') return 'i-lucide-link'
  if (item.url?.startsWith('/archive')) return 'i-lucide-archive'
  if (item.url === '/') return 'i-lucide-house'
  return 'i-lucide-link'
}

export function parseFooterActions(value: string) {
  const fallback = [
    { label: '归档', to: '/archive', icon: 'i-lucide-archive', image: '', targetBlank: false },
    { label: '我的', to: '/about', icon: 'i-lucide-user-round', image: '', targetBlank: false },
    { label: '网站导航', to: '/link', icon: 'i-lucide-link', image: '', targetBlank: false }
  ]

  try {
    const parsed = JSON.parse(value || '[]')
    if (!Array.isArray(parsed)) return fallback
    const links = parsed
      .map((item) => ({
        label: String(item?.label || '').trim(),
        to: String(item?.to || '').trim(),
        icon: String(item?.icon || 'i-lucide-link').trim() || 'i-lucide-link',
        image: String(item?.image || '').trim(),
        targetBlank: item?.targetBlank === true
      }))
      .filter((item) => item.label)
      .map(item => ['友链', '书签'].includes(item.label) && /^\/link\/?$/.test(item.to) ? { ...item, label: '网站导航' } : item)
    return links
  } catch {
    return fallback
  }
}

export function parseFooterCopyright(value: string): FooterCopyrightPart[] {
  const text = value
  const chunks = text.split('{siteName}')
  return chunks.flatMap((chunk, index) => [
    ...(chunk ? [{ type: 'text' as const, text: chunk }] : []),
    ...(index < chunks.length - 1 ? [{ type: 'siteName' as const, text: '' }] : [])
  ])
}
