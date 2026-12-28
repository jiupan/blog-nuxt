import { shouldSendChat, trapChatFocus } from '~/utils/chat-interaction'
import type { ArticleChatCitation } from '~/utils/article-chat-markdown'

export function useArticleChat(post: Readonly<Ref<{ slug: string }>>, articleContentEl: Ref<HTMLElement | null>) {
  const lifetime = new AbortController()
  let disposed = false
  const summaryQuestion = ref('')
  const summaryDialogDraft = ref('')
  const summaryDialogOpen = ref(false)
  const summaryQuota = ref<import('~~/types/dto/user').AiQuota>()
  const summaryNeedsLogin = ref(false)
  type ArticleChatMessage = { id: number | string, role: 'USER' | 'ASSISTANT', content: string, status: string, citations?: ArticleChatCitation[], error?: string | null }
  type ArticleConversationItem = { id: number, status: 'ACTIVE' | 'ARCHIVED', title: string, messageCount: number, lastMessageAt: string, createdAt: string }
  const summaryMessages = ref<ArticleChatMessage[]>([])
  const summaryStreamingId = ref<string | null>(null)
  const summaryReferenceSelections = ref<Record<string, { block: number, referenceId: number } | null>>({})
  const summaryConversationId = ref<number | null>(null)
  const summaryEntryLabel = computed(() => summaryQuestion.value.trim() ? '发送' : summaryConversationId.value || summaryMessages.value.length ? '继续对话' : '打开对话')
  const summaryEntryButton = ref<HTMLButtonElement | null>(null)
  const summaryHistoryOpen = ref(false)
  const summaryHistoryLoading = ref(false)
  const summaryHistoryQuery = ref('')
  const summaryHistoryItems = ref<ArticleConversationItem[]>([])
  const summaryHistoryPage = ref(1)
  const summaryHistoryHasMore = ref(false)
  const summaryHistoryTotal = ref(0)
  const summaryDialogLoading = ref(false)
  const summaryDialogError = ref('')
  const summaryRetryAction = shallowRef<(() => Promise<void>) | null>(null)
  const summaryRetryLabel = ref('重试')
  const summaryConversationBusy = ref(false)
  const summaryDialogEl = ref<HTMLElement | null>(null)
  const summaryViewportStyle = ref<Record<string, string>>({})
  let summaryLastAttempt: { question: string, userId: number | string, assistantId: string } | null = null
  let summaryHistoryVersion = 0
  let summaryHistoryTimer: ReturnType<typeof setTimeout> | undefined
  let unlockSummaryModal: (() => void) | null = null
  function setSummaryError(error: unknown, retry: () => Promise<void>, label: string) {
    summaryDialogError.value = getArticleChatError(error)
    summaryRetryAction.value = retry
    summaryRetryLabel.value = label
  }
  async function runSummaryRetry() { await summaryRetryAction.value?.() }
  watch(summaryDialogDraft, async () => {
    await nextTick()
    const input = summaryDialogInput.value
    if (input) { input.style.height = 'auto'; input.style.height = Math.min(input.scrollHeight, 116) + 'px' }
  })
  watch(summaryHistoryQuery, () => {
    ++summaryHistoryVersion
    clearTimeout(summaryHistoryTimer)
    summaryHistoryTimer = setTimeout(() => { void loadSummaryHistory(true) }, 250)
  })
  watch(summaryDialogOpen, async open => {
    unlockSummaryModal?.()
    unlockSummaryModal = null
    if (!open) return
    const root = document.getElementById('__nuxt')
    const wasInert = root?.inert ?? false
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    if (root) root.inert = true
    const viewport = window.visualViewport
    const update = () => { summaryViewportStyle.value = viewport ? { height: viewport.height + 'px', top: viewport.offsetTop + 'px' } : {} }
    update()
    viewport?.addEventListener('resize', update)
    viewport?.addEventListener('scroll', update)
    unlockSummaryModal = () => {
      document.body.style.overflow = overflow
      if (root) root.inert = wasInert
      viewport?.removeEventListener('resize', update)
      viewport?.removeEventListener('scroll', update)
    }
    await nextTick()
    summaryDialogEl.value?.focus({ preventScroll: true })
  })
  const summaryDialogInput = ref<HTMLTextAreaElement | null>(null)
  const summaryMessagesEl = ref<HTMLElement | null>(null)
  let summaryDialogController: AbortController | null = null
  const summaryConversationRestored = ref(false)
  let summaryRestorePromise: Promise<void> | null = null
  let summarySavedScrollTop: number | null = null
  let summaryResumeScroll = false
  let summaryFocusOnOpen = false
  let summaryViewRestored = false
  const summaryHistoryGroups = computed(() => {
    const items = summaryHistoryItems.value
    const groups = new Map<string, ArticleConversationItem[]>()
    for (const item of items) {
      const label = conversationDateGroup(item.lastMessageAt)
      groups.set(label, [...(groups.get(label) || []), item])
    }
    return [...groups].map(([label, groupedItems]) => ({ label, items: groupedItems }))
  })

  onMounted(() => {
    void restoreSummaryConversation()
    window.addEventListener('keydown', handleSummaryDialogEscape)
  })

  onBeforeUnmount(() => {
    disposed = true
    ++summaryHistoryVersion
    lifetime.abort()
    unlockSummaryModal?.()
    clearTimeout(summaryHistoryTimer)
    summaryDialogController?.abort()
    window.removeEventListener('keydown', handleSummaryDialogEscape)
  })

  async function openSummaryDialog() {
    const question = summaryQuestion.value.trim()
    summaryResumeScroll = !question && summarySavedScrollTop !== null
    summaryFocusOnOpen = Boolean(question)
    summaryViewRestored = false
    summaryDialogOpen.value = true
    await restoreSummaryConversation()
    if (!summaryDialogOpen.value) return
    summaryFocusOnOpen = Boolean(question) || !summaryMessages.value.length
    await nextTick()
    focusSummaryDialogInput()
    if (!question) return
    if (!summaryConversationRestored.value || summaryDialogLoading.value) return
    summaryQuestion.value = ''
    await submitSummaryQuestion(question)
  }

  function closeSummaryDialog() {
    summarySavedScrollTop = summaryMessagesEl.value?.scrollTop ?? summarySavedScrollTop
    summaryHistoryOpen.value = false
    summaryDialogOpen.value = false
    unlockSummaryModal?.()
    unlockSummaryModal = null
    summaryEntryButton.value?.focus({ preventScroll: true })
  }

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

  async function switchSummaryConversation(conversationId: number) {
    if (summaryConversationBusy.value) return
    if (summaryDialogLoading.value || conversationId === summaryConversationId.value) {
      summaryHistoryOpen.value = false
      return
    }
    summaryDialogError.value = ''
    summaryConversationBusy.value = true
    try {
      const response = await $fetch<{ data: { conversation: { id: number }, messages: ArticleChatMessage[] } }>(`/api/posts/${post.value.slug}/chat/conversations/${conversationId}`, { method: 'PUT' })
      summaryConversationId.value = response.data.conversation.id
      summaryMessages.value = response.data.messages
      if (summaryLastAttempt?.question === summaryDialogDraft.value) summaryDialogDraft.value = ''
      summaryLastAttempt = null
      summaryReferenceSelections.value = {}
      summaryHistoryOpen.value = false
      await scrollSummaryMessages(false)
      summaryDialogInput.value?.focus()
    } catch (error: unknown) {
      setSummaryError(error, () => switchSummaryConversation(conversationId), '重新切换')
    } finally {
      summaryConversationBusy.value = false
    }
  }

  async function removeSummaryConversation(item: ArticleConversationItem) {
    if (summaryConversationBusy.value) return
    if (summaryDialogLoading.value || !window.confirm(`确定删除会话“${item.title}”吗？删除后无法恢复。`)) return
    summaryConversationBusy.value = true
    try {
      await $fetch(`/api/posts/${post.value.slug}/chat/conversations/${item.id}`, { method: 'DELETE' })
      summaryHistoryItems.value = summaryHistoryItems.value.filter(conversation => conversation.id !== item.id)
      summaryHistoryTotal.value = Math.max(0, summaryHistoryTotal.value - 1)
      if (item.id === summaryConversationId.value) {
        summaryConversationId.value = null
        summaryMessages.value = []
        summaryReferenceSelections.value = {}
        summaryDialogError.value = ''
      }
    } catch (error: unknown) {
      setSummaryError(error, () => removeSummaryConversation(item), '重试删除')
    } finally {
      summaryConversationBusy.value = false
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

  function goToArticleCitation(citation: ArticleChatCitation) {
    const path = citation.headingPath?.split(' / ').map(normalizeHeadingText).join('/')
    const headings = [...(articleContentEl.value?.querySelectorAll<HTMLElement>('h2, h3') || [])]
    let parent = ''
    const matches = headings.filter(heading => {
      const name = normalizeHeadingText(heading.textContent)
      if (heading.tagName === 'H2') parent = name
      const headingPath = heading.tagName === 'H3' && parent ? `${parent}/${name}` : name
      return path && headingPath === path
    })
    const target = matches.length === 1 ? matches[0] : articleContentEl.value

    closeSummaryDialog()
    window.requestAnimationFrame(() => {
      if (!target) return
      if (!target.hasAttribute('tabindex')) target.tabIndex = -1
      target.focus({ preventScroll: true })
      const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      target.scrollIntoView({ behavior: reducedMotion ? 'instant' : 'smooth', block: 'start' })
    })
  }

  function normalizeHeadingText(value?: string | null) {
    return (value || '').replace(/[\s＃#*_`]/g, '')
  }

  function focusSummaryDialogInput() {
    if (summaryViewRestored || !summaryConversationRestored.value) return
    const messages = summaryMessagesEl.value
    if (!messages) return
    messages.scrollTop = summaryResumeScroll && summarySavedScrollTop !== null ? summarySavedScrollTop : messages.scrollHeight
    summaryViewRestored = true
    if (summaryFocusOnOpen && window.matchMedia('(min-width: 641px)').matches) summaryDialogInput.value?.focus({ preventScroll: true })
  }

  function handleSummaryDialogEscape(event: KeyboardEvent) {
    if (!summaryDialogOpen.value || event.isComposing) return
    if (event.key === 'Escape') {
      event.preventDefault()
      if (summaryHistoryOpen.value) { summaryHistoryOpen.value = false; summaryDialogEl.value?.querySelector<HTMLButtonElement>('[aria-label="历史会话"]')?.focus() }
      else closeSummaryDialog()
    }
    if (summaryDialogEl.value) trapChatFocus(event, summaryDialogEl.value)
  }

  async function restoreSummaryConversation() {
    if (summaryConversationRestored.value) return
    if (summaryRestorePromise) return summaryRestorePromise
    summaryRestorePromise = (async () => {
      try {
        const response = await $fetch<{ data: { conversation: { id: number } | null, messages: ArticleChatMessage[], quota: import('~~/types/dto/user').AiQuota } }>(`/api/posts/${post.value.slug}/chat`, { signal: lifetime.signal })
        summaryConversationId.value = response.data.conversation?.id || null
        summaryMessages.value = response.data.messages
        summaryQuota.value = response.data.quota
        summaryNeedsLogin.value = false
        summaryConversationRestored.value = true
        summaryDialogError.value = ''
      } catch (error: unknown) {
        summaryNeedsLogin.value = (error as { statusCode?: number }).statusCode === 401
        setSummaryError(error, restoreSummaryConversation, '重新加载会话')
      } finally {
        summaryRestorePromise = null
      }
    })()
    return summaryRestorePromise
  }

  function handleSummaryComposerKeydown(event: KeyboardEvent) {
    if (!shouldSendChat(event)) return
    event.preventDefault()
    void sendSummaryDialogMessage()
  }

  async function sendSummaryDialogMessage() {
    const question = summaryDialogDraft.value.trim()
    if (summaryConversationBusy.value || !summaryConversationRestored.value || summaryDialogLoading.value) return
    if (question.length < 2 || question.length > 300) { summaryDialogError.value = '问题需要 2–300 个字'; summaryRetryAction.value = null; return }
    summaryDialogDraft.value = ''
    if (summaryLastAttempt?.question === question) await retrySummaryQuestion()
    else await submitSummaryQuestion(question)
  }

  async function submitSummaryQuestion(question: string, retryUserId?: number) {
    if (summaryDialogLoading.value || summaryConversationBusy.value) return
    if (question.length < 2 || question.length > 300) { summaryDialogError.value = '问题需要 2–300 个字'; summaryRetryAction.value = null; return }
    const temporaryId = retryUserId ?? `pending-${Date.now()}`
    const assistantTemporaryId = `stream-${Date.now()}`
    if (!retryUserId) summaryMessages.value.push({ id: temporaryId, role: 'USER', content: question, status: 'COMPLETED' })
    summaryMessages.value.push({ id: assistantTemporaryId, role: 'ASSISTANT', content: '', status: 'PENDING' })
    summaryLastAttempt = { question, userId: temporaryId, assistantId: assistantTemporaryId }
    summaryStreamingId.value = assistantTemporaryId
    summaryDialogLoading.value = true
    summaryDialogError.value = ''
    summaryDialogController = new AbortController()
    await scrollSummaryMessages(false)
    try {
      const response = await fetch(`/api/posts/${encodeURIComponent(post.value.slug)}/chat/stream`, {
        method: 'POST',
        signal: summaryDialogController.signal,
        headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
        body: JSON.stringify({ conversationId: summaryConversationId.value || undefined, message: question, retryMessageId: retryUserId })
      })
      if (!response.ok || !response.body) throw new Error(await readStreamHttpError(response))
      await consumeArticleChatStream(response.body, {
        meta: (data) => {
          const payload = data as { conversation: { id: number }, userMessage: ArticleChatMessage }
          if (summaryLastAttempt) summaryLastAttempt.userId = payload.userMessage.id
          summaryConversationId.value = payload.conversation.id
          const index = summaryMessages.value.findIndex(item => item.id === temporaryId)
          if (index >= 0) summaryMessages.value[index] = payload.userMessage
        },
        delta: (data) => {
          const follow = isSummaryAtEnd()
          const message = summaryMessages.value.find(item => item.id === assistantTemporaryId)
          if (message) message.content += String((data as { text?: string }).text || '')
          if (follow) void scrollSummaryMessages(false)
        },
        done: (data) => {
          const follow = isSummaryAtEnd()
          const payload = data as { assistantMessage: ArticleChatMessage }
          const index = summaryMessages.value.findIndex(item => item.id === assistantTemporaryId)
          if (index >= 0) summaryMessages.value[index] = payload.assistantMessage
          if (follow) void scrollSummaryMessages(false)
        },
        error: data => { throw new Error(String((data as { message?: string }).message || '回答生成失败，请稍后重试')) }
      })
      if (summaryMessages.value.some(item => item.id === assistantTemporaryId)) throw new Error('回答连接已中断，请重试')
      summaryLastAttempt = null
    } catch (error: unknown) {
      if (summaryDialogController?.signal.aborted) summaryDialogError.value = '已停止本次回答'
      else summaryDialogError.value = error instanceof Error ? error.message : getArticleChatError(error)
      if (!summaryDialogDraft.value) summaryDialogDraft.value = question
      summaryRetryAction.value = retrySummaryQuestion
      summaryRetryLabel.value = '重新生成回答'
      if (summaryDialogError.value.includes('已有回答') || summaryDialogError.value.includes('会话已变化')) {
        summaryRetryAction.value = async () => { summaryConversationRestored.value = false; await restoreSummaryConversation(); summaryLastAttempt = null }
        summaryRetryLabel.value = '重新加载会话'
      }
      const partial = summaryMessages.value.find(item => item.id === assistantTemporaryId)
      if (partial) { partial.status = summaryDialogController?.signal.aborted ? 'STOPPED' : 'FAILED'; if (!partial.content.trim()) partial.content = summaryDialogError.value }
    } finally {
      const follow = isSummaryAtEnd()
      summaryStreamingId.value = null
      summaryDialogLoading.value = false
      summaryDialogController = null
      if (!disposed) void $fetch<{ data: import('~~/types/dto/user').AiQuota }>(`/api/posts/${post.value.slug}/chat/quota`, { signal: lifetime.signal })
        .then(({ data }) => { summaryQuota.value = data }, () => {})
      if (follow) await scrollSummaryMessages(false)
    }
  }

  function stopSummaryDialogRequest() {
    summaryDialogController?.abort()
  }

  async function resetSummaryConversation() {
    if (summaryConversationBusy.value) return
    if (summaryDialogLoading.value || !summaryConversationId.value) return
    summaryHistoryOpen.value = false
    summaryConversationBusy.value = true
    try {
      await $fetch(`/api/posts/${post.value.slug}/chat`, { method: 'DELETE', body: { conversationId: summaryConversationId.value } })
      summaryConversationId.value = null
      summaryLastAttempt = null
      summaryMessages.value = []
      summaryReferenceSelections.value = {}
      summarySavedScrollTop = null
      summaryDialogError.value = ''
      summaryDialogDraft.value = ''
      await nextTick()
      summaryDialogInput.value?.focus()
    } catch (error: unknown) {
      setSummaryError(error, resetSummaryConversation, '重试新建')
    } finally {
      summaryConversationBusy.value = false
    }
  }

  async function retrySummaryQuestion() {
    if (summaryDialogLoading.value || !summaryLastAttempt) return
    const attempt = summaryLastAttempt
    if (summaryDialogDraft.value.trim() === attempt.question) summaryDialogDraft.value = ''
    summaryMessages.value = summaryMessages.value.filter(item => item.id !== attempt.assistantId && (typeof attempt.userId === 'number' || item.id !== attempt.userId))
    await submitSummaryQuestion(attempt.question, typeof attempt.userId === 'number' ? attempt.userId : undefined)
  }

  async function scrollSummaryMessages(smooth = true) {
    await nextTick()
    summaryMessagesEl.value?.scrollTo({ top: summaryMessagesEl.value.scrollHeight, behavior: smooth ? 'smooth' : 'auto' })
  }

  function isSummaryAtEnd() {
    const messages = summaryMessagesEl.value
    return Boolean(messages && messages.scrollHeight - messages.scrollTop - messages.clientHeight <= 64)
  }

  async function consumeArticleChatStream(
    body: ReadableStream<Uint8Array>,
    handlers: Record<'meta' | 'delta' | 'done' | 'error', (data: unknown) => void>
  ) {
    const reader = body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''
    while (true) {
      const { done, value } = await reader.read()
      buffer += decoder.decode(value, { stream: !done })
      const events = buffer.split(/\r?\n\r?\n/)
      buffer = events.pop() || ''
      for (const block of events) {
        const eventName = block.match(/^event:\s*(.+)$/m)?.[1]?.trim() as keyof typeof handlers | undefined
        const dataText = block.match(/^data:\s*(.+)$/m)?.[1]
        if (eventName && dataText && handlers[eventName]) handlers[eventName](JSON.parse(dataText))
      }
      if (done) break
    }
  }

  async function readStreamHttpError(response: Response) {
    const payload = await response.json().catch(() => null) as { statusMessage?: string, message?: string, data?: { message?: string } } | null
    return payload?.data?.message || payload?.statusMessage || payload?.message || '无法建立流式连接'
  }

  function getArticleChatError(error: unknown) {
    const candidate = error as { data?: { statusMessage?: string, message?: string, data?: { message?: string } }, statusMessage?: string }
    return candidate.data?.data?.message || candidate.data?.statusMessage || candidate.data?.message || candidate.statusMessage || '回答生成失败，请稍后重试'
  }

  return {
    summaryQuestion, summaryDialogDraft, summaryDialogOpen,
    summaryQuota, summaryNeedsLogin, summaryMessages,
    summaryStreamingId, summaryReferenceSelections, summaryConversationId,
    summaryEntryLabel, summaryEntryButton, summaryHistoryOpen,
    summaryHistoryLoading, summaryHistoryQuery, summaryHistoryItems,
    summaryHistoryHasMore, summaryHistoryTotal, summaryDialogLoading,
    summaryDialogError, summaryRetryAction, summaryRetryLabel,
    summaryConversationBusy, summaryDialogEl, summaryViewportStyle,
    runSummaryRetry, summaryDialogInput, summaryMessagesEl,
    summaryConversationRestored, summaryHistoryGroups, openSummaryDialog,
    closeSummaryDialog, toggleSummaryHistory, loadSummaryHistory,
    switchSummaryConversation, removeSummaryConversation, formatConversationTime,
    goToArticleCitation, focusSummaryDialogInput, handleSummaryComposerKeydown,
    sendSummaryDialogMessage, stopSummaryDialogRequest, resetSummaryConversation
  }
}
