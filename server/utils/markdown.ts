import MarkdownIt from 'markdown-it'
import type Renderer from 'markdown-it/lib/renderer.mjs'
import type Token from 'markdown-it/lib/token.mjs'
import sanitizeHtml from 'sanitize-html'
import Slugger from 'github-slugger'
import { codeToHtml } from 'shiki'

export type RenderedMarkdown = {
  html: string
  excerpt: string
  toc: Array<{
    id: string
    text: string
    level: number
  }>
  wordCount: number
  readingTime: number
}

export async function renderMarkdown(content: string): Promise<RenderedMarkdown> {
  const slugger = new Slugger()
  const toc: RenderedMarkdown['toc'] = []
  const md = createMarkdownRenderer(slugger, toc)
  const env = {}
  const tokens = md.parse(content, env)

  let html = md.renderer.render(tokens, md.options, env)
  html = await highlightCodeBlocks(html)
  html = sanitizeHtml(html, {
    allowedTags: sanitizeHtml.defaults.allowedTags.concat([
      'caption',
      'code',
      'del',
      'figcaption',
      'figure',
      'h2',
      'h3',
      'h4',
      'h5',
      'h6',
      'hr',
      'img',
      'pre',
      'span',
      'table',
      'tbody',
      'td',
      'tfoot',
      'th',
      'thead',
      'tr'
    ]),
    allowedAttributes: {
      a: ['href', 'name', 'target', 'rel'],
      code: ['class', 'style'],
      div: ['class', 'tabindex', 'role', 'aria-label'],
      h2: ['id'],
      h3: ['id'],
      h4: ['id'],
      h5: ['id'],
      h6: ['id'],
      img: ['src', 'alt', 'title', 'loading', 'decoding'],
      pre: ['class', 'data-lang', 'style', 'tabindex'],
      span: ['class', 'style'],
      td: ['align', 'colspan', 'rowspan'],
      th: ['align', 'colspan', 'rowspan']
    },
    allowedSchemes: ['http', 'https', 'mailto', 'tel'],
    transformTags: {
      h1: 'h2',
      a: sanitizeHtml.simpleTransform('a', { rel: 'nofollow noopener noreferrer', target: '_blank' }),
      img: sanitizeHtml.simpleTransform('img', { loading: 'lazy', decoding: 'async' })
    }
  })

  const words = content.replace(/```[\s\S]*?```/g, '').trim()
  const wordCount = words ? words.length : 0

  return {
    html,
    excerpt: createMarkdownExcerpt(tokens),
    toc,
    wordCount,
    readingTime: Math.max(1, Math.ceil(wordCount / 500))
  }
}

function createMarkdownExcerpt(tokens: Token[]) {
  const limit = 160
  let excerpt = ''
  for (const [index, token] of tokens.entries()) {
    if (token.type !== 'paragraph_open') continue
    const paragraph = (tokens[index + 1]?.children || []).map((child) => {
      if (child.type === 'text' || child.type === 'code_inline') return child.content
      return child.type === 'softbreak' || child.type === 'hardbreak' ? ' ' : ''
    }).join('').replace(/\s+/g, ' ').trim()
    if (!paragraph) continue

    excerpt = excerpt ? `${excerpt} ${paragraph}` : paragraph
    if (Array.from(excerpt).length > limit) break
  }
  const characters = Array.from(excerpt)
  return characters.length > limit ? `${characters.slice(0, limit - 1).join('').trimEnd()}…` : excerpt
}

function createMarkdownRenderer(slugger: Slugger, toc: RenderedMarkdown['toc']) {
  const md: MarkdownIt = new MarkdownIt({
    html: false,
    linkify: true,
    breaks: true,
    typographer: true,
    highlight(code: string, lang: string): string {
      const normalizedLang = normalizeCodeLanguage(lang)
      return `<pre data-lang="${normalizedLang}"><code>${md.utils.escapeHtml(code)}</code></pre>`
    }
  })

  md.renderer.rules.table_open = () =>
    '<div class="md-table-scroll" tabindex="0" role="region" aria-label="表格，可横向滚动"><table>\n'
  md.renderer.rules.table_close = () => '</table></div>\n'

  const defaultHeadingOpen = md.renderer.rules.heading_open
  md.renderer.rules.heading_open = (
    tokens: Token[],
    idx: number,
    options: typeof md.options,
    env: unknown,
    self: Renderer
  ) => {
    const token = tokens[idx]
    const nextToken = tokens[idx + 1]
    if (!token) {
      return ''
    }
    const level = Math.max(2, Number(token.tag.replace('h', '')))
    const text = nextToken?.content || ''
    const id = slugger.slug(text)

    token.attrSet('id', id)
    if (level === 2 || level === 3) {
      toc.push({ id, text, level })
    }

    return defaultHeadingOpen
      ? defaultHeadingOpen(tokens, idx, options, env, self)
      : self.renderToken(tokens, idx, options)
  }

  return md
}

async function highlightCodeBlocks(html: string) {
  const codeBlockPattern = /<pre data-lang="([^"]*)"><code>([\s\S]*?)<\/code><\/pre>/g
  const blocks = [...html.matchAll(codeBlockPattern)]

  let highlighted = html
  for (const block of blocks) {
    const lang = normalizeCodeLanguage(block[1])
    const decoded = decodeEntities(block[2] || '')
    const rendered = await codeToHtml(decoded, {
      lang,
      theme: 'github-dark'
    }).catch(() => codeToHtml(decoded, { lang: 'text', theme: 'github-dark' }))

    const codeBlock = `
      <div class="md-editor-code">
        <div class="md-editor-code-head">
          <div class="md-editor-code-flag"><span></span><span></span><span></span></div>
          <div class="md-editor-code-action">
            <span class="md-editor-code-lang">${lang}</span>
          </div>
        </div>
        ${rendered}
      </div>
    `

    highlighted = highlighted.replace(block[0], codeBlock)
  }

  return highlighted
}

function normalizeCodeLanguage(value?: string) {
  const lang = (value || 'text').trim().split(/\s+/)[0] || 'text'
  return /^[\w#+.-]+$/.test(lang) ? lang : 'text'
}

function decodeEntities(value: string) {
  return value
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
}
