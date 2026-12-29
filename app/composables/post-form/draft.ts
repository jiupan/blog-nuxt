export function createPostDraft() {
  return {
    title: '',
    slug: '',
    summary: '',
    content: '',
    cover: '',
    isPinned: false,
    categoryId: null as number | null,
    tagIds: [] as number[],
    status: 'DRAFT',
    seoTitle: '',
    seoDescription: ''
  }
}

export type PostDraft = ReturnType<typeof createPostDraft>

export function validatePostContent(form: PostDraft) {
  if (!form.title.trim()) {
    return '请先填写文章标题。'
  }

  if (!form.content.trim()) {
    return '请先填写文章内容。'
  }

  return ''
}
