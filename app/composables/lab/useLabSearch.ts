import type { AskResult, SemanticSearchResult } from '~/components/lab/lab.types'
import { getLabApiErrorMessage } from './request-error'

export function useLabSearch() {
  const askQuestion = ref('')
  const askLoading = ref(false)
  const askError = ref('')
  const askResult = ref<AskResult | null>(null)

  const semanticQuery = ref('')
  const semanticLoading = ref(false)
  const semanticError = ref('')
  const semanticResults = ref<SemanticSearchResult[]>([])

  const askQuestionLength = computed(() => askQuestion.value.trim().length)

  async function askBlogQuestion() {
    const question = askQuestion.value.trim()
    if (question.length < 5 || question.length > 300 || askLoading.value) return

    askLoading.value = true
    askError.value = ''
    askResult.value = null

    try {
      const response = await $fetch<{ data: AskResult }>('/api/ai/ask', {
        method: 'POST',
        body: { question }
      })
      askResult.value = response.data
    } catch (error: unknown) {
      askError.value = getLabApiErrorMessage(error, '问答生成失败，请检查 AI 配置和索引状态', '请先登录后再使用问问博客')
    } finally {
      askLoading.value = false
    }
  }

  async function runSemanticSearch() {
    const query = semanticQuery.value.trim()
    if (!query || semanticLoading.value) return

    semanticLoading.value = true
    semanticError.value = ''
    semanticResults.value = []

    try {
      const response = await $fetch<{ data: { items: SemanticSearchResult[] } }>('/api/ai/search', {
        query: { q: query, limit: 8 }
      })
      semanticResults.value = response.data.items
      if (!semanticResults.value.length) {
        semanticError.value = '没有找到相关内容，请先确认已在后台重建 AI 索引。'
      }
    } catch (error: unknown) {
      semanticError.value = getLabApiErrorMessage(error, '语义搜索失败，请检查 Embedding 配置和索引状态')
    } finally {
      semanticLoading.value = false
    }
  }

  return {
    askQuestion,
    askLoading,
    askError,
    askResult,
    semanticQuery,
    semanticLoading,
    semanticError,
    semanticResults,
    askQuestionLength,
    askBlogQuestion,
    runSemanticSearch
  }
}
