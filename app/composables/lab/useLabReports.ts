import { getCurrentMonth } from '~~/shared/month'
import type { DraftOrganizerResult, DraftPriority, MonthlyReviewResult, SiteInsightsResult } from '~/components/lab/lab.types'
import { getLabApiErrorMessage } from './request-error'

export function useLabReports() {
  const draftOrganizerLoading = ref(false)
  const draftOrganizerError = ref('')
  const draftOrganizerResult = ref<DraftOrganizerResult | null>(null)
  const siteInsightsLoading = ref(false)
  const siteInsightsError = ref('')
  const siteInsightsResult = ref<SiteInsightsResult | null>(null)
  const monthlyReviewMonth = ref(getCurrentMonth())
  const monthlyReviewLoading = ref(false)
  const monthlyReviewError = ref('')
  const monthlyReviewResult = ref<MonthlyReviewResult | null>(null)
  const monthlyCopied = ref(false)
  const monthlyCopyError = ref('')

  async function organizeDrafts() {
    if (draftOrganizerLoading.value) return

    draftOrganizerLoading.value = true
    draftOrganizerError.value = ''
    draftOrganizerResult.value = null

    try {
      const response = await $fetch<{ data: DraftOrganizerResult }>('/api/admin/ai/draft-organizer')
      draftOrganizerResult.value = response.data
    } catch (error: unknown) {
      draftOrganizerError.value = getLabApiErrorMessage(error, '草稿整理失败，请稍后重试', '请先登录后台账号后再使用草稿整理助手')
    } finally {
      draftOrganizerLoading.value = false
    }
  }

  async function generateSiteInsights() {
    if (siteInsightsLoading.value) return

    siteInsightsLoading.value = true
    siteInsightsError.value = ''
    siteInsightsResult.value = null

    try {
      const response = await $fetch<{ data: SiteInsightsResult }>('/api/admin/ai/site-insights')
      siteInsightsResult.value = response.data
    } catch (error: unknown) {
      siteInsightsError.value = getLabApiErrorMessage(error, '站点洞察生成失败，请稍后重试', '请先登录后台账号后再使用站点洞察')
    } finally {
      siteInsightsLoading.value = false
    }
  }

  async function generateMonthlyReview() {
    if (!monthlyReviewMonth.value || monthlyReviewLoading.value) return

    monthlyReviewLoading.value = true
    monthlyReviewError.value = ''
    monthlyReviewResult.value = null
    monthlyCopied.value = false
    monthlyCopyError.value = ''

    try {
      const response = await $fetch<{ data: MonthlyReviewResult }>('/api/admin/ai/monthly-review', {
        query: { month: monthlyReviewMonth.value }
      })
      monthlyReviewResult.value = response.data
    } catch (error: unknown) {
      monthlyReviewError.value = getLabApiErrorMessage(error, '月度内容回顾生成失败，请稍后重试', '请先登录后台账号后再使用月度内容回顾')
    } finally {
      monthlyReviewLoading.value = false
    }
  }

  async function copyMonthlyMarkdown() {
    if (!monthlyReviewResult.value?.markdown) return

    monthlyCopyError.value = ''

    try {
      await navigator.clipboard.writeText(monthlyReviewResult.value.markdown)
      monthlyCopied.value = true
      window.setTimeout(() => {
        monthlyCopied.value = false
      }, 1600)
    } catch {
      monthlyCopyError.value = '复制失败，请手动选中 Markdown 内容。'
    }
  }

  function formatMonthDate(value: string) {
    if (!value) return '-'
    const date = new Date(value)
    return `${date.getMonth() + 1}.${date.getDate()}`
  }

  function trendBarHeight(count: number) {
    const values = siteInsightsResult.value?.publishingTrend.map((item) => item.count) || []
    const max = Math.max(1, ...values)
    return Math.max(8, Math.round((count / max) * 100))
  }

  function draftPriorityLabel(priority: DraftPriority) {
    const labels: Record<DraftPriority, string> = {
      READY_TO_POLISH: '快完成',
      NEEDS_METADATA: '补信息',
      NEEDS_STRUCTURE: '补结构',
      EARLY_IDEA: '早期想法'
    }

    return labels[priority]
  }

  return {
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
  }
}
