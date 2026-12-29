import type { ArticleChatCitation } from '~/utils/article-chat-markdown'

export function useArticleCitation(articleContentEl: Ref<HTMLElement | null>, closeSummaryDialog: () => void) {
  function goToArticleCitation(citation: ArticleChatCitation) {
    const path = citation.headingPath?.split(' / ').map(normalizeHeadingText).join('/')
    const headings = [...(articleContentEl.value?.querySelectorAll<HTMLElement>('h2, h3') || [])]
    let parent = ''
    const matches = headings.filter(heading => {
      const name = normalizeHeadingText(heading.textContent)
      if (heading.tagName === 'H2') parent = name
      const headingPath = heading.tagName === 'H3' && parent ? `${parent}/${name}` : name
      return path && headingPath === path
    })
    const target = matches.length === 1 ? matches[0] : articleContentEl.value

    closeSummaryDialog()
    window.requestAnimationFrame(() => {
      if (!target) return
      if (!target.hasAttribute('tabindex')) target.tabIndex = -1
      target.focus({ preventScroll: true })
      const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      target.scrollIntoView({ behavior: reducedMotion ? 'instant' : 'smooth', block: 'start' })
    })
  }

  function normalizeHeadingText(value?: string | null) {
    return (value || '').replace(/[\s＃#*_`]/g, '')
  }

  return { goToArticleCitation }
}
