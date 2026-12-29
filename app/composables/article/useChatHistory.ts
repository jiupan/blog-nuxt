export type ArticleConversationItem = { id: number, status: 'ACTIVE' | 'ARCHIVED', title: string, messageCount: number, lastMessageAt: string, createdAt: string }

export function useChatHistory(
  post: Readonly<Ref<{ slug: string }>>,
  lifetime: AbortController,
  setSummaryError: (error: unknown, retry: () => Promise<void>, label: string) => void
) {
  const summaryHistoryOpen = ref(false)
  const summaryHistoryLoading = ref(false)
  const summaryHistoryQuery = ref('')
  const summaryHistoryItems = ref<ArticleConversationItem[]>([])
  const summaryHistoryPage = ref(1)
  const summaryHistoryHasMore = ref(false)
  const summaryHistoryTotal = ref(0)

  let summaryHistoryVersion = 0
  let summaryHistoryTimer: ReturnType<typeof setTimeout> | undefined

  watch(summaryHistoryQuery, () => {
    ++summaryHistoryVersion
    clearTimeout(summaryHistoryTimer)
    summaryHistoryTimer = setTimeout(() => { void loadSummaryHistory(true) }, 250)
  })

  const summaryHistoryGroups = computed(() => {
    const items = summaryHistoryItems.value
    const groups = new Map<string, ArticleConversationItem[]>()
    for (const item of items) {
      const label = conversationDateGroup(item.lastMessageAt)
      groups.set(label, [...(groups.get(label) || []), item])
    }
    return [...groups].map(([label, groupedItems]) => ({ label, items: groupedItems }))
  })

  async function toggleSummaryHistory() {
    summaryHistoryOpen.value = !summaryHistoryOpen.value
    if (summaryHistoryOpen.value) await loadSummaryHistory(true)
  }

  async function loadSummaryHistory(reset: boolean) {
    if (summaryHistoryLoading.value && !reset) return
    const version = ++summaryHistoryVersion
    if (reset) {
      summaryHistoryPage.value = 1
      summaryHistoryItems.value = []
    }
    summaryHistoryLoading.value = true
    try {
      const response = await $fetch<{ data: { items: ArticleConversationItem[], pagination: { page: number, total: number, hasMore: boolean } } }>(`/api/posts/${post.value.slug}/chat/conversations`, {
        signal: lifetime.signal,
        query: { page: summaryHistoryPage.value, pageSize: 20, search: summaryHistoryQuery.value.trim() || undefined }
      })
      if (version !== summaryHistoryVersion) return
      summaryHistoryItems.value.push(...response.data.items)
      summaryHistoryTotal.value = response.data.pagination.total
      summaryHistoryHasMore.value = response.data.pagination.hasMore
      if (response.data.pagination.hasMore) summaryHistoryPage.value += 1
    } catch (error: unknown) {
      if (version === summaryHistoryVersion) setSummaryError(error, () => loadSummaryHistory(true), '重新加载历史')
    } finally {
      if (version === summaryHistoryVersion) summaryHistoryLoading.value = false
    }
  }

  function conversationDateGroup(value: string) {
    const date = new Date(value)
    const today = new Date(); today.setHours(0, 0, 0, 0)
    const target = new Date(date); target.setHours(0, 0, 0, 0)
    const days = Math.round((today.getTime() - target.getTime()) / 86400000)
    if (days === 0) return '今天'
    if (days <= 7) return '最近 7 天'
    return '更早'
  }

  function formatConversationTime(value: string) {
    const date = new Date(value)
    return conversationDateGroup(value) === '今天'
      ? date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
      : date.toLocaleDateString('zh-CN', { month: 'numeric', day: 'numeric' })
  }

  onBeforeUnmount(() => {
    ++summaryHistoryVersion
    clearTimeout(summaryHistoryTimer)
  })

  return {
    summaryHistoryOpen,
    summaryHistoryLoading,
    summaryHistoryQuery,
    summaryHistoryItems,
    summaryHistoryHasMore,
    summaryHistoryTotal,
    summaryHistoryGroups,
    toggleSummaryHistory,
    loadSummaryHistory,
    formatConversationTime
  }
}
