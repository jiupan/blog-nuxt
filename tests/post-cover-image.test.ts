// @vitest-environment happy-dom
import { createApp, defineComponent, h, nextTick, ref } from 'vue'
import { renderToString } from '@vue/server-renderer'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import PostCoverImage from '../app/components/PostCoverImage.vue'
import MobileHeroImage from '../app/components/MobileHeroImage.vue'
import PostMemeImage from '../app/components/PostMemeImage.vue'
import ArchivePostCard from '../app/components/ArchivePostCard.vue'

let dispose: (() => void) | undefined
beforeEach(() => {
  vi.stubGlobal('IntersectionObserver', undefined)
  vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(false)
})
afterEach(() => { dispose?.(); document.body.innerHTML = ''; vi.restoreAllMocks(); vi.unstubAllGlobals() })

it('retries a broken mobile preview with only the original, isolated from other slides', async () => {
  const cover = ref('/uploads/covers/agent.webp')
  const host = document.createElement('div')
  const app = createApp({ render: () => h('div', [
    h(MobileHeroImage, { cover: cover.value }),
    h(MobileHeroImage, { cover: cover.value })
  ]) })
  app.mount(host)
  dispose = () => app.unmount()
  const first = () => host.querySelector('img')!
  const fail = async () => {
    first().dispatchEvent(new Event('error'))
    await nextTick()
  }
  const preview = first()
  expect(preview.getAttribute('srcset')).toContain('?preview=960')
  await fail()
  const original = first()
  preview.dispatchEvent(new Event('error'))
  await nextTick()
  expect(first()).toBe(original)
  expect(first().getAttribute('src')).toBe(cover.value)
  expect(first().hasAttribute('srcset')).toBe(false)
  expect(host.querySelectorAll('img')[1]?.getAttribute('srcset')).toContain('?preview=960')
  await fail()
  expect(first().getAttribute('src')).toBe('/images/home-hero-ai.png')
  const fallback = first()
  await fail()
  expect(first()).toBe(fallback)
  cover.value = '/uploads/covers/updated.webp'
  await nextTick()
  expect(first().getAttribute('srcset')).toContain(cover.value + '?preview=960')
})

it('keeps a decoded mobile cover visible on a late error while swiping', async () => {
  const host = document.createElement('div')
  const cover = '/uploads/covers/slide.webp'
  const app = createApp(MobileHeroImage, { cover })
  app.mount(host)
  dispose = () => app.unmount()
  const img = host.querySelector('img')!
  Object.defineProperty(img, 'naturalWidth', { value: 960 })
  img.dispatchEvent(new Event('error'))
  await nextTick()
  expect(host.querySelector('img')).toBe(img)
  expect(img.getAttribute('src')).toBe(cover)
})

it('recovers a mobile preview that failed before hydration', async () => {
  vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(true)
  vi.spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get').mockReturnValue(0)
  const host = document.createElement('div')
  const cover = '/uploads/covers/agent.webp'
  const app = createApp(MobileHeroImage, { cover })
  app.mount(host)
  dispose = () => app.unmount()
  await nextTick()
  expect(host.querySelector('img')?.getAttribute('src')).toBe(cover)
  expect(host.querySelector('img')?.hasAttribute('srcset')).toBe(false)
})

it('keeps an actual image in SSR HTML for browsers without JavaScript', async () => {
  const html = await renderToString(createApp(PostCoverImage, { src: '/cover.webp', alt: '封面' }))
  expect(html).toContain('src="/cover.webp"')
  expect(html).toContain('loading="lazy"')
  expect(html).not.toContain('is-pending')
})

it('shows only the image placeholder until load, including when a cover URL changes', async () => {
  const src = ref('/first.webp')
  const loaded = vi.fn()
  const host = document.createElement('div')
  const app = createApp({ render: () => h(PostCoverImage, { src: src.value, alt: '封面', onLoad: loaded }) })
  app.mount(host)
  dispose = () => app.unmount()
  await nextTick()
  const image = host.querySelector('img')!
  expect(image.classList.contains('is-pending')).toBe(true)
  image.dispatchEvent(new Event('load'))
  await nextTick()
  expect(image.classList.contains('is-pending')).toBe(false)
  expect(loaded).toHaveBeenCalledOnce()
  src.value = '/second.webp'
  await nextTick(); await nextTick()
  expect(image.classList.contains('is-pending')).toBe(true)
  expect(image.getAttribute('src')).toBe('/second.webp')
})

it('prioritizes visible covers while keeping below-fold and hidden covers lazy', async () => {
  vi.spyOn(HTMLImageElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLImageElement) {
    if (this.alt === 'hidden') return new DOMRect()
    return new DOMRect(0, this.alt === 'below' ? window.innerHeight : 32, 176, 132)
  })
  const host = document.createElement('div')
  const app = createApp({ render: () => h('div', ['visible', 'below', 'hidden'].map(alt => h(PostCoverImage, { src: `/${alt}.webp`, alt }))) })
  app.mount(host)
  dispose = () => app.unmount()
  await nextTick()

  const images = [...host.querySelectorAll('img')]
  expect(images.map(img => [img.getAttribute('loading'), img.getAttribute('fetchpriority')])).toEqual([
    ['eager', 'high'], ['lazy', 'low'], ['lazy', 'low']
  ])
  expect(images.every(img => img.classList.contains('is-pending'))).toBe(true)
})

