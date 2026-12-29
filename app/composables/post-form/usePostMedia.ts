import type { GalleryImage } from '~/components/admin/post-form.types'
import { getApiErrorMessage } from '~/utils/api-error'
import type { PostDraft } from './draft'

export function usePostMedia(form: PostDraft, refreshGallery: () => Promise<void>) {
  const toast = useToast()
  const uploadingCover = ref(false)
  const coverUploaded = ref(false)
  const coverUploadError = ref(false)
  const galleryPickerOpen = ref(false)
  const galleryPickerMode = ref<'cover' | 'content'>('cover')
  const galleryCollectionFilter = ref<GalleryImage['collection']>('images')
  const gallerySearchQuery = ref('')

  const galleryPickerTitle = computed(() => galleryPickerMode.value === 'cover' ? '选择封面图' : '插入正文图片')
  const galleryPickerDescription = computed(() => galleryPickerMode.value === 'cover' ? '从已上传图片中选择一张作为文章封面。' : '从已上传图片中选择一张插入到正文末尾。')

  async function uploadImages(files: File[], callback: (urls: string[]) => void) {
    const urls: string[] = []
    try {
      for (const file of files) {
        const data = new FormData()
        data.append('file', file)
        const result = await $fetch<{ data: { url: string } }>('/api/admin/upload', {
          method: 'POST',
          body: data
        })
        urls.push(result.data.url)
      }
      callback(urls)
      await refreshGallery()
    } catch (error: unknown) {
      toast.add({
        title: '图片上传失败',
        description: getUploadErrorMessage(error),
        color: 'error'
      })
    }
  }

  async function uploadCover(event: Event) {
    const input = event.target as HTMLInputElement
    const file = input.files?.[0]
    if (!file) return

    uploadingCover.value = true
    coverUploadError.value = false
    try {
      const body = new FormData()
      body.append('file', file)
      const result = await $fetch<{ data: { url: string } }>('/api/admin/upload?purpose=cover', { method: 'POST', body })
      form.cover = result.data.url
      await refreshGallery()
      coverUploaded.value = true
      setTimeout(() => { coverUploaded.value = false }, 2000)
    } catch {
      coverUploadError.value = true
      setTimeout(() => { coverUploadError.value = false }, 3000)
    } finally {
      uploadingCover.value = false
      input.value = ''
    }
  }

  function openGalleryPicker(mode: 'cover' | 'content') {
    galleryPickerMode.value = mode
    galleryCollectionFilter.value = 'images'
    gallerySearchQuery.value = ''
    galleryPickerOpen.value = true
    refreshGallery()
  }

  function selectGalleryImage(image: GalleryImage) {
    if (galleryPickerMode.value === 'cover') {
      form.cover = image.url
    } else {
      const imageMarkdown = `\n\n![${image.name}](${image.url})\n`
      form.content = `${form.content.trimEnd()}${imageMarkdown}`
    }

    galleryPickerOpen.value = false
  }

  function getUploadErrorMessage(error: unknown) {
    return getApiErrorMessage(error, {
      fallback: '图片处理失败，请稍后重试。'
    })
  }

  return {
    uploadingCover,
    coverUploaded,
    coverUploadError,
    galleryPickerOpen,
    galleryCollectionFilter,
    gallerySearchQuery,
    galleryPickerTitle,
    galleryPickerDescription,
    uploadImages,
    uploadCover,
    openGalleryPicker,
    selectGalleryImage
  }
}
