import { setupCollapsibleCodeBlocks } from '~/utils/article-code-blocks'

export function useArticleReading(post: Readonly<Ref<{ rendered: { html: string, toc?: Array<{ id: string }> } }>>) {
  const postSidebarStickyTop = ref('84px')
  const activeTocId = ref('')
  const readingProgress = ref(0)
  const tocListEl = ref<HTMLElement | null>(null)
  let tocScrollTarget: { id: string, until: number } | undefined
  const articleContentEl = ref<HTMLElement | null>(null)

  let sidebarResizeObserver: ResizeObserver | undefined
  let tocUpdateFrame: number | undefined
  let tocHeadings: Array<{ id: string, element: HTMLElement }> = []

  onBeforeUnmount(() => {
    window.removeEventListener('scroll', scheduleTocUpdate)
    window.removeEventListener('resize', handleViewportResize)
    sidebarResizeObserver?.disconnect()
    if (tocUpdateFrame !== undefined) cancelAnimationFrame(tocUpdateFrame)
  })

  onMounted(() => {
    updatePostSidebarStickyTop()
    setupTocTracking()
    nextTick(() => requestAnimationFrame(() => setupCollapsibleCodeBlocks(articleContentEl.value)))
    window.addEventListener('scroll', scheduleTocUpdate, { passive: true })
    window.addEventListener('resize', handleViewportResize)
    const sidebar = document.querySelector<HTMLElement>('.post-sidebar')

    if (sidebar && 'ResizeObserver' in window) {
      sidebarResizeObserver = new ResizeObserver(() => {
        updatePostSidebarStickyTop()
        scheduleTocUpdate()
      })
      sidebarResizeObserver.observe(sidebar)
      if (articleContentEl.value) sidebarResizeObserver.observe(articleContentEl.value)
    }
  })

  watch(() => post.value.rendered.html, () => {
    nextTick(() => requestAnimationFrame(() => {
      setupCollapsibleCodeBlocks(articleContentEl.value)
      setupTocTracking()
    }))
  })

  function handleViewportResize() {
    updatePostSidebarStickyTop()
    scheduleTocUpdate()
  }

  function updatePostSidebarStickyTop() {
    const baseTop = 84

    if (window.matchMedia('(max-width: 900px)').matches) {
      postSidebarStickyTop.value = `${baseTop}px`
      return
    }

    const sidebar = document.querySelector<HTMLElement>('.post-sidebar')
    const toc = sidebar?.querySelector<HTMLElement>('.toc-card')

    if (!sidebar || !toc) {
      postSidebarStickyTop.value = `${baseTop}px`
      return
    }

    const sidebarTop = sidebar.getBoundingClientRect().top
    const tocTop = toc.getBoundingClientRect().top
    postSidebarStickyTop.value = `${baseTop - (tocTop - sidebarTop)}px`
  }

  function setupTocTracking() {
    const tocItems = post.value.rendered.toc || []
    tocHeadings = tocItems.flatMap((item) => {
      const element = document.getElementById(item.id)
      return element ? [{ id: item.id, element }] : []
    })
    activeTocId.value = tocHeadings[0]?.id || ''
    scheduleTocUpdate()
  }

  function scheduleTocUpdate() {
    if (tocUpdateFrame !== undefined) return
    tocUpdateFrame = requestAnimationFrame(() => {
      tocUpdateFrame = undefined
      updateActiveToc()
    })
  }

  function updateActiveToc() {
    const activationTop = window.matchMedia('(max-width: 760px)').matches ? 89 : 121
    const article = articleContentEl.value?.getBoundingClientRect()
    if (article) {
      readingProgress.value = Math.round(Math.min(1, Math.max(0, (activationTop - article.top) / Math.max(1, article.height - window.innerHeight + activationTop))) * 100)
    }
    if (!tocHeadings.length) return

    // Keep the selected chapter stable while a smooth jump passes other headings.
    if (tocScrollTarget && performance.now() < tocScrollTarget.until) {
      const target = document.getElementById(tocScrollTarget.id)
      if (target && Math.abs(target.getBoundingClientRect().top - activationTop) > 3) return
    }
    tocScrollTarget = undefined
    let activeId = tocHeadings[0]!.id

    for (const heading of tocHeadings) {
      if (heading.element.getBoundingClientRect().top > activationTop) break
      activeId = heading.id
    }

    if (article && article.bottom <= window.innerHeight) {
      activeId = tocHeadings.at(-1)!.id
    }

    if (activeTocId.value !== activeId) {
      activeTocId.value = activeId
      void nextTick(revealActiveToc)
    }
  }

  function revealActiveToc() {
    const list = tocListEl.value
    // Let readers browse the outline without pulling it away from their pointer or keyboard.
    if (!list || list.matches(':hover, :focus-within')) return
    const active = list.querySelector<HTMLElement>('[aria-current="location"]')
    if (!active) return
    const bounds = list.getBoundingClientRect()
    const item = active.getBoundingClientRect()
    if (item.top < bounds.top || item.bottom > bounds.bottom) {
      list.scrollTo({ top: list.scrollTop + item.top - bounds.top - list.clientHeight / 2 + item.height / 2, behavior: 'instant' })
    }
  }

  function handleTocClick(event: MouseEvent, id: string) {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return
    event.preventDefault()
    scrollToTocHeading(id)
  }

  function scrollToTocHeading(id: string) {
    const heading = document.getElementById(id)
    if (!heading) return

    const scrollOffset = window.matchMedia('(max-width: 760px)').matches ? 88 : 120
    const targetTop = window.scrollY + heading.getBoundingClientRect().top - scrollOffset
    activeTocId.value = id
    tocScrollTarget = { id, until: performance.now() + 1800 }
    window.history.pushState(null, '', `#${encodeURIComponent(id)}`)
    window.scrollTo({ top: targetTop, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })
  }

  return {
    postSidebarStickyTop,
    activeTocId,
    readingProgress,
    tocListEl,
    articleContentEl,
    handleTocClick
  }
}