it('recognizes cached covers even when the load event already fired', async () => {
  vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(true)
  vi.spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get').mockReturnValue(800)
  const loaded = vi.fn()
  const host = document.createElement('div')
  const app = createApp(PostCoverImage, { src: '/cached.webp', alt: '封面', onLoad: loaded })
  app.mount(host)
  dispose = () => app.unmount()
  await nextTick()
  expect(host.querySelector('.is-pending')).toBeNull()
  expect(loaded).toHaveBeenCalledOnce()
})

it('keeps a cached offscreen cover hidden until its first viewport entry', async () => {
  let notifyIntersection!: (visible: boolean) => void
  const disconnect = vi.fn()
  vi.stubGlobal('IntersectionObserver', class {
    constructor(callback: IntersectionObserverCallback) {
      notifyIntersection = (isIntersecting) => {
        callback([{ isIntersecting } as IntersectionObserverEntry], this as unknown as IntersectionObserver)
      }
    }
    observe = vi.fn()
    disconnect = disconnect
  })
  vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(true)
  vi.spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get').mockReturnValue(800)
  const loaded = vi.fn()
  const host = document.createElement('div')
  const app = createApp(PostCoverImage, { src: '/cached.webp', alt: '封面', onLoad: loaded })
  app.mount(host)
  dispose = () => app.unmount()
  notifyIntersection(false)
  await nextTick()
  expect(host.querySelector('.is-pending')).not.toBeNull()
  expect(loaded).not.toHaveBeenCalled()

  notifyIntersection(true)
  await nextTick()
  expect(host.querySelector('.is-pending')).toBeNull()
  expect(disconnect).toHaveBeenCalledOnce()
  notifyIntersection(false)
  notifyIntersection(true)
  expect(loaded).toHaveBeenCalledOnce()
})

it('offers mobile animations only for local meme previews and falls back on load error', async () => {
  const src = ref('/uploads/memes/test.gif?preview=96')
  const host = document.createElement('div')
  const app = createApp({ render: () => h(PostMemeImage, { src: src.value }) })
  app.mount(host)
  dispose = () => app.unmount()
  const source = () => host.querySelector('source')
  expect(source()?.getAttribute('media')).toBe('(max-width: 768px) and (prefers-reduced-motion: no-preference)')
  expect(source()?.getAttribute('srcset')).toBe('/uploads/memes/test.gif')
  host.querySelector('img')!.dispatchEvent(new Event('error'))
  await nextTick()
  expect(source()).toBeNull()
  expect(host.querySelector('img')?.getAttribute('src')).toBe(src.value)
  src.value = '/uploads/memes/another.webp?preview=96'
  await nextTick()
  expect(source()?.getAttribute('srcset')).toBe('/uploads/memes/another.webp')
  for (const url of ['/uploads/memes/photo.jpg?preview=96', 'https://example.org/a.gif?preview=96']) {
    src.value = url
    await nextTick()
    expect(source()).toBeNull()
    expect(host.querySelector('img')?.getAttribute('src')).toBe(url)
  }
})

it('falls back when an animated badge failed before hydration', async () => {
  vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(true)
  vi.spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get').mockReturnValue(0)
  const host = document.createElement('div')
  const src = '/uploads/memes/test.gif?preview=96'
  const app = createApp(PostMemeImage, { src })
  app.mount(host)
  dispose = () => app.unmount()
  await nextTick()
  expect(host.querySelector('source')).toBeNull()
  expect(host.querySelector('img')?.getAttribute('src')).toBe(src)
})

it('keeps the title and summary usable while a cover loads or fails', async () => {
  const host = document.createElement('div')
  const app = createApp(ArchivePostCard, { post: { id: 1, slug: 'demo', title: '可读的标题', summary: '完整的摘要', cover: '/cover.webp' } })
  app.component('NuxtLink', defineComponent({ props: { to: String }, setup: (props, { slots }) => () => h('a', { href: props.to }, slots.default?.()) }))
  app.mount(host)
  dispose = () => app.unmount()
  await nextTick()
  expect(host.querySelector('h2 a')?.textContent).toBe('可读的标题')
  expect(host.textContent).toContain('完整的摘要')
  expect(host.querySelector('[inert], .card-placeholder')).toBeNull()
  host.querySelector('img')!.dispatchEvent(new Event('error'))
  await nextTick()
  expect(host.querySelector('img')).toBeNull()
  expect(host.querySelector('.archive-thumb')).not.toBeNull()
  expect(host.querySelector('.is-loading')).toBeNull()
  expect(host.querySelector('h2 a')?.getAttribute('href')).toContain('demo')
})

it('uses a custom fallback only after the post cover fails and handles a missing fallback', async () => {
  const host = document.createElement('div')
  const cover = ref<string | null>('/uploads/post.webp')
  const fallbackCover = '/uploads/default.webp'
  const app = createApp({ render: () => h(MobileHeroImage, { cover: cover.value, fallbackCover }) })
  app.mount(host)
  dispose = () => app.unmount()
  const img = () => host.querySelector('img')!
  for (const expected of [cover.value, cover.value, fallbackCover, fallbackCover]) {
    expect(img().getAttribute('src')).toBe(expected)
    img().dispatchEvent(new Event('error'))
    await nextTick()
  }
  expect(img().getAttribute('src')).toBe('/images/home-hero-ai.png')
  cover.value = null
  await nextTick()
  expect(img().getAttribute('src')).toBe(fallbackCover)
})
