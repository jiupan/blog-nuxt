import type { Prisma } from '@prisma/client'
import { prisma } from '../../utils/prisma'
import { menuLocations, type MenuLocationInput } from './menu.schema'

export async function getPublicMenu(rawLocation?: string | null) {
  const location = normalizeMenuLocation(rawLocation)
  const menu = await prisma.menu.findFirst({
    where: {
      location,
      isActive: true
    },
    include: {
      items: {
        where: { isVisible: true },
        orderBy: menuItemOrderBy()
      }
    },
    orderBy: { id: 'asc' }
  })

  return menu || getDefaultMenu(location)
}

export async function listAdminMenus() {
  const menus = await prisma.menu.findMany({
    include: {
      items: {
        orderBy: menuItemOrderBy()
      }
    },
    orderBy: [
      { location: 'asc' },
      { id: 'asc' }
    ]
  })

  const data: Array<typeof menus[number] | ReturnType<typeof defaultPrimaryMenu> | ReturnType<typeof defaultFooterMenu>> = [...menus]
  if (!data.some((menu) => menu.location === 'PRIMARY')) {
    data.push(defaultPrimaryMenu())
  }
  if (!data.some((menu) => menu.location === 'FOOTER')) {
    data.push(defaultFooterMenu())
  }

  return data
}

export function normalizeMenuLocation(value?: string | null): MenuLocationInput {
  const location = String(value || 'PRIMARY').toUpperCase()
  return menuLocations.includes(location as MenuLocationInput)
    ? location as MenuLocationInput
    : 'PRIMARY'
}

export function defaultPrimaryMenu() {
  return {
    id: -1,
    name: '主菜单',
    slug: 'primary',
    description: '站点主导航',
    location: 'PRIMARY' as const,
    isActive: true,
    items: [
      { id: -12, parentId: null, title: '归档', url: '/archive', type: 'ARCHIVE' as const, targetId: null, targetSlug: null, targetBlank: false, badge: '', icon: '', sort: 1, isVisible: true },
      { id: -13, parentId: null, title: '网站导航', url: '/link', type: 'PAGE' as const, targetId: null, targetSlug: null, targetBlank: false, badge: '', icon: '', sort: 2, isVisible: true },
      { id: -14, parentId: null, title: '我的', url: '/about', type: 'PAGE' as const, targetId: null, targetSlug: null, targetBlank: false, badge: '', icon: '', sort: 3, isVisible: true }
    ]
  }
}

export function defaultFooterMenu() {
  return {
    id: -2,
    name: '底部菜单',
    slug: 'footer',
    description: '站点底部链接分组',
    location: 'FOOTER' as const,
    isActive: true,
    items: [
      { id: -21, parentId: null, title: '导航', url: null, type: 'CUSTOM' as const, targetId: null, targetSlug: null, targetBlank: false, badge: '', icon: '', sort: 0, isVisible: true },
      { id: -22, parentId: -21, title: '首页', url: '/', type: 'HOME' as const, targetId: null, targetSlug: null, targetBlank: false, badge: '', icon: '', sort: 0, isVisible: true },
      { id: -24, parentId: -21, title: '归档', url: '/archive', type: 'ARCHIVE' as const, targetId: null, targetSlug: null, targetBlank: false, badge: '', icon: '', sort: 2, isVisible: true },
      { id: -25, parentId: -21, title: '关于', url: '/about', type: 'PAGE' as const, targetId: null, targetSlug: 'about', targetBlank: false, badge: '', icon: '', sort: 3, isVisible: true },
      { id: -26, parentId: null, title: '分类', url: null, type: 'CATEGORY' as const, targetId: null, targetSlug: null, targetBlank: false, badge: '', icon: '', sort: 1, isVisible: true },
      { id: -27, parentId: null, title: '标签', url: null, type: 'TAG' as const, targetId: null, targetSlug: null, targetBlank: false, badge: '', icon: '', sort: 2, isVisible: true }
    ]
  }
}

function getDefaultMenu(location: MenuLocationInput) {
  if (location === 'PRIMARY') return defaultPrimaryMenu()
  if (location === 'FOOTER') return defaultFooterMenu()
  return null
}

export function menuItemOrderBy() {
  return [
    { sort: 'asc' },
    { id: 'asc' }
  ] satisfies Prisma.MenuItemOrderByWithRelationInput[]
}
