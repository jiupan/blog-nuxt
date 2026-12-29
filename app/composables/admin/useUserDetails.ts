import type { AdminUserDetail, AdminUserListItem } from '~~/types/api'
import { getApiErrorMessage } from '~/utils/api-error'
import type { AdminUserAuditItem } from '~~/types/dto/user'

export function useUserDetails() {
  const toast = useToast()
  const detailOpen = ref(false)

  const detail = ref<AdminUserDetail | null>(null)
  const detailLoading = ref(false)
  const detailError = ref('')
  const auditLoading = ref(false)
  let detailId: number | undefined
  let detailRequest: AbortController | undefined

  watch(detailOpen, (open) => {
    if (!open) detailRequest?.abort()
  })
  onBeforeUnmount(() => detailRequest?.abort())

  async function openDetail(user: AdminUserListItem) {
    detailOpen.value = true
    await loadDetail(user.id)
  }
  async function loadDetail(id: number) {
    detailRequest?.abort()
    const request = new AbortController()
    detailRequest = request
    detailId = id
    detailError.value = ''
    auditLoading.value = false
    detailLoading.value = true
    detail.value = null
    try {
      const result = await $fetch<{ data: AdminUserDetail }>(`/api/admin/users/${id}`, { signal: request.signal })
      if (!request.signal.aborted) detail.value = result.data
    } catch (error) {
      if (!request.signal.aborted) detailError.value = getApiErrorMessage(error, { fallback: '加载用户详情失败' })
    } finally {
      if (detailRequest === request) detailLoading.value = false
    }
  }
  function retryDetail() {
    if (detailId !== undefined) void loadDetail(detailId)
  }

  async function loadMoreAudit() {
    const user = detail.value
    const request = detailRequest
    if (!user?.nextAuditCursor || !request || auditLoading.value) return
    auditLoading.value = true
    try {
      const { data } = await $fetch<{ data: { items: AdminUserAuditItem[], nextCursor: number | null } }>(`/api/admin/users/${user.id}/audit`, {
        query: { cursor: user.nextAuditCursor }, signal: request.signal
      })
      if (!request.signal.aborted && detail.value?.id === user.id) {
        detail.value.recentAuditLogs.push(...data.items)
        detail.value.nextAuditCursor = data.nextCursor
      }
    } catch (error) {
      if (!request.signal.aborted) toast.add({ title: getApiErrorMessage(error, { fallback: '加载管理记录失败' }), color: 'error' })
    } finally {
      if (detailRequest === request) auditLoading.value = false
    }
  }

  async function refreshOpenDetail(userId: number) {
    if (detailOpen.value && detailId === userId) await loadDetail(userId)
  }

  return {
    detailOpen,
    detail,
    detailLoading,
    detailError,
    auditLoading,
    openDetail,
    retryDetail,
    loadMoreAudit,
    refreshOpenDetail
  }
}
