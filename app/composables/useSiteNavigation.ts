import type { Component } from 'vue'
import { mergeFooterArchiveLinks, parseFooterBottomLinks, publicArchivePath } from '~/utils/footer-links'
import type { ApiResult } from '~~/types/api'
import {
  Archive as ArchiveIcon,
  Clock3 as Clock3Icon,
  ExternalLink as ExternalLinkIcon,
  Folder as FolderIcon,
  House as HouseIcon,
  LayoutDashboard as LayoutDashboardIcon,
  Library as LibraryIcon,
  Link as LinkIcon,
  LogIn as LogInIcon,
  Mail as MailIcon,
  Newspaper as NewspaperIcon,
  Search as SearchIcon,
  Settings as SettingsIcon,
  Star as StarIcon,
  Tag as TagIcon,
  UserRound as UserRoundIcon
} from '@lucide/vue'
import {
  footerLinksFor, iconForMenuItem, parseFooterActions, parseFooterCopyright, resolveFooterItemPath,
  type FooterGroup, type MenuGroup, type MenuTreeItem, type MobileMenuItem, type TaxonomyItem
} from './navigation/menu'

export type * from './navigation/menu'

const footerActionIconMap: Record<string, Component> = {
  'i-lucide-library': LibraryIcon,
  'i-lucide-archive': ArchiveIcon,
  'i-lucide-user-round': UserRoundIcon,
  'i-lucide-settings': SettingsIcon,
  'i-lucide-newspaper': NewspaperIcon,
  'i-lucide-clock-3': Clock3Icon,
  'i-lucide-link': LinkIcon,
  'i-lucide-log-in': LogInIcon,
  'i-lucide-house': HouseIcon,
  'i-lucide-search': SearchIcon,
  'i-lucide-tag': TagIcon,
  'i-lucide-folder': FolderIcon,
  'i-lucide-layout-dashboard': LayoutDashboardIcon,
  'i-lucide-external-link': ExternalLinkIcon,
  'i-lucide-mail': MailIcon,
  'i-lucide-star': StarIcon
}

