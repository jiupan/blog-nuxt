import { isBookmarkSpotlight } from '~~/types/dto/bookmark'
import type { AdminBookmark, AdminBookmarksPayload } from '~~/types/dto/bookmark'

export function useBookmarkList(payload: Readonly<Ref<AdminBookmarksPayload | undefined>>) {
  const items = computed(() => payload.value?.items ?? [])
  const sections = computed(() => payload.value?.sections ?? [])
  const isSpotlight = (item: AdminBookmark) => item.status === 'PUBLISHED' && isBookmarkSpotlight(item, payload.value?.settings.featuredId)
  const options = <T extends Record<string, string>>(labels: T) => (Object.keys(labels) as Array<keyof T & string>).map(value => ({ value, label: labels[value] }))
  const categoryOptions = computed(() => sections.value.map(({ id, name }) => ({ value: id, label: name })))

  const sectionOptions = computed(() => [{ value: 'all', label: '全部分类' } as const, ...categoryOptions.value])
  const statusLabels = { DRAFT: '草稿', PUBLISHED: '已发布', HIDDEN: '已下架' }
  const statusOptions = [{ value: 'all', label: '全部状态' }, ...options(statusLabels)]
  const query = ref('')
  const sectionFilter = ref<number | 'all'>('all')
  const statusFilter = ref<AdminBookmark['status'] | 'all'>('all')
  const openGroups = reactive(new Set<number>())
  const closedSearchGroups = reactive(new Set<number>())
  const filtering = computed(() => !!query.value.trim() || sectionFilter.value !== 'all' || statusFilter.value !== 'all')
  const domain = (url: string) => new URL(url).hostname.replace(/^www\./, '')
  const filtered = computed(() => {
    const keyword = query.value.trim().toLowerCase()
    return items.value.filter(item =>
      (!keyword || item.title.toLowerCase().includes(keyword) || item.url.toLowerCase().includes(keyword))
      && (statusFilter.value === 'all' || item.status === statusFilter.value)
      && (sectionFilter.value === 'all' || item.sectionId === sectionFilter.value)
    )
  })
  const pendingLinkOrder = ref<number[]>()
  const pendingSectionOrder = ref<number[]>()
  const orderedLinks = computed(() => {
    if (!pendingLinkOrder.value) return items.value
    const byId = new Map(items.value.map(item => [item.id, item]))
    return pendingLinkOrder.value.flatMap(id => byId.get(id) ?? [])
  })
  const visibleCategories = computed(() => {
    const categories = pendingSectionOrder.value
      ? pendingSectionOrder.value.flatMap(id => sections.value.filter(section => section.id === id))
      : sections.value
    const links = filtering.value ? filtered.value : orderedLinks.value
    return categories.flatMap((section) => {
      if (typeof sectionFilter.value === 'number' && sectionFilter.value !== section.id) return []
      const groupItems = links.filter(item => item.sectionId === section.id)
      if (!groupItems.length && filtering.value && sectionFilter.value !== section.id) return []
      return [{ ...section, items: groupItems }]
    })
  })
  const featuredLinks = computed(() => orderedLinks.value.filter(isSpotlight))

  watch([query, sectionFilter, statusFilter], () => closedSearchGroups.clear())

  function isGroupOpen(id: number) {
    return filtering.value ? !closedSearchGroups.has(id) : openGroups.has(id)
  }

  function toggleGroup(id: number) {
    const groups = filtering.value ? closedSearchGroups : openGroups
    if (groups.has(id)) groups.delete(id)
    else groups.add(id)
  }

  const sectionCounts = computed(() => {
    const counts = new Map<number, number>()
    for (const item of items.value) counts.set(item.sectionId, (counts.get(item.sectionId) ?? 0) + 1)
    return counts
  })

  watch(sections, (latest) => {
    if (typeof sectionFilter.value === 'number' && !latest.some(section => section.id === sectionFilter.value)) sectionFilter.value = 'all'
    const validIds = new Set(latest.map(section => section.id))
    for (const id of openGroups) {
      if (!validIds.has(id)) openGroups.delete(id)
    }
  })

  function resetFilters() {
    query.value = ''
    sectionFilter.value = 'all'
    statusFilter.value = 'all'
  }

  return {
    items,
    sections,
    isSpotlight,
    categoryOptions,
    sectionOptions,
    statusLabels,
    statusOptions,
    query,
    sectionFilter,
    statusFilter,
    openGroups,
    closedSearchGroups,
    filtering,
    domain,
    filtered,
    pendingLinkOrder,
    pendingSectionOrder,
    visibleCategories,
    featuredLinks,
    isGroupOpen,
    toggleGroup,
    sectionCounts,
    resetFilters
  }
}
