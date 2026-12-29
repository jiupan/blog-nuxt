import type { PostRelationItem, SeoCheckResult, WritingAssistantResult } from '~/components/admin/post-form.types'
import { getApiErrorMessage } from '~/utils/api-error'
import { validatePostContent, type PostDraft } from './draft'

export function usePostAssistant(form: PostDraft, relationItems: Ref<PostRelationItem[]>, options: { postId?: number }) {
  const toast = useToast()
  const writingAssistantResult = ref<WritingAssistantResult | null>(null)
  const seoCheckResult = ref<SeoCheckResult | null>(null)

  function articleInput() {
    return {
      title: form.title,
      summary: form.summary,
      content: form.content,
      categoryId: form.categoryId,
      tagIds: form.tagIds
    }
  }

  function createAction({ execute, invalid, failure, success, description }: {
    execute: () => Promise<void>
    invalid: string
    failure: string
    success: string
    description: string
  }) {
    const pending = ref(false)
    const generated = ref(false)

    async function run() {
      const localError = validatePostContent(form)

      if (localError) {
        toast.add({
          title: invalid,
          description: localError,
          color: 'error'
        })
        return
      }

      pending.value = true
      generated.value = false
      try {
        await execute()
        generated.value = true
        toast.add({
          title: success,
          description,
          color: 'success'
        })
        setTimeout(() => { generated.value = false }, 2200)
      } catch (error: unknown) {
        toast.add({
          title: failure,
          description: getAiErrorMessage(error),
          color: 'error'
        })
      } finally {
        pending.value = false
      }
    }

    return { run, pending, generated }
  }

  const { run: generateSummary, pending: generatingSummary, generated: summaryGenerated } = createAction({
    invalid: '无法生成摘要',
    failure: '生成失败',
    success: '摘要已生成',
    description: 'AI 摘要已填入表单，保存后才会写入文章。',
    async execute() {
      const response = await $fetch<{ data: { summary: string } }>('/api/admin/ai/summary', {
        method: 'POST',
        body: articleInput()
      })

      form.summary = response.data.summary
    }
  })

  const { run: generateSeoMeta, pending: generatingSeoMeta, generated: seoMetaGenerated } = createAction({
    invalid: '无法生成 SEO',
    failure: '生成失败',
    success: 'SEO 已生成',
    description: 'AI SEO 标题和描述已填入表单，保存后才会写入文章。',
    async execute() {
      const response = await $fetch<{ data: { seoTitle: string, seoDescription: string } }>('/api/admin/ai/seo-meta', {
        method: 'POST',
        body: articleInput()
      })

      form.seoTitle = response.data.seoTitle
      form.seoDescription = response.data.seoDescription
    }
  })

  const { run: generateRelations, pending: generatingRelations, generated: relationsGenerated } = createAction({
    invalid: '无法生成推荐',
    failure: '生成失败',
    success: '推荐已生成',
    description: '请确认、调整后保存文章，前台才会展示。',
    async execute() {
      const response = await $fetch<{ data: { items: Array<PostRelationItem & { postId: number }> } }>('/api/admin/ai/related-posts', {
        method: 'POST',
        body: {
          postId: options.postId,
          ...articleInput()
        }
      })

      relationItems.value = response.data.items.map((item) => ({
        relatedPostId: item.relatedPostId || item.postId,
        title: item.title,
        slug: item.slug,
        type: item.type,
        reason: item.reason,
        source: item.source || 'AI'
      }))
    }
  })

  const { run: generateWritingAssistantResult, pending: generatingWritingAssistant, generated: writingAssistantGenerated } = createAction({
    invalid: '无法分析文章',
    failure: '分析失败',
    success: '分析完成',
    description: '可按需应用摘要、SEO、分类、标签和标题建议。',
    async execute() {
      const response = await $fetch<{ data: WritingAssistantResult }>('/api/admin/ai/writing-assistant', {
        method: 'POST',
        body: articleInput()
      })

      writingAssistantResult.value = response.data
    }
  })

  const { run: runSeoCheck, pending: checkingSeo, generated: seoCheckGenerated } = createAction({
    invalid: '无法检查 SEO',
    failure: '检查失败',
    success: 'SEO 检查完成',
    description: '可按建议修复，或直接应用 AI 生成的 SEO 标题和描述。',
    async execute() {
      const response = await $fetch<{ data: SeoCheckResult }>('/api/admin/ai/seo-check', {
        method: 'POST',
        body: {
          ...articleInput(),
          seoTitle: form.seoTitle,
          seoDescription: form.seoDescription
        }
      })

      seoCheckResult.value = response.data
    }
  })

  function applySeoCheckMeta() {
    if (!seoCheckResult.value) return
    form.seoTitle = seoCheckResult.value.advice.seoTitle
    form.seoDescription = seoCheckResult.value.advice.seoDescription
    toast.add({ title: 'SEO 已应用', description: '保存文章后才会写入数据库。', color: 'success' })
  }

  function applyWritingSummary() {
    if (!writingAssistantResult.value) return
    form.summary = writingAssistantResult.value.summary
    toast.add({ title: '摘要已应用', description: '保存文章后才会写入数据库。', color: 'success' })
  }

  function applyWritingSeo() {
    if (!writingAssistantResult.value) return
    form.seoTitle = writingAssistantResult.value.seoTitle
    form.seoDescription = writingAssistantResult.value.seoDescription
    toast.add({ title: 'SEO 已应用', description: '保存文章后才会写入数据库。', color: 'success' })
  }

  function applyWritingCategory() {
    const categoryId = writingAssistantResult.value?.suggestedCategoryIds[0]
    if (!categoryId) return
    form.categoryId = categoryId
    toast.add({ title: '分类已应用', description: '保存文章后才会写入数据库。', color: 'success' })
  }

  function applyWritingTags() {
    if (!writingAssistantResult.value) return
    form.tagIds = [...new Set([...form.tagIds, ...writingAssistantResult.value.suggestedTagIds])]
    toast.add({ title: '标签已应用', description: '保存文章后才会写入数据库。', color: 'success' })
  }

  function applyWritingTitle(title: string) {
    form.title = title
    toast.add({ title: '标题已应用', description: '保存文章后才会写入数据库。', color: 'success' })
  }

  function getAiErrorMessage(error: unknown) {
    return getApiErrorMessage(error, {
      fallback: 'AI 摘要生成失败，请稍后重试。',
      unauthorized: '登录状态已失效，请重新登录后再试。'
    })
  }

  return {
    generatingSummary,
    summaryGenerated,
    generatingSeoMeta,
    seoMetaGenerated,
    generatingRelations,
    relationsGenerated,
    generatingWritingAssistant,
    writingAssistantGenerated,
    checkingSeo,
    seoCheckGenerated,
    writingAssistantResult,
    seoCheckResult,
    generateSummary,
    generateSeoMeta,
    generateRelations,
    generateWritingAssistantResult,
    runSeoCheck,
    applySeoCheckMeta,
    applyWritingSummary,
    applyWritingSeo,
    applyWritingCategory,
    applyWritingTags,
    applyWritingTitle
  }
}