export async function useSiteNavigation() {
  const config = useRuntimeConfig()
  const route = useRoute()
  const { page: headerPage, syncScroll: syncHeaderState } = useSiteHeaderPage()
  const mobilePanelOpen = useState<boolean>('mobilePanelOpen', () => false)
  const siteSettings = useSiteSettings()
  const siteSettingsLoaded = useSiteSettingsLoaded()

  const siteName = computed(() => siteSettings.value.site_title || config.public.siteName || 'HEO')
  const brandText = computed(() => siteSettings.value.site_brand || 'DYU')
  const brandMarkStyle = computed(() => {
    const url = siteSettings.value.site_favicon
    return url
      ? {
          maskImage: `url("${url}")`,
          WebkitMaskImage: `url("${url}")`
        }
      : undefined
  })

  useHead({
    meta: computed(() => {
      const meta: { name: 'keywords', content: string }[] = []
      if (siteSettings.value.seo_keywords) {
        meta.push({ name: 'keywords', content: siteSettings.value.seo_keywords })
      }
      return meta
    })
  })

  const [{ data: categoryData }, { data: tagData }, { data: menuData }, { data: footerMenuData }, { data: postSummaryData }] = await Promise.all([
    useFetch<ApiResult<TaxonomyItem[]>>('/api/categories'),
    useFetch<ApiResult<TaxonomyItem[]>>('/api/tags'),
    useFetch<ApiResult<MenuGroup | null>>('/api/menus'),
    useFetch<ApiResult<MenuGroup | null>>('/api/menus/FOOTER'),
    useFetch<ApiResult<{ total: number }>>('/api/post-count')
  ])

  const categories = computed(() => categoryData.value?.data || [])
  const tags = computed(() => tagData.value?.data || [])
  const totalPosts = computed(() => postSummaryData.value?.data.total || 0)
  const cloudTags = computed(() => tags.value.slice(0, 12))
  const primaryMenuItems = computed<MenuTreeItem[]>(() => {
    const items = (menuData.value?.data?.items || []).slice().sort((a, b) => a.sort - b.sort)
    const roots = items
      .filter((item) => !item.parentId)
      .map((item) => ({
        ...item,
        children: items.filter((child) => child.parentId === item.id)
      }))
    const hasArchive = roots.some(item => /^\/archive\/?$/.test(item.url || resolveFooterItemPath(item)))
    return roots
      .filter(item => !hasArchive || item.children.length || !/^\/posts\/?$/.test(item.url || ''))
      .map(item => ({
        ...item,
        url: publicArchivePath(item.url || resolveFooterItemPath(item)),
        children: item.children.map(child => ({ ...child, url: publicArchivePath(child.url || resolveFooterItemPath(child)) }))
      }))
  })
  const mobileMenuItems = computed<MobileMenuItem[]>(() => {
    return primaryMenuItems.value.flatMap((item) => {
      const root = {
        key: `root-${item.id}`,
        title: item.title,
        to: item.url || '/',
        icon: item.icon || undefined,
        fallbackIcon: iconForMenuItem(item),
        targetBlank: item.targetBlank
      }

      const children = item.children.map((child) => ({
        key: `child-${child.id}`,
        title: child.title,
        to: child.url || '/',
        icon: child.icon || undefined,
        fallbackIcon: iconForMenuItem(child),
        targetBlank: child.targetBlank
      }))

      return [root, ...children]
    })
  })

  const footerGroups = computed<FooterGroup[]>(() => {
    const items = (footerMenuData.value?.data?.items || []).slice().sort((a, b) => a.sort - b.sort)
    const roots = items.filter((item) => !item.parentId)
    return roots
      .map((root) => {
        const children = items.filter((item) => item.parentId === root.id)
        return {
          title: root.title,
          links: mergeFooterArchiveLinks(footerLinksFor(root, children, categories.value, tags.value))
        }
      })
      .filter((group) => group.links.length)
  })

  const footerCopyrightParts = computed(() => parseFooterCopyright(siteSettings.value.footer_copyright))
  const footerBottomLinks = computed(() => mergeFooterArchiveLinks(parseFooterBottomLinks(siteSettings.value.footer_bottom_links)))
  const footerActionLinks = computed(() => mergeFooterArchiveLinks(parseFooterActions(siteSettings.value.footer_actions)))
  const footerActionLeft = computed(() => footerActionLinks.value.slice(0, Math.ceil(footerActionLinks.value.length / 2)))
  const footerActionRight = computed(() => footerActionLinks.value.slice(Math.ceil(footerActionLinks.value.length / 2)))
  const headerPath = computed(() => headerPage.value.path)
  const isArticleRoute = computed(() => headerPage.value.isArticle)
  const isScrolled = computed(() => headerPage.value.isScrolled && headerPage.value.title !== null)
  const scrollTitle = computed(() => headerPage.value.title || siteName.value)

  function footerActionIcon(icon?: string) {
    return footerActionIconMap[icon || ''] || LinkIcon
  }

  function scrollToTop() {
    window.scrollTo({
      top: 0,
      behavior: 'smooth'
    })
  }

  function closeMobilePanel() {
    mobilePanelOpen.value = false
  }

  function openMobilePanel() {
    mobilePanelOpen.value = true
  }

  function handleBrandClick() {
    if (route.path === '/') {
      window.dispatchEvent(new CustomEvent('home:reset'))
    }
  }

  return {
    siteSettings,
    siteSettingsLoaded,
    siteName,
    brandText,
    brandMarkStyle,
    categories,
    tags,
    totalPosts,
    cloudTags,
    primaryMenuItems,
    mobileMenuItems,
    footerGroups,
    footerCopyrightParts,
    footerBottomLinks,
    footerActionLeft,
    footerActionRight,
    footerActionIcon,
    mobilePanelOpen,
    headerPath,
    isScrolled,
    isArticleRoute,
    scrollTitle,
    syncHeaderState,
    scrollToTop,
    closeMobilePanel,
    openMobilePanel,
    handleBrandClick
  }
}
