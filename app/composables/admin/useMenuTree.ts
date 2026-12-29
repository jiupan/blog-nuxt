import type { MenuGroup, MenuItem } from '~~/types/dto/menu'
import { normalizeItems, createTempId } from '~/utils/admin/menu-items'

export function useMenuTree() {
  type TreeNode = {
    item: MenuItem
    children: MenuItem[]
  }

  const menus = ref<MenuGroup[]>([])

  const selectedMenuId = ref<number | null>(null)
  const expandedItemId = ref<number | null>(null)
  const openGroupIds = ref(new Set<number>())

  const selectedMenu = computed(
    () => menus.value.find((menu) => menu.id === selectedMenuId.value) || null
  )
  const selectedItems = computed(() => normalizeItems(selectedMenu.value?.items || []))
  const treeItems = computed<TreeNode[]>(() => {
    const roots = selectedItems.value.filter((item) => !item.parentId)
    return roots.map((item) => ({
      item,
      children: selectedItems.value.filter((child) => child.parentId === item.id)
    }))
  })
  const activeItem = computed(
    () =>
      selectedItems.value.find((item) => item.id === expandedItemId.value) ||
      treeItems.value[0]?.item ||
      null
  )
  const activeItemId = computed(() => activeItem.value?.id ?? null)

  function selectItem(item: MenuItem) {
    expandedItemId.value = item.id
  }

  function isGroupOpen(id: number | null) {
    return id !== null && openGroupIds.value.has(id)
  }

  function toggleGroup(item: MenuItem) {
    if (item.id === null) return
    if (openGroupIds.value.delete(item.id)) {
      if (activeItem.value?.parentId === item.id) selectItem(item)
    } else {
      openGroupIds.value.add(item.id)
    }
  }

  function createQuickMenu() {
    const menu: MenuGroup = {
      id: createTempId(),
      name: `新菜单 ${menus.value.length + 1}`,
      slug: '',
      description: '',
      location: menus.value.length === 0 ? 'PRIMARY' : 'CUSTOM',
      isActive: true,
      items: []
    }
    menus.value.push(menu)
    selectedMenuId.value = menu.id
    addRootMenuItem()
  }

  function addRootMenuItem() {
    if (!selectedMenu.value) {
      createQuickMenu()
      return
    }

    const item: MenuItem = {
      id: createTempId(),
      parentId: null,
      title: '新菜单',
      url: '/',
      type: 'PAGE',
      targetId: null,
      targetSlug: '',
      targetBlank: false,
      badge: '',
      icon: 'i-lucide-file-text',
      sort: nextSort(null),
      isVisible: true
    }
    selectedMenu.value.items.push(item)
    expandedItemId.value = item.id
  }

  function addChildMenuItem(parent: MenuItem) {
    if (!selectedMenu.value) return
    if (!parent.id) parent.id = createTempId()

    const item: MenuItem = {
      id: createTempId(),
      parentId: parent.id,
      title: '子菜单',
      url: '/',
      type: 'PAGE',
      targetId: null,
      targetSlug: '',
      targetBlank: false,
      badge: '',
      icon: 'i-lucide-file-text',
      sort: nextSort(parent.id),
      isVisible: true
    }

    selectedMenu.value.items.push(item)
    openGroupIds.value.add(parent.id)
    expandedItemId.value = item.id
  }

  function reorderRoots(nodes: TreeNode[]) {
    nodes.forEach((node, index) => {
      node.item.sort = index
    })
  }
  function reorderChildren(items: MenuItem[]) {
    items.forEach((item, index) => {
      item.sort = index
    })
  }

  function moveItem(item: MenuItem, direction: -1 | 1) {
    if (!selectedMenu.value) return
    const siblings = getSiblings(item)
    const index = siblings.findIndex((sibling) => sibling.id === item.id)
    const targetIndex = index + direction
    if (index < 0 || targetIndex < 0 || targetIndex >= siblings.length) return

    const target = siblings[targetIndex]
    if (!target) return
    const currentSort = item.sort
    item.sort = target.sort
    target.sort = currentSort
    normalizeSort(item.parentId ?? null)
  }

  function indentItem(item: MenuItem) {
    if (!selectedMenu.value || item.parentId) return
    const roots = getSiblings(item)
    const index = roots.findIndex((sibling) => sibling.id === item.id)
    const parent = roots[index - 1]
    if (!parent?.id) return
    item.parentId = parent.id
    item.sort = nextSort(parent.id)
    normalizeSort(null)
    normalizeSort(parent.id)
  }

  function outdentItem(item: MenuItem) {
    if (!selectedMenu.value || !item.parentId) return
    const parent = selectedMenu.value.items.find((menuItem) => menuItem.id === item.parentId)
    item.parentId = null
    item.sort = parent ? parent.sort + 1 : nextSort(null)
    normalizeSort(null)
  }

  function duplicateItem(item: MenuItem) {
    if (!selectedMenu.value) return
    const copy = {
      ...structuredClone(item),
      id: createTempId(),
      title: `${item.title} 副本`,
      sort: nextSort(item.parentId ?? null)
    }
    selectedMenu.value.items.push(copy)
    expandedItemId.value = copy.id
  }

  function deleteMenuItem(id: number | null) {
    if (!selectedMenu.value) return
    const deletedItem = selectedItems.value.find((item) => item.id === id)
    const childIds = selectedMenu.value.items
      .filter((item) => item.parentId === id)
      .map((item) => item.id)
    selectedMenu.value.items = selectedMenu.value.items.filter(
      (item) => item.id !== id && !childIds.includes(item.id)
    )
    normalizeSort(null)
    if (id !== null) openGroupIds.value.delete(id)
    if (!selectedItems.value.some((item) => item.id === expandedItemId.value)) {
      expandedItemId.value = deletedItem?.parentId ?? treeItems.value[0]?.item.id ?? null
    }
  }

  function getSiblings(item: MenuItem) {
    return selectedItems.value.filter((sibling) => sibling.parentId === item.parentId)
  }

  function canMove(item: MenuItem, direction: -1 | 1) {
    const siblings = getSiblings(item)
    const index = siblings.findIndex((sibling) => sibling.id === item.id)
    return direction === -1 ? index > 0 : index >= 0 && index < siblings.length - 1
  }

  function canIndent(item: MenuItem) {
    if (item.parentId) return false
    const siblings = getSiblings(item)
    return siblings.findIndex((sibling) => sibling.id === item.id) > 0
  }

  function nextSort(parentId: number | null) {
    const siblings = selectedMenu.value?.items.filter((item) => item.parentId === parentId) || []
    return siblings.length ? Math.max(...siblings.map((item) => item.sort)) + 1 : 0
  }

  function normalizeSort(parentId: number | null) {
    if (!selectedMenu.value) return
    normalizeItems(selectedMenu.value.items)
      .filter((item) => item.parentId === parentId)
      .forEach((item, index) => {
        item.sort = index
      })
  }

  return {
    menus,
    selectedMenuId,
    expandedItemId,
    openGroupIds,
    selectedMenu,
    treeItems,
    activeItem,
    activeItemId,
    selectItem,
    isGroupOpen,
    toggleGroup,
    createQuickMenu,
    addRootMenuItem,
    addChildMenuItem,
    reorderRoots,
    reorderChildren,
    moveItem,
    indentItem,
    outdentItem,
    duplicateItem,
    deleteMenuItem,
    canMove,
    canIndent
  }
}
