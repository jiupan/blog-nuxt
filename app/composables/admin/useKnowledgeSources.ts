import type { ApiResult } from '~~/types/api'
import type { KnowledgeDocumentItem, KnowledgeFileItem } from '~~/types/dto/knowledge'
import { getApiErrorMessage } from '~/utils/api-error'

export function useKnowledgeSources(refreshAll: () => Promise<void>, refreshFiles: () => Promise<void>) {
  const toast = useToast()
  type KnowledgeDetail = KnowledgeDocumentItem & {
    chunks: Array<{
      id: number
      chunkIndex: number
      headingPath?: string | null
      content: string
      tokenCount: number
    }>
  }
  type KnowledgeFileDetail = KnowledgeFileItem & {
    chunks: Array<{
      id: number
      chunkIndex: number
      headingPath?: string | null
      pageNumber?: number | null
      content: string
      tokenCount: number
    }>
  }

  const syncingAll = ref(false)
  const syncingPostId = ref<number | null>(null)
  const selectedDocument = ref<KnowledgeDetail | null>(null)
  const knowledgeFileInput = ref<HTMLInputElement | null>(null)
  const uploadingFile = ref(false)
  const visibilityFileId = ref<number | null>(null)
  const syncingFileId = ref<number | null>(null)
  const selectedFile = ref<KnowledgeFileDetail | null>(null)

  async function syncAll() {
    syncingAll.value = true
    try {
      const result = await $fetch<ApiResult<{ alreadyRunning: boolean }>>('/api/admin/knowledge/sync-all', {
        method: 'POST'
      })
      toast.add({ title: result.data.alreadyRunning ? '同步任务正在执行' : '同步任务已提交', color: 'success' })
      await refreshAll()
    } catch (error: unknown) {
      toast.add({ title: '提交失败', description: getApiErrorMessage(error), color: 'error' })
    } finally {
      syncingAll.value = false
    }
  }
  async function syncPost(postId: number) {
    syncingPostId.value = postId
    try {
      await $fetch(`/api/admin/knowledge/documents/${postId}/sync`, { method: 'POST' })
      toast.add({ title: '文章同步任务已提交', color: 'success' })
      await refreshAll()
    } catch (error: unknown) {
      toast.add({ title: '同步失败', description: getApiErrorMessage(error), color: 'error' })
    } finally {
      syncingPostId.value = null
    }
  }
  async function disablePost(postId: number) {
    if (!confirm('停用后将移除该文章的知识分块，原文章会保留。继续吗？')) return
    try {
      await $fetch(`/api/admin/knowledge/documents/${postId}/enabled`, {
        method: 'PUT',
        body: { enabled: false }
      })
      await refreshAll()
      toast.add({ title: '已停用知识索引', color: 'success' })
    } catch (error: unknown) {
      toast.add({ title: '停用失败', description: getApiErrorMessage(error), color: 'error' })
    }
  }
  async function showDocument(postId: number) {
    try {
      const result = await $fetch<ApiResult<KnowledgeDetail>>(`/api/admin/knowledge/documents/${postId}`)
      selectedFile.value = null
      selectedDocument.value = result.data
    } catch (error: unknown) {
      toast.add({ title: '分块加载失败', description: getApiErrorMessage(error), color: 'error' })
    }
  }
  async function toggleFileVisibility(file: KnowledgeFileItem) {
    const readerVisible = !file.readerVisible
    if (readerVisible && !confirm(`允许所有登录读者通过搜索和问答查看《${file.name}》的内容片段？`)) return
    visibilityFileId.value = file.id
    try {
      await $fetch(`/api/admin/knowledge/files/${file.id}/visibility`, { method: 'PUT', body: { readerVisible } })
      await refreshFiles()
      toast.add({ title: readerVisible ? '已向登录读者开放检索' : '已限制为仅管理员可检索', color: 'success' })
    } catch (error: unknown) {
      toast.add({ title: '修改检索范围失败', description: getApiErrorMessage(error), color: 'error' })
    } finally {
      visibilityFileId.value = null
    }
  }
  async function uploadKnowledgeFile(event: Event) {
    const input = event.target as HTMLInputElement
    const file = input.files?.[0]
    if (!file) return
    uploadingFile.value = true
    try {
      const body = new FormData()
      body.append('file', file)
      await $fetch('/api/admin/knowledge/files', { method: 'POST', body })
      toast.add({ title: '文件已上传，正在后台同步', color: 'success' })
      await refreshAll()
    } catch (error: unknown) {
      toast.add({ title: '上传失败', description: getApiErrorMessage(error), color: 'error' })
    } finally {
      uploadingFile.value = false
      input.value = ''
    }
  }
  async function showKnowledgeFile(id: number) {
    try {
      const result = await $fetch<ApiResult<KnowledgeFileDetail>>(`/api/admin/knowledge/files/${id}`)
      selectedDocument.value = null
      selectedFile.value = result.data
    } catch (error: unknown) {
      toast.add({ title: '分块加载失败', description: getApiErrorMessage(error), color: 'error' })
    }
  }
  async function syncKnowledgeFile(id: number) {
    syncingFileId.value = id
    try {
      await $fetch(`/api/admin/knowledge/files/${id}/sync`, { method: 'POST' })
      toast.add({ title: '文件同步任务已提交', color: 'success' })
      await refreshAll()
    } catch (error: unknown) {
      toast.add({ title: '同步失败', description: getApiErrorMessage(error), color: 'error' })
    } finally {
      syncingFileId.value = null
    }
  }
  async function removeKnowledgeFile(id: number) {
    if (!confirm('删除后将同时移除原文件、知识分块和向量，继续吗？')) return
    try {
      await $fetch(`/api/admin/knowledge/files/${id}`, { method: 'DELETE' })
      if (selectedFile.value?.id === id) selectedFile.value = null
      await refreshAll()
      toast.add({ title: '知识文件已删除', color: 'success' })
    } catch (error: unknown) {
      toast.add({ title: '删除失败', description: getApiErrorMessage(error), color: 'error' })
    }
  }

  const selectedChunks = computed(() => selectedFile.value?.chunks || selectedDocument.value?.chunks || [])

  return {
    syncingAll,
    syncingPostId,
    selectedDocument,
    knowledgeFileInput,
    uploadingFile,
    visibilityFileId,
    syncingFileId,
    selectedFile,
    syncAll,
    syncPost,
    disablePost,
    showDocument,
    toggleFileVisibility,
    uploadKnowledgeFile,
    showKnowledgeFile,
    syncKnowledgeFile,
    removeKnowledgeFile,
    selectedChunks
  }
}
