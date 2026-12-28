export default defineNuxtPlugin(() => {
  const rate = Number(useRuntimeConfig().public.vitalsSampleRate)
  if (!(rate > 0 && rate <= 1) || Math.random() >= rate || !navigator.sendBeacon) return
  // Classify the initial document only. Never send URLs, query strings or DOM attribution.
  const path = location.pathname
  const page = path === '/' ? 'home'
    : /^\/[^/]+\.html$/.test(path) ? 'article'
    : /^\/(archive|tags|categories)(\/|$)/.test(path) ? 'list'
    : null
  if (!page) return
  void import('web-vitals').then(({ onLCP, onINP, onCLS }) => {
    function report({ name, value }: { name: string, value: number }) {
      navigator.sendBeacon('/api/vitals', new Blob([JSON.stringify({ page, name, value })], { type: 'application/json' }))
    }
    onLCP(report)
    onINP(report)
    onCLS(report)
  }).catch(() => undefined)
})
