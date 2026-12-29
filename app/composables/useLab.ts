import { labFeatures } from '~/components/lab/lab-features'
import type { LabFeature, SummaryPost } from '~/components/lab/lab.types'
import { useLabPostTools } from '~/composables/lab/useLabPostTools'
import { useLabReports } from '~/composables/lab/useLabReports'
import { useLabSearch } from '~/composables/lab/useLabSearch'

export function useLab() {
  const features = labFeatures
  const selectedFeature = ref<LabFeature | null>(null)
  const modalLoading = ref(false)
  const summaryPostId = ref('')
  const {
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
  } = useLabPostTools(summaryPostId)
  const {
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
  } = useLabSearch()
  const {
    draftOrganizerLoading,
    draftOrganizerError,
    draftOrganizerResult,
    siteInsightsLoading,
    siteInsightsError,
    siteInsightsResult,
    monthlyReviewMonth,
    monthlyReviewLoading,
    monthlyReviewError,
    monthlyReviewResult,
    monthlyCopied,
    monthlyCopyError,
    organizeDrafts,
    generateSiteInsights,
    generateMonthlyReview,
    copyMonthlyMarkdown,
    formatMonthDate,
    trendBarHeight,
    draftPriorityLabel
  } = useLabReports()
  const summarySelectOpen = ref(false)
  let modalTimer: ReturnType<typeof setTimeout> | undefined

  const { data: sessionData, status: sessionStatus, refresh: refreshSession } = useSiteAccount()
  const route = useRoute()
  const router = useRouter()
  const toast = useToast()
  const { data: quotaData, refresh: refreshQuota, clear: clearQuota } = useFetch<{ data: import('~~/types/dto/user').AccountUsage }>('/api/auth/usage', {
    key: 'lab-quota', server: false, immediate: false
  })
  watch(() => sessionData.value?.data.user?.id, (id) => {
    if (import.meta.server) return
    if (id) void refreshQuota()
    else clearQuota()
  }, { immediate: true })
  const labQuota = computed(() => quotaData.value?.data.lab)
  const selectedSummaryPost = ref<SummaryPost | null>(null)
  const isAdmin = computed(() => sessionData.value?.data.user?.role === 'ADMIN')
  const primaryActionLabel = computed(() => {
    if (selectedFeature.value?.id === 'ask-blog' && askLoading.value) return '正在回答'
    if (selectedFeature.value?.id === 'ask-blog') return '开始提问'
    if (selectedFeature.value?.id === 'semantic-search') return '开始搜索'
    if (selectedFeature.value?.id === 'article-summary') return '生成摘要'
    if (selectedFeature.value?.id === 'writing-assistant') return '开始分析'
    if (selectedFeature.value?.id === 'article-recommend') return '生成推荐'
    if (selectedFeature.value?.id === 'seo-checker') return '开始检查'
    if (selectedFeature.value?.id === 'dead-link-checker' && linkCheckLoading.value) return '正在检查'
    if (selectedFeature.value?.id === 'dead-link-checker') return '检查外链'
    if (selectedFeature.value?.id === 'draft-organizer' && draftOrganizerLoading.value) return '正在整理'
    if (selectedFeature.value?.id === 'draft-organizer') return '整理草稿'
    if (selectedFeature.value?.id === 'site-insights' && siteInsightsLoading.value) return '正在分析'
    if (selectedFeature.value?.id === 'site-insights') return '生成洞察'
    if (selectedFeature.value?.id === 'monthly-review' && monthlyReviewLoading.value) return '正在生成'
    if (selectedFeature.value?.id === 'monthly-review') return '生成月报'
    return '启动功能'
  })
  const isPrimaryActionDisabled = computed(() => {
    if (selectedFeature.value?.id === 'ask-blog') {
      return askQuestionLength.value < 5 || askQuestionLength.value > 300 || askLoading.value
    }

    if (selectedFeature.value?.id === 'article-summary') {
      return !summaryPostId.value || summaryLoading.value
    }

    if (selectedFeature.value?.id === 'article-recommend') {
      return !summaryPostId.value || recommendLoading.value
    }

    if (selectedFeature.value?.id === 'writing-assistant') {
      return !summaryPostId.value || writingLoading.value
    }

    if (selectedFeature.value?.id === 'seo-checker') {
      return !summaryPostId.value || seoCheckLoading.value
    }

    if (selectedFeature.value?.id === 'dead-link-checker') {
      return !summaryPostId.value || linkCheckLoading.value
    }

    if (selectedFeature.value?.id === 'draft-organizer') {
      return draftOrganizerLoading.value
    }

    if (selectedFeature.value?.id === 'site-insights') {
      return siteInsightsLoading.value
    }

    if (selectedFeature.value?.id === 'monthly-review') {
      return !monthlyReviewMonth.value || monthlyReviewLoading.value
    }

    if (selectedFeature.value?.id === 'semantic-search') {
      return !semanticQuery.value.trim() || semanticLoading.value
    }

    return false
  })

  function resetPostResults() {
    summaryResult.value = null
    summaryError.value = ''
    recommendResult.value = []
    recommendError.value = ''
    writingResult.value = null
    writingError.value = ''
    seoCheckResult.value = null
    seoCheckError.value = ''
    linkCheckResult.value = null
    linkCheckError.value = ''
  }

  function resetFeatureResults() {
    resetPostResults()
    askError.value = ''
    askResult.value = null
    draftOrganizerError.value = ''
    draftOrganizerResult.value = null
    siteInsightsError.value = ''
    siteInsightsResult.value = null
    monthlyReviewError.value = ''
    monthlyReviewResult.value = null
    monthlyCopied.value = false
    monthlyCopyError.value = ''
    semanticError.value = ''
    semanticResults.value = []
  }

  function openFeature(feature: LabFeature) {
    selectedFeature.value = feature
    resetFeatureResults()

    if (features.some((item) => item.id === feature.id)) {
      modalLoading.value = false
      clearTimeout(modalTimer)
      return
    }

    modalLoading.value = true
    clearTimeout(modalTimer)
    modalTimer = setTimeout(() => {
      modalLoading.value = false
    }, 1500)
  }

  function closeFeature() {
    selectedFeature.value = null
    modalLoading.value = false
    summaryLoading.value = false
    recommendLoading.value = false
    writingLoading.value = false
    seoCheckLoading.value = false
    askLoading.value = false
    linkCheckLoading.value = false
    draftOrganizerLoading.value = false
    siteInsightsLoading.value = false
    monthlyReviewLoading.value = false
    semanticLoading.value = false
    summarySelectOpen.value = false
    resetFeatureResults()
    clearTimeout(modalTimer)
  }

  function selectSummaryPost(post: SummaryPost) {
    selectedSummaryPost.value = post
    summaryPostId.value = String(post.id)
    resetPostResults()
    summarySelectOpen.value = false
  }

  async function loginForFeature() {
    const id = selectedFeature.value?.id
    if (!id) return
    try {
      sessionStorage.setItem('lab-login-draft', JSON.stringify({
        id, expires: Date.now() + 20 * 60_000, question: askQuestion.value,
        semantic: semanticQuery.value, postId: summaryPostId.value, month: monthlyReviewMonth.value
      }))
    } catch {
      toast.add({ title: '此浏览器无法保存当前输入', color: 'warning' })
    }
    await navigateTo({ path: '/login', query: { redirect: '/lab?continue=1' } })
  }

  onMounted(() => {
    if (route.query.continue !== '1') return
    try {
      const raw = sessionStorage.getItem('lab-login-draft')
      sessionStorage.removeItem('lab-login-draft')
      if (raw) {
        const draft = JSON.parse(raw)
        const feature = features.find(item => item.id === draft.id)
        if (feature && Number(draft.expires) > Date.now()) {
          openFeature(feature)
          if (typeof draft.question === 'string') askQuestion.value = draft.question.slice(0, 300)
          if (typeof draft.semantic === 'string') semanticQuery.value = draft.semantic.slice(0, 300)
          if (typeof draft.postId === 'string' && /^\d+$/.test(draft.postId)) {
            const id = draft.postId
            void $fetch<{ data: { items: SummaryPost[] } }>('/api/post-options', { query: { id } })
              .then(({ data }) => {
                if (!summaryPostId.value && data.items[0]) selectSummaryPost(data.items[0])
              }).catch(() => toast.add({ title: '请重新选择文章', color: 'warning' }))
          }
          if (typeof draft.month === 'string' && /^\d{4}-\d{2}$/.test(draft.month)) monthlyReviewMonth.value = draft.month
        }
      }
    } catch {
      return
    } finally {
      const query = { ...route.query }
      delete query.continue
      void router.replace({ query })
    }
  })

  async function handlePrimaryAction() {
    if (sessionStatus.value === 'pending' || sessionStatus.value === 'idle') await refreshSession()
    if (!sessionData.value?.data.user) return loginForFeature()
    if (selectedFeature.value?.id === 'ask-blog') {
      await askBlogQuestion()
    } else if (selectedFeature.value?.id === 'article-summary') {
      await generateSummary()
    } else if (selectedFeature.value?.id === 'semantic-search') {
      await runSemanticSearch()
    } else if (selectedFeature.value?.id === 'article-recommend') {
      await generateRecommendation()
    } else if (selectedFeature.value?.id === 'writing-assistant') {
      await generateWritingAnalysis()
    } else if (selectedFeature.value?.id === 'seo-checker') {
      await generateSeoCheck()
    } else if (selectedFeature.value?.id === 'dead-link-checker') {
      await checkExternalLinks()
    } else if (selectedFeature.value?.id === 'draft-organizer') {
      await organizeDrafts()
    } else if (selectedFeature.value?.id === 'site-insights') {
      await generateSiteInsights()
    } else if (selectedFeature.value?.id === 'monthly-review') {
      await generateMonthlyReview()
    }
    void refreshQuota()
  }

  onBeforeUnmount(() => {
    clearTimeout(modalTimer)
  })

  return {
    features,
    selectedFeature,
    modalLoading,
    summaryPostId,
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
    askQuestion,
    askLoading,
    askError,
    askResult,
    linkCheckLoading,
    linkCheckError,
    linkCheckResult,
    draftOrganizerLoading,
    draftOrganizerError,
    draftOrganizerResult,
    siteInsightsLoading,
    siteInsightsError,
    siteInsightsResult,
    monthlyReviewMonth,
    monthlyReviewLoading,
    monthlyReviewError,
    monthlyReviewResult,
    monthlyCopied,
    monthlyCopyError,
    semanticQuery,
    semanticLoading,
    semanticError,
    semanticResults,
    summarySelectOpen,
    sessionData,
    labQuota,
    loginForFeature,
    isAdmin,
    selectedSummaryPost,
    seoCheckProblems,
    askQuestionLength,
    primaryActionLabel,
    isPrimaryActionDisabled,
    openFeature,
    closeFeature,
    selectSummaryPost,
    handlePrimaryAction,
    askBlogQuestion,
    relationTypeLabel,
    formatMonthDate,
    trendBarHeight,
    draftPriorityLabel,
    linkStatusLabel,
    copyMonthlyMarkdown
  }
}
