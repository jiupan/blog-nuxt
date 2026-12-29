import type { ApiResult } from '~~/types/api'
import type { AdminBookmark, BookmarkFields, BookmarkSection } from '~~/types/dto/bookmark'
import { getApiErrorMessage } from '~/utils/api-error'

export function useBookmarkEditor(
  endpoint: string,
  locked: Readonly<Ref<boolean>>,
  failure: Ref<string>,
  sections: Readonly<Ref<BookmarkSection[]>>
) {
  const editor = ref<{ id?: number; status: AdminBookmark['status']; fields: BookmarkFields } | null>(null)
  const editorForm = useTemplateRef<HTMLFormElement>('editorForm')
  const imageFields = [{ key: 'avatar', label: '图标' }, { key: 'cover', label: '精选封面' }] as const
  type ImageField = typeof imageFields[number]['key']
  type InputField = 'url' | 'title' | 'note' | 'sectionId'
  const uploading = ref<ImageField>()
  const failedImages = reactive<Partial<Record<ImageField, string>>>({})
  const fieldErrors = ref<Partial<Record<InputField, string>>>({})
  type EnrichmentField = 'avatar' | 'note'
  const enriching = ref<EnrichmentField>()
  const enrichmentPreview = reactive<Partial<Record<EnrichmentField, string>>>({})
  const enrichmentErrors = reactive<Partial<Record<EnrichmentField, string>>>({})
  let enrichmentRequest: AbortController | undefined
  watch([editor, () => editor.value?.fields.url], () => {
    enrichmentRequest?.abort()
    enrichmentRequest = undefined
    enriching.value = undefined
    delete enrichmentPreview.avatar
    delete enrichmentPreview.note
    delete enrichmentErrors.avatar
    delete enrichmentErrors.note
  })
  onBeforeUnmount(() => enrichmentRequest?.abort())

  function openImageInput(field: ImageField) {
    document.getElementById(`bookmark-image-${field}`)?.click()
  }

  function applyEnrichment(field: EnrichmentField, value: string) {
    if (!editor.value || locked.value) return
    editor.value.fields[field] = value
    enrichmentPreview[field] = undefined
    if (field === 'note') delete fieldErrors.value.note
    else delete failedImages.avatar
  }

  async function enrichBookmark(field: EnrichmentField) {
    const current = editor.value
    if (!current || locked.value || enriching.value) return
    const url = current.fields.url.trim()
    if (!url) return
    const original = current.fields[field]
    const request = new AbortController()
    enrichmentRequest = request
    enriching.value = field
    enrichmentErrors[field] = undefined
    enrichmentPreview[field] = undefined
    try {
      const { data } = await $fetch<ApiResult<{ value: string }>>(`${endpoint}/enrich`, {
        method: 'POST', body: { url, field }, signal: request.signal
      })
      if (request.signal.aborted || editor.value !== current || current.fields.url.trim() !== url) return
      if (!current.fields[field]?.trim() && current.fields[field] === original && !locked.value && !(field === 'avatar' && uploading.value)) {
        applyEnrichment(field, data.value)
      } else enrichmentPreview[field] = data.value
    } catch (error) {
      if (!request.signal.aborted) {
        enrichmentErrors[field] = getApiErrorMessage(error, {
          fallback: field === 'avatar' ? '获取图标失败，可以手动上传' : '生成简介失败，可以手动填写'
        })
      }
    } finally {
      if (enrichmentRequest === request) {
        enrichmentRequest = undefined
        enriching.value = undefined
      }
    }
  }

  async function uploadImage(event: Event, field: ImageField) {
    const input = event.target as HTMLInputElement
    const file = input.files?.[0]
    const current = editor.value
    if (!file || !current || uploading.value) return
    uploading.value = field
    failure.value = ''
    try {
      const body = new FormData()
      body.append('file', file)
      const result = await $fetch<{ data: { url: string } }>('/api/admin/upload', { method: 'POST', body })
      if (editor.value === current) {
        failedImages[field] = undefined
        current.fields[field] = result.data.url
      }
    } catch (error) {
      failure.value = getApiErrorMessage(error, { fallback: '图片上传失败，请重试' })
    } finally {
      uploading.value = undefined
      input.value = ''
    }
  }

  function validateEditor(fields: BookmarkFields, publish: boolean) {
    const errors: Partial<Record<InputField, string>> = {}
    const value = fields.url.trim()
    try {
      const url = new URL(value)
      if (!/^https?:\/\//i.test(value) || url.username || url.password) errors.url = '请输入有效的 HTTP 或 HTTPS 网址'
    } catch {
      errors.url = '请输入有效的 HTTP 或 HTTPS 网址'
    }
    if (!fields.title.trim()) errors.title = '请填写标题'
    if (!sections.value.some(section => section.id === fields.sectionId)) errors.sectionId = '请选择分类'
    if (publish && !fields.note.trim()) errors.note = '发布前请填写推荐语'
    fieldErrors.value = errors
    const first = Object.keys(errors)[0]
    if (first) editorForm.value?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus()
    return !first
  }

  return {
    editor,
    editorForm,
    imageFields,
    uploading,
    failedImages,
    fieldErrors,
    enriching,
    enrichmentPreview,
    enrichmentErrors,
    openImageInput,
    applyEnrichment,
    enrichBookmark,
    uploadImage,
    validateEditor
  }
}
