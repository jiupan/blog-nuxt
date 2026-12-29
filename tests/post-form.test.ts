import { computed, reactive, ref } from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { usePostForm } from '../app/composables/usePostForm'
import { useLabPostTools } from '../app/composables/lab/useLabPostTools'

const originalVersion = '2026-01-01T00:00:00.000Z'
const nextVersion = '2026-01-02T00:00:00.000Z'
const endpoint = '/api/admin/posts/7'
const request = vi.fn()
const markSaved = vi.fn()
const notify = vi.fn()

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('ref', ref)
  vi.stubGlobal('reactive', reactive)
  vi.stubGlobal('computed', computed)
  vi.stubGlobal('$fetch', request)
  vi.stubGlobal('useToast', () => ({ add: notify }))
  vi.stubGlobal('useAdminUnsavedChanges', () => ({ markSaved, isDirty: ref(false) }))
  vi.stubGlobal('useState', () => ref('/admin/posts'))
  vi.stubGlobal('useFetch', (url: string) => ({
    data: ref({ data: url === endpoint ? {
      title: '已有文章', slug: 'original', content: '正文', status: 'DRAFT', updatedAt: originalVersion,
      categoryId: 5, tagIds: [2], knowledgeDocument: { enabled: true },
      relations: [{ relatedPostId: 8, type: 'EXTENSION', source: 'MANUAL', reason: '补充', post: { title: '相关', slug: 'extra' } }]
    } : [] }),
    pending: ref(false),
    error: ref(null),
    refresh: vi.fn()
  }))
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.resetAllMocks()
})

it('saves the loaded relations and uses the new version on the next edit', async () => {
  const editor = await usePostForm({ mode: 'edit', postId: 7 })
  expect(editor.knowledgeDocument.value?.enabled).toBe(true)
  request.mockResolvedValue({ data: { updatedAt: nextVersion } })
  await editor.save('DRAFT')
  expect(request).toHaveBeenNthCalledWith(1, endpoint, {
    method: 'PUT', body: expect.objectContaining({ expectedUpdatedAt: originalVersion, tagIds: [2] })
  })
  expect(request).toHaveBeenNthCalledWith(2, endpoint + '/relations', {
    method: 'PUT', body: { items: [{ relatedPostId: 8, type: 'EXTENSION', source: 'MANUAL', reason: '补充', sort: 0 }] }
  })
  await editor.save('PUBLISHED')
  expect(request.mock.calls[2]?.[1].body).toMatchObject({ expectedUpdatedAt: nextVersion, status: 'PUBLISHED' })
})

it('leaves the local draft and its relations intact after a conflicting save', async () => {
  const editor = await usePostForm({ mode: 'edit', postId: 7 })
  markSaved.mockClear()
  editor.form.title = '未保存'
  request.mockRejectedValueOnce({ statusCode: 409 })
  await editor.save('PUBLISHED')
  expect(request).toHaveBeenCalledTimes(1)
  expect(markSaved).not.toHaveBeenCalled()
  expect(editor.form).toMatchObject({ title: '未保存', status: 'DRAFT' })
  expect(editor.pending.value).toBe(false)
  expect(editor.relationItems.value[0]?.relatedPostId).toBe(8)
})

it('applies only selected AI suggestions to the draft without saving the article', async () => {
  const editor = await usePostForm({ mode: 'edit', postId: 7 })
  request.mockResolvedValueOnce({ data: { summary: '建议', suggestedTagIds: [2, 3] } })
  await editor.generateWritingAssistantResult()
  expect(editor.form.summary).toBe('')
  editor.applyWritingTags()
  editor.applyWritingSummary()
  expect(editor.form).toMatchObject({ summary: '建议', tagIds: [2, 3] })
  expect(request).toHaveBeenCalledTimes(1)
  expect(request).toHaveBeenCalledWith('/api/admin/ai/writing-assistant', {
    method: 'POST', body: { title: '已有文章', summary: '', content: '正文', categoryId: 5, tagIds: [2] }
  })
})

it('validates content before requesting suggestions and clears pending state on failure', async () => {
  const editor = await usePostForm({ mode: 'create' })
  await editor.generateSummary()
  expect(request).not.toHaveBeenCalled()
  Object.assign(editor.form, { title: '标题', content: '正文', summary: '保留' })
  request.mockRejectedValueOnce(new Error('offline'))
  await editor.generateSummary()
  expect(editor.generatingSummary.value).toBe(false)
  expect(editor.summaryGenerated.value).toBe(false)
  expect(editor.form.summary).toBe('保留')
})

it('guards repeated lab requests and uses the current post for the next action', async () => {
  const id = ref('7')
  const tools = useLabPostTools(id)
  request.mockResolvedValueOnce({ data: { result: { summary: '摘要' } } })
  await Promise.all([tools.generateSummary(), tools.generateSummary()])
  expect(request).toHaveBeenCalledTimes(1)
  expect(tools.summaryResult.value?.summary).toBe('摘要')
  id.value = '8'
  request.mockRejectedValueOnce({ statusCode: 401 })
  await tools.checkExternalLinks()
  expect(request).toHaveBeenLastCalledWith('/api/ai/link-checker', { method: 'POST', body: { postId: 8 } })
  expect(tools.linkCheckError.value).toContain('请先登录')
  expect(tools.linkCheckLoading.value).toBe(false)
})
