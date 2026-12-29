import { shouldSendChat, trapChatFocus } from '~/utils/chat-interaction'
import type { ArticleChatCitation } from '~/utils/article-chat-markdown'
import { useChatHistory, type ArticleConversationItem } from '~/composables/article/useChatHistory'
import { consumeArticleChatStream, readStreamHttpError, getArticleChatError } from '~/utils/article-chat-stream'
import { useArticleCitation } from '~/composables/article/useArticleCitation'

export function useArticleChat(post: Readonly<Ref<{ slug: string }>>, articleContentEl: Ref<HTMLElement | null>) {
  const lifetime = new AbortController()
  let disposed = false
  const summaryQuestion = ref('')
  const summaryDialogDraft = ref('')
  const summaryDialogOpen = ref(false)
  const summaryQuota = ref<import('~~/types/dto/user').AiQuota>()
  const summaryNeedsLogin = ref(false)
  type ArticleChatMessage = { id: number | string, role: 'USER' | 'ASSISTANT', content: string, status: string, citations?: ArticleChatCitation[], error?: string | null }
  const summaryMessages = ref<ArticleChatMessage[]>([])
  const summaryStreamingId = ref<string | null>(null)
  const summaryReferenceSelections = ref<Record<string, { block: number, referenceId: number } | null>>({})
  const summaryConversationId = ref<number | null>(null)
  const summaryEntryLabel = computed(() => summaryQuestion.value.trim() ? '发送' : summaryConversationId.value || summaryMessages.value.length ? '继续对话' : '打开对话')
  const summaryEntryButton = ref<HTMLButtonElement | null>(null)
  const {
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
  } = useChatHistory(post, lifetime, setSummaryError)
  const summaryDialogLoading = ref(false)
  const summaryDialogError = ref('')
  const summaryRetryAction = shallowRef<(() => Promise<void>) | null>(null)
  const summaryRetryLabel = ref('重试')
  const summaryConversationBusy = ref(false)
  const summaryDialogEl = ref<HTMLElement | null>(null)
  const summaryViewportStyle = ref<Record<string, string>>({})
  let summaryLastAttempt: { question: string, userId: number | string, assistantId: string } | null = null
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

  onMounted(() => {
    void restoreSummaryConversation()
    window.addEventListener('keydown', handleSummaryDialogEscape)
  })

  onBeforeUnmount(() => {
    disposed = true
    lifetime.abort()
    unlockSummaryModal?.()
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

  const { goToArticleCitation } = useArticleCitation(articleContentEl, closeSummaryDialog)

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
