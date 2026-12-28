export function useArticleViews(post: { slug: string, viewCount: number }, canonical: boolean) {
  const views = ref(post.viewCount)
  async function report() {
    if (document.visibilityState !== 'visible') return
    document.removeEventListener('visibilitychange', report)
    try {
      const key = 'article-visit'
      const visit = sessionStorage.getItem(key) || crypto.randomUUID()
      sessionStorage.setItem(key, visit)
      const result = await $fetch(`/api/posts/${encodeURIComponent(post.slug)}/view`, {
        method: 'POST', body: { visit }, retry: 0, timeout: 5000
      })
      if (result.data.viewCount != null) views.value = result.data.viewCount
    } catch {
      // Storage restrictions and telemetry failures must never block reading.
    }
  }
  onMounted(() => {
    if (!canonical) return
    document.addEventListener('visibilitychange', report)
    void report()
  })
  onBeforeUnmount(() => document.removeEventListener('visibilitychange', report))
  return views
}
