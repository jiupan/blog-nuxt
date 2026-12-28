import type { ResumeDocument } from '~/types/resume'

export function useResumeLayout(resume: ResumeDocument) {
  const workspaceBody = ref<HTMLElement | null>(null)
  const previewDocument = ref<HTMLElement | null>(null)
  const editorWidth = ref('43%')
  const resizing = ref(false)
  const defaultZoom = 100
  const minZoom = 20
  const maxZoom = 120
  const continuationTopExtra = 4
  const previewZoom = ref(defaultZoom)
  const zoomMode = ref<'fit' | 'manual'>('fit')
  const pageCount = ref(1)
  let viewportObserver: ResizeObserver | undefined

  let previewResizeObserver: ResizeObserver | undefined

  const splitStyle = computed(() => ({ '--editor-width': editorWidth.value }))
  const printPageCss = computed(() => `@media print {
    @page {
      size: A4;
      margin: ${resume.layout.verticalMargin + continuationTopExtra}mm 0 ${resume.layout.verticalMargin}mm;
    }
    @page :first {
      margin-top: ${resume.layout.verticalMargin}mm;
    }
  }`)

  function changeZoom(delta: number) {
    zoomMode.value = 'manual'
    previewZoom.value = Math.min(maxZoom, Math.max(minZoom, previewZoom.value + delta))
  }

  function fitPreview() {
    zoomMode.value = 'fit'
    const container = workspaceBody.value?.querySelector<HTMLElement>('.preview-scroll')
    if (!container?.clientWidth || !previewDocument.value?.offsetWidth) return
    const style = getComputedStyle(container)
    const available = container.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
    previewZoom.value = Math.max(minZoom, Math.min(100, Math.floor(available / previewDocument.value.offsetWidth * 100)))
  }

  function setEditorWidth(clientX: number) {
    const container = workspaceBody.value
    if (!container) return
    const rect = container.getBoundingClientRect()
    const minEditorWidth = 360
    const minPreviewWidth = 360
    const dividerWidth = 8
    const nextWidth = Math.min(
      rect.width - minPreviewWidth - dividerWidth,
      Math.max(minEditorWidth, clientX - rect.left)
    )
    editorWidth.value = `${nextWidth}px`
  }

  function handleResize(event: PointerEvent) {
    if (resizing.value) setEditorWidth(event.clientX)
  }

  function stopResize() {
    if (!resizing.value) return
    resizing.value = false
    document.body.style.cursor = ''
    document.body.style.userSelect = ''
    window.removeEventListener('pointermove', handleResize)
    window.removeEventListener('pointerup', stopResize)
    window.removeEventListener('pointercancel', stopResize)
  }

  function startResize(event: PointerEvent) {
    if (window.matchMedia('(max-width: 800px)').matches) return
    event.preventDefault()
    resizing.value = true
    document.body.style.cursor = 'col-resize'
    document.body.style.userSelect = 'none'
    window.addEventListener('pointermove', handleResize)
    window.addEventListener('pointerup', stopResize)
    window.addEventListener('pointercancel', stopResize)
  }

  function resizeWithKeyboard(event: KeyboardEvent) {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    event.preventDefault()
    const editor = workspaceBody.value?.querySelector<HTMLElement>('.resume-editor')
    if (!editor) return
    const delta = event.key === 'ArrowLeft' ? -24 : 24
    setEditorWidth(editor.getBoundingClientRect().right + delta)
  }

  function updatePageCount() {
    const paper = previewDocument.value?.querySelector<HTMLElement>('.resume-paper')
    if (!paper?.offsetWidth) return
    const pixelsPerMillimeter = paper.offsetWidth / 210
    const previewVerticalPadding = resume.layout.verticalMargin * 2 * pixelsPerMillimeter
    const contentHeight = Math.max(0, paper.scrollHeight - previewVerticalPadding)
    const firstPageHeight = Math.max(1, (297 - resume.layout.verticalMargin * 2) * pixelsPerMillimeter)
    const continuationPageHeight = Math.max(1, (297 - resume.layout.verticalMargin * 2 - continuationTopExtra) * pixelsPerMillimeter)
    pageCount.value = contentHeight <= firstPageHeight
      ? 1
      : 1 + Math.ceil((contentHeight - firstPageHeight - 1) / continuationPageHeight)
  }

  function pageBreakTop(page: number) {
    const firstPageHeight = 297 - resume.layout.verticalMargin * 2
    const continuationPageHeight = firstPageHeight - continuationTopExtra
    return `${resume.layout.verticalMargin + firstPageHeight + Math.max(0, page - 1) * continuationPageHeight}mm`
  }

  function observePreviewPages() {
    const paper = previewDocument.value?.querySelector<HTMLElement>('.resume-paper')
    if (!paper) return
    previewResizeObserver?.disconnect()
    previewResizeObserver = new ResizeObserver(updatePageCount)
    previewResizeObserver.observe(paper)
    updatePageCount()
  }

  onMounted(() => {
    nextTick(() => {
      observePreviewPages()
      viewportObserver = new ResizeObserver(() => { if (zoomMode.value === 'fit') fitPreview() })
      const container = workspaceBody.value?.querySelector('.preview-scroll')
      if (container) viewportObserver.observe(container)
      fitPreview()
    })
  })
  watch(() => resume.layout.verticalMargin, () => nextTick(updatePageCount))
  watch(() => resume.layout.template, () => nextTick(observePreviewPages))
  onBeforeUnmount(() => {
    viewportObserver?.disconnect()
    previewResizeObserver?.disconnect()
    stopResize()
  })
  return {
    workspaceBody, previewDocument, splitStyle, printPageCss, resizing, startResize, resizeWithKeyboard,
    minZoom, maxZoom, previewZoom, zoomMode, changeZoom, fitPreview, pageCount, pageBreakTop
  }
}
