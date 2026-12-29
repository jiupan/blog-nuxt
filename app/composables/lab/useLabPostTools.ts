import { relationLabels, type PostRelationType } from '~~/shared/post-relations'
import type {
  LinkCheckResult,
  LinkCheckStatus,
  RecommendResultItem,
  SeoCheckResult,
  SummaryResult,
  WritingAssistantResult
} from '~/components/lab/lab.types'
import { getLabApiErrorMessage } from './request-error'

export function useLabPostTools(summaryPostId: Ref<string>) {
  const summaryLoading = ref(false)
  const summaryError = ref('')
  const summaryResult = ref<SummaryResult | null>(null)
  const recommendLoading = ref(false)
  const recommendError = ref('')
  const recommendResult = ref<RecommendResultItem[]>([])
  const writingLoading = ref(false)
  const writingError = ref('')
  const writingResult = ref<WritingAssistantResult | null>(null)
  const seoCheckLoading = ref(false)
  const seoCheckError = ref('')
  const seoCheckResult = ref<SeoCheckResult | null>(null)

  const linkCheckLoading = ref(false)
  const linkCheckError = ref('')
  const linkCheckResult = ref<LinkCheckResult | null>(null)

  const seoCheckProblems = computed(() => seoCheckResult.value?.issues.filter((issue) => issue.type !== 'success') || [])

  function postAction(
    loading: Ref<boolean>, errorMessage: Ref<string>,
    reset: () => void, execute: (postId: number) => Promise<void>,
    fallback: string, authMessage: string
  ) {
    return async () => {
      if (!summaryPostId.value || loading.value) return
      loading.value = true
      errorMessage.value = ''
      reset()
      try {
        await execute(Number(summaryPostId.value))
      } catch (error: unknown) {
        errorMessage.value = getLabApiErrorMessage(error, fallback, authMessage)
      } finally {
        loading.value = false
      }
    }
  }

  const generateSummary = postAction(
    summaryLoading, summaryError,
    () => { summaryResult.value = null },
    async postId => {
      const response = await $fetch<{ data: { result: SummaryResult } }>('/api/ai/summarize', {
        method: 'POST',
        body: { postId }
      })
      summaryResult.value = response.data.result
    },
    '摘要生成失败，请稍后重试', '请先登录后再使用 AI 摘要功能'
  )

  const generateRecommendation = postAction(
    recommendLoading, recommendError,
    () => { recommendResult.value = [] },
    async postId => {
      const response = await $fetch<{ data: { items: RecommendResultItem[] } }>('/api/ai/related-posts', {
        method: 'POST',
        body: { postId }
      })
      recommendResult.value = response.data.items
    },
    '关联推荐生成失败，请稍后重试', '请先登录后再使用 AI 推荐功能'
  )

  const generateWritingAnalysis = postAction(
    writingLoading, writingError,
    () => { writingResult.value = null },
    async postId => {
      const response = await $fetch<{ data: WritingAssistantResult }>('/api/ai/writing-assistant', {
        method: 'POST',
        body: { postId }
      })
      writingResult.value = response.data
    },
    '写作分析失败，请稍后重试', '请先登录后再使用 AI 写作助手'
  )

  const generateSeoCheck = postAction(
    seoCheckLoading, seoCheckError,
    () => { seoCheckResult.value = null },
    async postId => {
      const response = await $fetch<{ data: SeoCheckResult }>('/api/ai/seo-check', {
        method: 'POST',
        body: { postId }
      })
      seoCheckResult.value = response.data
    },
    'SEO 检查失败，请稍后重试', '请先登录后再使用 AI SEO 检查'
  )

  const checkExternalLinks = postAction(
    linkCheckLoading, linkCheckError,
    () => { linkCheckResult.value = null },
    async postId => {
      const response = await $fetch<{ data: LinkCheckResult }>('/api/ai/link-checker', {
        method: 'POST',
        body: { postId }
      })
      linkCheckResult.value = response.data
    },
    '外链检查失败，请稍后重试', '请先登录后再使用外链检查助手'
  )

  function relationTypeLabel(type: PostRelationType) {
    return relationLabels[type] || '推荐'
  }

  function linkStatusLabel(status: LinkCheckStatus) {
    const labels: Record<LinkCheckStatus, string> = {
      OK: '正常',
      REDIRECT: '跳转',
      BROKEN: '失效',
      TIMEOUT: '超时',
      BLOCKED: '已跳过',
      UNKNOWN: '未知'
    }

    return labels[status]
  }

  return {
    summaryLoading,
    summaryError,
    summaryResult,
    recommendLoading,
    recommendError,
    recommendResult,
    writingLoading,
    writingError,
    writingResult,
    seoCheckLoading,
    seoCheckError,
    seoCheckResult,
    linkCheckLoading,
    linkCheckError,
    linkCheckResult,
    seoCheckProblems,
    generateSummary,
    generateRecommendation,
    generateWritingAnalysis,
    generateSeoCheck,
    checkExternalLinks,
    relationTypeLabel,
    linkStatusLabel
  }
}
