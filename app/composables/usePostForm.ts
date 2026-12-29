import { createPostDraft, validatePostContent } from '~/composables/post-form/draft'
import type { PostStatus } from '~~/types/dto/post'
import type { GalleryImage, PostRelationItem, TaxonomyItem } from '~/components/admin/post-form.types'
import { usePostAssistant } from '~/composables/post-form/usePostAssistant'
import { usePostMedia } from '~/composables/post-form/usePostMedia'
import { usePostTaxonomy } from '~/composables/post-form/usePostTaxonomy'
import { usePostKnowledge } from '~/composables/post-form/usePostKnowledge'
import { getSaveErrorMessage } from '~/composables/post-form/save-error'

type PostFormMode = 'create' | 'edit'
type PostSaveStatus = Extract<PostStatus, 'DRAFT' | 'PUBLISHED'>

type UsePostFormOptions = {
  mode: PostFormMode
  postId?: number
}

export async function usePostForm(options: UsePostFormOptions) {
  const toast = useToast()
  const pending = ref(false)
  const loadError = ref(false)
  let expectedUpdatedAt: string | undefined
  const form = reactive(createPostDraft())
  const relationItems = ref<PostRelationItem[]>([])
  const { isDirty, markSaved } = useAdminUnsavedChanges(
    () => ({ form, relations: relationItems.value }),
    '有尚未保存的修改，确定离开编辑器吗？'
  )
  const assistant = usePostAssistant(form, relationItems, options)
  const knowledge = usePostKnowledge(options)
  const { data: categoryData, refresh: refreshCategories } = await useFetch<{ data: TaxonomyItem[] }>('/api/admin/categories')
  const { data: tagData, refresh: refreshTags } = await useFetch<{ data: TaxonomyItem[] }>('/api/admin/tags')
  const { data: galleryData, pending: galleryPending, refresh: refreshGallery } = await useFetch<{ data: GalleryImage[] }>('/api/admin/gallery')
  const media = usePostMedia(form, refreshGallery)
  const taxonomy = usePostTaxonomy(form, refreshCategories, refreshTags)
  const categories = computed(() => categoryData.value?.data || [])
  const tags = computed(() => tagData.value?.data || [])
  const galleryImages = computed(() => galleryData.value?.data || [])

  if (options.mode === 'edit' && options.postId) {
    const { data, error } = await useFetch(`/api/admin/posts/${options.postId}`)
    loadError.value = Boolean(error.value || !data.value?.data)
    if (data.value?.data) {
      expectedUpdatedAt = new Date(data.value.data.updatedAt).toISOString()
      Object.assign(form, {
        title: data.value.data.title,
        slug: data.value.data.slug,
        summary: data.value.data.summary || '',
        content: data.value.data.content,
        cover: data.value.data.cover || '',
        isPinned: Boolean(data.value.data.isPinned),
        categoryId: data.value.data.categoryId,
        tagIds: data.value.data.tagIds || [],
        status: data.value.data.status,
        seoTitle: data.value.data.seoTitle || '',
        seoDescription: data.value.data.seoDescription || ''
      })
      relationItems.value = normalizeLoadedRelations(data.value.data.relations || [])
      knowledge.knowledgeDocument.value = data.value.data.knowledgeDocument || null
    }
  }

  markSaved()
  const savedAt = ref('')
  const listPath = useState('admin-post-list-path', () => '/admin/posts')

  async function save(status: PostSaveStatus) {
    if (pending.value || loadError.value) return
    const localError = validateForm()

    if (localError) {
      toast.add({
        title: '无法保存',
        description: localError,
        color: 'error'
      })
      return
    }

    pending.value = true
    try {
      const body = {
        ...form,
        status,
        tagIds: [...form.tagIds]
      }
      const relations = relationItems.value.map(item => ({ ...item }))
      const snapshot = JSON.stringify({ form: body, relations })

      if (options.mode === 'create') {
        await $fetch('/api/admin/posts', { method: 'POST', body })
      } else {
        const saved = await $fetch(`/api/admin/posts/${options.postId}`, {
          method: 'PUT', body: { ...body, expectedUpdatedAt }
        })
        expectedUpdatedAt = new Date(saved.data.updatedAt).toISOString()
        await saveRelations(relations)
      }

      form.status = status
      markSaved(snapshot)
      savedAt.value = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })

      toast.add({
        title: successTitle(status),
        description: options.mode === 'create' ? '文章已创建，正在返回文章列表。' : '文章修改已保存。',
        color: 'success'
      })

      if (options.mode === 'create') {
        await navigateTo(listPath.value)
      }
    } catch (error: unknown) {
      toast.add({
        title: '保存失败',
        description: getSaveErrorMessage(error),
        color: 'error'
      })
    } finally {
      pending.value = false
    }
  }

  async function saveRelations(items: PostRelationItem[]) {
    if (!options.postId) return

    await $fetch(`/api/admin/posts/${options.postId}/relations`, {
      method: 'PUT',
      body: {
        items: items.map((item, index) => ({
          relatedPostId: item.relatedPostId,
          type: item.type,
          reason: item.reason,
          source: item.source,
          sort: index
        }))
      }
    })
  }

  function normalizeLoadedRelations(relations: Array<{
    relatedPostId: number
    type: PostRelationItem['type']
    source: PostRelationItem['source']
    reason: string | null
    post: { title: string, slug: string }
  }>): PostRelationItem[] {
    return relations.map((relation) => ({
      relatedPostId: relation.relatedPostId,
      title: relation.post?.title || '未命名文章',
      slug: relation.post?.slug || '',
      type: relation.type,
      reason: relation.reason || '',
      source: relation.source || 'AI'
    }))
  }

  function successTitle(status: PostSaveStatus) {
    if (status === 'DRAFT') {
      return options.mode === 'create' ? '草稿已创建' : '草稿已保存'
    }

    return options.mode === 'create' ? '文章已发布' : '文章已更新'
  }

  function validateForm() {
    const error = validatePostContent(form)
    if (error) return error

    if (options.mode === 'edit' && !form.slug.trim()) {
      return '文章别名不能为空。'
    }

    return ''
  }

  return {
    ...assistant,
    ...knowledge,
    ...media,
    ...taxonomy,
    pending,
    loadError,
    isDirty,
    savedAt,
    listPath,
    form,
    relationItems,
    categories,
    tags,
    galleryImages,
    save,
    refreshGallery,
    galleryPending
  }
}
