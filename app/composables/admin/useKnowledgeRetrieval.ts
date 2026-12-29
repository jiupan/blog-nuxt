import type { ApiResult } from '~~/types/api'
import { getApiErrorMessage } from '~/utils/api-error'

export function useKnowledgeRetrieval() {
  const toast = useToast()
  type RetrievalResult = {
    results: Array<{
      chunkId: number
      sourceType: 'POST' | 'FILE'
      chunkIndex: number
      title: string
      score: number
      headingPath?: string | null
      pageNumber?: number | null
      excerpt: string
    }>
    answer?: {
      answer: string
      citations: Array<{
        sourceType: 'POST' | 'FILE'
        postId?: number
        knowledgeFileId?: number
        title: string
        headingPath?: string | null
        pageNumber?: number | null
      }>
    } | null
    metrics: { retrievalMs: number; modelMs: number; durationMs: number }
  }

  const retrievalQuery = ref('')
  const retrievalTopK = ref(10)
  const generateAnswer = ref(true)
  const testingRetrieval = ref(false)
  const retrievalResult = ref<RetrievalResult | null>(null)

  async function runRetrieval() {
    if (!retrievalQuery.value.trim()) return
    testingRetrieval.value = true
    retrievalResult.value = null
    try {
      const result = await $fetch<ApiResult<RetrievalResult>>('/api/admin/knowledge/retrieval-test', {
        method: 'POST',
        body: { query: retrievalQuery.value, topK: retrievalTopK.value, generateAnswer: generateAnswer.value }
      })
      retrievalResult.value = result.data
    } catch (error: unknown) {
      toast.add({ title: '检索失败', description: getApiErrorMessage(error), color: 'error' })
    } finally {
      testingRetrieval.value = false
    }
  }

  return {
    retrievalQuery,
    retrievalTopK,
    generateAnswer,
    testingRetrieval,
    retrievalResult,
    runRetrieval
  }
}
