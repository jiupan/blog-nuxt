import { coverSrcset } from '~/utils/responsive-image'
import type { ApiResult } from '~~/types/api'
import type { HomeHeroPayload, HomeHeroPost } from '~~/types/dto/post'
import { coverColorText } from '~/utils/cover-color'
import { homeHeroFallbackCover } from '~~/shared/home-hero'

export function useHomeHero(
  heroSelection: Readonly<Ref<ApiResult<HomeHeroPayload> | null | undefined>>,
  heroMemeIcons: Readonly<Ref<string[]>>,
  singleHero: Readonly<Ref<boolean>>
) {
  const heroMemeOffset = useState('home-hero-meme-offset', () => Math.floor(Math.random() * 10000))
  const activeHeroId = ref<number | null>(null)
  const latest = computed(() => heroPosts.value[0])
  const currentHeroPost = computed(() => heroPosts.value.find(post => post.id === activeHeroId.value) || latest.value)
  const failedHeroCovers = reactive(new Set<string>())
  const transparentPixel = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAICRAEAOw=='
  const heroSizes = computed(() => singleHero.value ? '(min-width: 1280px) 920px, 72vw' : '(min-width: 1280px) 840px, 68vw')
  const heroImage = computed(() => heroCover(currentHeroPost.value?.cover))

  function heroCover(cover?: string | null) {
    if (cover && !failedHeroCovers.has(cover)) return cover
    const custom = heroSelection.value?.data.fallbackCover
    return custom && !failedHeroCovers.has(custom) ? custom : homeHeroFallbackCover
  }

  function markHeroCoverFailed(event: Event) {
    const image = event.currentTarget as HTMLImageElement
    if (image.currentSrc.startsWith('data:') || window.matchMedia('(max-width: 768px)').matches) return
    const cover = image.getAttribute('src')
    if (cover && cover !== homeHeroFallbackCover) failedHeroCovers.add(cover)
  }
  const heroTransitionKey = computed(() => currentHeroPost.value?.id || 'hero-empty')

  const heroIconLabels = ['i-lucide-command', 'i-lucide-mail', 'i-lucide-bot', 'i-lucide-newspaper', 'i-lucide-history', 'i-lucide-zap']

  const heroPosts = computed(() => {
    return (heroSelection.value?.data.slides || []).map((post, index) => {
      return {
        id: post.id,
        title: post.title,
        slug: post.slug,
        cover: post.cover,
        color: post.color,
        isPinned: Boolean(post.isPinned),
        to: postPath(post.slug),
        icon: heroIconLabels[index] || 'i-lucide-file-text',
        memeIcon: heroMemeIcons.value.length ? heroMemeIcons.value[(index + heroMemeOffset.value) % heroMemeIcons.value.length] : ''
      }
    })
  })
  const slideColor = computed(() => currentHeroPost.value?.color)
  const heroBackdrop = shallowRef({ image: heroImage.value, color: slideColor.value })
  const heroTheme = computed(() => heroBackdrop.value.color)
  const heroThemeStyle = computed(() => {
    const color = heroTheme.value
    if (!color) return undefined
    const foreground = coverColorText(color)
    return {
      '--hero-accent': color,
      '--hero-accent-text': foreground,
      '--hero-control-ink': foreground === '#000'
        ? 'color-mix(in srgb, var(--hero-accent) 56%, #171b24)'
        : color
    }
  })

  onMounted(() => {
    watch([heroImage, slideColor], async ([src, color], _, onCleanup) => {
      if (window.matchMedia('(max-width: 768px)').matches || src === heroBackdrop.value.image) {
        heroBackdrop.value = { image: src, color }
        return
      }
      let cancelled = false
      onCleanup(() => { cancelled = true })
      const image = new Image()
      image.sizes = heroSizes.value
      image.srcset = coverSrcset(src) || ''
      image.src = src
      try {
        await image.decode()
      } catch {
        if (!cancelled) {
          if (src === homeHeroFallbackCover) heroBackdrop.value = { image: '', color }
          else failedHeroCovers.add(src)
        }
        return
      }
      if (!cancelled) heroBackdrop.value = { image: src, color }
    })
  })

  const mobileCarousel = ref<HTMLElement>()

  let heroChangeTimer: ReturnType<typeof setTimeout> | null = null

  function cancelHeroChange() {
    if (!heroChangeTimer) return
    clearTimeout(heroChangeTimer)
    heroChangeTimer = null
  }

  function setActiveHeroPost(post: HomeHeroPost) {
    cancelHeroChange()
    activeHeroId.value = post.id
  }

  function scheduleHeroChange(post: HomeHeroPost) {
    cancelHeroChange()
    if (post.id === currentHeroPost.value?.id) return
    heroChangeTimer = setTimeout(() => {
      activeHeroId.value = post.id
      heroChangeTimer = null
    }, 30)
  }

  function stepHero(offset: number) {
    const index = heroPosts.value.findIndex(post => post.id === currentHeroPost.value?.id)
    const count = heroPosts.value.length
    const next = heroPosts.value[(index + offset + count) % count]
    if (next) setActiveHeroPost(next)
  }

  function syncMobileHero() {
    const carousel = mobileCarousel.value
    const first = carousel?.children[0] as HTMLElement | undefined
    if (!carousel?.clientWidth || !first) return
    const step = (carousel.children[1] as HTMLElement | undefined)?.offsetLeft
    const index = step === undefined ? 0 : Math.round(carousel.scrollLeft / (step - first.offsetLeft))
    const post = heroPosts.value[index]
    if (post) setActiveHeroPost(post)
  }

  function goToMobileHero(index: number) {
    const carousel = mobileCarousel.value
    const first = carousel?.children[0] as HTMLElement | undefined
    const target = carousel?.children[index] as HTMLElement | undefined
    if (!carousel || !first || !target) return
    const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
    carousel.scrollTo({ left: target.offsetLeft - first.offsetLeft, behavior })
  }

  return {
    activeHeroId,
    latest,
    currentHeroPost,
    transparentPixel,
    heroSizes,
    heroImage,
    markHeroCoverFailed,
    heroTransitionKey,
    heroPosts,
    heroBackdrop,
    heroTheme,
    heroThemeStyle,
    mobileCarousel,
    cancelHeroChange,
    setActiveHeroPost,
    scheduleHeroChange,
    stepHero,
    syncMobileHero,
    goToMobileHero
  }
}
