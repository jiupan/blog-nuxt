import { Prisma } from '@prisma/client'
import { prisma } from '../../utils/prisma'
import { normalizeSlug } from '../../utils/slug'
import { conflict } from '../../utils/api-error'
import type { MenuInput, MenuItemInput } from './menu.schema'
import { menuItemOrderBy } from './menu-read.service'

export {
  menuLocations,
  menuItemTypes,
  menuItemInputSchema,
  menuInputSchema,
  menusInputSchema,
  type MenuInput,
  type MenuItemInput,
  type MenuLocationInput
} from './menu.schema'
export {
  getPublicMenu,
  listAdminMenus,
  normalizeMenuLocation,
  defaultPrimaryMenu,
  defaultFooterMenu
} from './menu-read.service'

export async function saveMenus(input: MenuInput[]) {
  try {
    return await prisma.$transaction(async (tx) => {
      const incomingMenuIds = input
        .map((menu) => menu.id)
        .filter((id): id is number => Boolean(id && id > 0))

      await tx.menu.deleteMany({
        where: {
          ...(incomingMenuIds.length ? { id: { notIn: incomingMenuIds } } : {})
        }
      })

      const savedMenus = []
      for (const menu of input) {
        const savedMenu = await upsertMenu(tx, menu)
        await saveMenuItems(tx, savedMenu.id, menu.items)

        const menuWithItems = await tx.menu.findUnique({
          where: { id: savedMenu.id },
          include: {
            items: {
              orderBy: menuItemOrderBy()
            }
          }
        })

        if (menuWithItems) {
          savedMenus.push(menuWithItems)
        }
      }

      return savedMenus
    })
  } catch (error) {
    handleMenuWriteError(error)
  }
}

export function resolveMenuSlug(menu: Pick<MenuInput, 'name' | 'slug'>) {
  const slug = normalizeSlug(menu.slug || menu.name)
  return slug || `menu-${Date.now()}`
}

export function resolveMenuItemUrl(item: MenuItemInput) {
  if (item.url) return item.url
  if (item.type === 'HOME') return '/'
  if (item.type === 'ARCHIVE') return '/archive'
  if (item.type === 'CATEGORY' && item.targetSlug) return `/categories/${item.targetSlug}`
  if (item.type === 'TAG' && item.targetSlug) return `/tags/${item.targetSlug}`
  if ((item.type === 'POST' || item.type === 'PAGE') && item.targetSlug) return `/${item.targetSlug}`
  return ''
}

async function upsertMenu(tx: Prisma.TransactionClient, menu: MenuInput) {
  const data = {
    name: menu.name.trim(),
    slug: resolveMenuSlug(menu),
    description: menu.description?.trim() || null,
    location: menu.location,
    isActive: menu.isActive
  }

  return menu.id && menu.id > 0
    ? tx.menu.update({
        where: { id: menu.id },
        data
      })
    : tx.menu.create({ data })
}

async function saveMenuItems(tx: Prisma.TransactionClient, menuId: number, items: MenuItemInput[]) {
  const incomingItemIds = items
    .map((item) => item.id)
    .filter((id): id is number => Boolean(id && id > 0))

  await tx.menuItem.deleteMany({
    where: {
      menuId,
      ...(incomingItemIds.length ? { id: { notIn: incomingItemIds } } : {})
    }
  })

  const idMap = new Map<number, number>()
  const topLevelItems = items.filter((item) => !item.parentId)
  const childItems = items.filter((item) => item.parentId)
  const orderedItems = [...topLevelItems, ...childItems]

  for (const [index, item] of orderedItems.entries()) {
    const savedItem = await upsertMenuItem(tx, menuId, item, idMap, index)

    if (item.id) {
      idMap.set(item.id, savedItem.id)
    }
  }
}

function upsertMenuItem(
  tx: Prisma.TransactionClient,
  menuId: number,
  item: MenuItemInput,
  idMap: Map<number, number>,
  index: number
) {
  const parentId = item.parentId
    ? (item.parentId > 0 ? item.parentId : idMap.get(item.parentId)) || null
    : null
  const data = {
    menuId,
    parentId,
    title: item.title.trim(),
    url: resolveMenuItemUrl(item) || null,
    type: item.type,
    targetId: item.targetId || null,
    targetSlug: item.targetSlug?.trim() || null,
    targetBlank: item.targetBlank,
    badge: item.badge?.trim() || null,
    icon: item.icon?.trim() || null,
    sort: Number.isFinite(Number(item.sort)) ? Number(item.sort) : index,
    isVisible: item.isVisible
  }

  return item.id && item.id > 0
    ? tx.menuItem.update({
        where: { id: item.id },
        data
      })
    : tx.menuItem.create({ data })
}

function handleMenuWriteError(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
    throw conflict('菜单别名已存在，请换一个别名后重试')
  }

  throw error
}
