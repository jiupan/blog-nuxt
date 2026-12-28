import type { ResumeDocument } from '~/types/resume'

export function useResumeDraft(
  resume: ResumeDocument, currentResumeId: Ref<number | null>, user: Readonly<Ref<{ id: number } | null>>,
  replaceResume: (value: ResumeDocument) => void, showStatus: (message: string, error?: boolean) => void
) {
  const savedSnapshot = ref(JSON.stringify(resume))
  const dirty = computed(() => JSON.stringify(resume) !== savedSnapshot.value)
  const draftStored = ref(false)
  const confirmClearDraft = ref(false)
  let skipDraftSave = false
  let ownerKey = ''
  let lastStored: string | null = null
  const draftReady = ref(false)
  const draftKey = computed(() => `resume-draft-v1:${user.value?.id ?? 'guest'}`)
  const draftLabel = computed(() => dirty.value
    ? draftStored.value ? '草稿已存本机 · 未保存到简历库' : '未保存'
    : currentResumeId.value ? '已保存到简历库' : '示例简历')
  let draftTimer: ReturnType<typeof setTimeout> | undefined

  function persistDraft() {
    clearTimeout(draftTimer)
    if (!draftReady.value) return false
    if (skipDraftSave) return true
    try {
      if (ownerKey !== draftKey.value || localStorage.getItem(ownerKey) !== lastStored) {
        draftStored.value = false
        showStatus('本机草稿已在其他窗口更改，请先导出 JSON 备份当前内容', true)
        return false
      }
      const serialized = JSON.stringify({ document: resume, id: currentResumeId.value, savedSnapshot: savedSnapshot.value })
      localStorage.setItem(ownerKey, serialized)
      lastStored = serialized
      draftStored.value = true
      return true
    } catch {
      draftStored.value = false
      showStatus('本机草稿保存失败，请保存到简历库或导出 JSON 备份', true)
      return false
    }
  }

  function clearLocalDraft() {
    try {
      if (ownerKey !== draftKey.value || localStorage.getItem(ownerKey) !== lastStored) {
        showStatus('本机草稿已更改，请刷新后确认要清除的内容', true)
        return
      }
      localStorage.removeItem(ownerKey)
      lastStored = null
      sessionStorage.removeItem('resume-transfer-guest')
      clearTimeout(draftTimer)
      skipDraftSave = true
      draftStored.value = false
      confirmClearDraft.value = false
      showStatus('本机草稿已清除')
    } catch {
      showStatus('无法清除本机草稿，请重试', true)
    }
  }

  watch(resume, () => {
    if (!draftReady.value) return
    skipDraftSave = false
    draftStored.value = false
    clearTimeout(draftTimer)
    draftTimer = setTimeout(persistDraft, 300)
  }, { deep: true })

  onMounted(() => {
    try {
      // Carry the guest draft through login without attaching it to another user's saved document.
      ownerKey = draftKey.value
      const existing = localStorage.getItem(ownerKey)
      const guest = user.value && sessionStorage.getItem('resume-transfer-guest') === '1'
        ? localStorage.getItem('resume-draft-v1:guest') : null
      const transferGuest = guest && (!existing || window.confirm(
        '此账号已有本机草稿。要用登录前的访客草稿替换它吗？取消会保留两份草稿并打开账号草稿。'
      ))
      if (user.value) sessionStorage.removeItem('resume-transfer-guest')
      const stored = transferGuest ? guest : existing
      if (stored) {
        const draft = JSON.parse(stored)
        if (draft.document?.content?.basic && Array.isArray(draft.document.content.sections)) {
          replaceResume(draft.document)
          lastStored = existing
          currentResumeId.value = !transferGuest && Number.isSafeInteger(draft.id) && draft.id > 0 ? draft.id : null
          savedSnapshot.value = typeof draft.savedSnapshot === 'string' ? draft.savedSnapshot : savedSnapshot.value
          draftStored.value = true
          if (transferGuest) {
            const transferred = JSON.stringify({ ...draft, id: null })
            localStorage.setItem(ownerKey, transferred)
            lastStored = transferred
            localStorage.removeItem('resume-draft-v1:guest')
          }
          showStatus('已恢复上次编辑的本机草稿')
        }
      }
    } catch {
      showStatus('无法恢复本机草稿，可以导入此前备份的 JSON', true)
    }
    nextTick(() => {
      draftReady.value = true
    })
  })
  onBeforeUnmount(() => {
    if (dirty.value) persistDraft()
    clearTimeout(draftTimer)
  })

  return { savedSnapshot, dirty, draftLabel, draftStored, confirmClearDraft, persistDraft, clearLocalDraft }
}
