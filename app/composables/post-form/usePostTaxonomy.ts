import type { TaxonomyItem } from '~/components/admin/post-form.types'
import { getApiErrorMessage } from '~/utils/api-error'
import type { PostDraft } from './draft'

export function usePostTaxonomy(form: PostDraft, refreshCategories: () => Promise<void>, refreshTags: () => Promise<void>) {
  const toast = useToast()
  const categoryCreatorOpen = ref(false)
  const tagCreatorOpen = ref(false)
  const creatingCategory = ref(false)
  const creatingTag = ref(false)

  const newCategory = reactive({
    name: '',
    slug: '',
    icon: 'i-lucide-folder'
  })
  const newTag = reactive({
    name: '',
    slug: ''
  })

  function openCategoryCreator() {
    newCategory.name = ''
    newCategory.slug = ''
    newCategory.icon = 'i-lucide-folder'
    categoryCreatorOpen.value = true
  }

  function openTagCreator() {
    newTag.name = ''
    newTag.slug = ''
    tagCreatorOpen.value = true
  }

  async function createCategory() {
    if (!newCategory.name.trim()) return

    creatingCategory.value = true
    try {
      const created = await $fetch<{ data: TaxonomyItem }>('/api/admin/categories', {
        method: 'POST',
        body: {
          name: newCategory.name.trim(),
          slug: newCategory.slug.trim(),
          icon: newCategory.icon
        }
      })
      await refreshCategories()
      form.categoryId = created.data.id
      categoryCreatorOpen.value = false
      toast.add({ title: '分类已创建', description: '新分类已选中为当前文章分类。', color: 'success' })
    } catch (error: unknown) {
      toast.add({
        title: '分类创建失败',
        description: getTaxonomyErrorMessage(error, '分类'),
        color: 'error'
      })
    } finally {
      creatingCategory.value = false
    }
  }

  async function createTag() {
    if (!newTag.name.trim()) return

    creatingTag.value = true
    try {
      const created = await $fetch<{ data: TaxonomyItem }>('/api/admin/tags', {
        method: 'POST',
        body: {
          name: newTag.name.trim(),
          slug: newTag.slug.trim()
        }
      })
      await refreshTags()
      if (!form.tagIds.includes(created.data.id)) {
        form.tagIds.push(created.data.id)
      }
      tagCreatorOpen.value = false
      toast.add({ title: '标签已创建', description: '新标签已添加到当前文章。', color: 'success' })
    } catch (error: unknown) {
      toast.add({
        title: '标签创建失败',
        description: getTaxonomyErrorMessage(error, '标签'),
        color: 'error'
      })
    } finally {
      creatingTag.value = false
    }
  }

  function getTaxonomyErrorMessage(error: unknown, label: string) {
    return getApiErrorMessage(error, {
      fallback: `${label}创建失败，请稍后重试。`,
      unauthorized: '登录状态已失效，请重新登录后再试。',
      unique: `${label}名称或别名已存在，请换一个后重试。`
    })
  }

  return {
    categoryCreatorOpen,
    tagCreatorOpen,
    creatingCategory,
    creatingTag,
    newCategory,
    newTag,
    openCategoryCreator,
    openTagCreator,
    createCategory,
    createTag
  }
}
