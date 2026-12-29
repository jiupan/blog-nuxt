import type { KnowledgeDocumentState } from '~~/types/dto/knowledge'
import { getApiErrorMessage } from '~/utils/api-error'

export function usePostKnowledge(options: { postId?: number }) {
  const toast = useToast()
  const knowledgePending = ref(false)
  const knowledgeDocument = ref<KnowledgeDocumentState | null>(null)

  async function setKnowledgeEnabled(enabled: boolean) {
    if (!options.postId) return
    knowledgePending.value = true
    try {
      const response = await $fetch<{ data: KnowledgeDocumentState }>(`/api/admin/knowledge/documents/${options.postId}/enabled`, { method: 'PUT', body: { enabled } })
      knowledgeDocument.value = response.data
      toast.add({ title: enabled ? '已加入 AI 知识库' : '已从知识库停用', color: 'success' })
    } catch (error: unknown) {
      toast.add({ title: '知识库操作失败', description: getApiErrorMessage(error), color: 'error' })
    } finally {
      knowledgePending.value = false
    }
  }

  async function syncKnowledge() {
    if (!options.postId) return
    knowledgePending.value = true
    try {
      const response = await $fetch<{ data: { document: KnowledgeDocumentState } }>(`/api/admin/knowledge/documents/${options.postId}/sync`, { method: 'POST' })
      knowledgeDocument.value = response.data.document
      toast.add({ title: '知识同步任务已提交', color: 'success' })
    } catch (error: unknown) {
      toast.add({ title: '知识同步失败', description: getApiErrorMessage(error), color: 'error' })
    } finally {
      knowledgePending.value = false
    }
  }

  return { knowledgePending, knowledgeDocument, setKnowledgeEnabled, syncKnowledge }
}
