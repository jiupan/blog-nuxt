import type { GalleryImage } from '~~/types/dto/media'

export function useGalleryPagination(images: Readonly<Ref<GalleryImage[]>>) {
  const searchQuery = ref('')
  const activeCollection = ref<'images' | 'covers' | 'memes'>('images')
  const galleryPurpose = computed(() => ({
    images: { short: '正文插图、专用封面，不参与随机选取', full: '正文插图和手动指定的文章封面，默认不参与随机选取。' },
    covers: { short: '未指定封面时选取，停用不影响已有文章', full: '保存文章时，未指定封面会从启用的图片中随机选取并固定保存。停用只影响后续选取，不会改变已有文章。' },
    memes: { short: '首页装饰、写作插图，暂未接入评论', full: '用于首页装饰及写作插图；这里的图片暂未接入评论表情选择器。调整分组不改变图片地址。' }
  })[activeCollection.value])

  const galleryGrid = ref<HTMLElement | null>(null)
  const gridColumns = ref(4)
  const pageSize = computed(() => gridColumns.value * 3)
  let gridObserver: ResizeObserver | undefined
  watch(galleryGrid, grid => {
    gridObserver?.disconnect()
    if (!grid) return
    const measure = () => {
      const tracks = getComputedStyle(grid).gridTemplateColumns.split(/\s+/).filter(value => value.endsWith('px'))
      if (tracks.length) gridColumns.value = tracks.length
    }
    measure()
    if (typeof ResizeObserver !== 'undefined') {
      gridObserver = new ResizeObserver(measure)
      gridObserver.observe(grid)
    }
  }, { flush: 'post' })
  watch(gridColumns, () => {
    regularPage.value = 1
    coverPage.value = 1
    memePage.value = 1
  })
  onBeforeUnmount(() => gridObserver?.disconnect())
  const regularPage = ref(1)
  const coverPage = ref(1)
  const memePage = ref(1)
  const activeMemeGroup = ref('ungrouped')

  const regularImages = computed(() =>
    images.value.filter((image) => image.collection === 'images' || !image.collection)
  )
  const coverImages = computed(() => images.value.filter((image) => image.collection === 'covers'))
  const memeImages = computed(() => images.value.filter((image) => image.collection === 'memes'))

  const filteredRegularImages = computed(() => filterImages(regularImages.value))
  const filteredCoverImages = computed(() => filterImages(coverImages.value))
  const activeMemeImages = computed(() =>
    memeImages.value.filter((image) =>
      activeMemeGroup.value === 'ungrouped' ? !image.memeGroup : image.memeGroup === activeMemeGroup.value
    )
  )
  const filteredMemeImages = computed(() => filterImages(activeMemeImages.value))
  const activeFilteredCount = computed(() => {
    if (activeCollection.value === 'covers') return filteredCoverImages.value.length
    if (activeCollection.value === 'memes') return filteredMemeImages.value.length
    return filteredRegularImages.value.length
  })
  const regularTotalPages = computed(() => totalPages(filteredRegularImages.value.length))
  const coverTotalPages = computed(() => totalPages(filteredCoverImages.value.length))
  const memeTotalPages = computed(() => totalPages(filteredMemeImages.value.length))
  const paginatedRegularImages = computed(() => paginateImages(filteredRegularImages.value, regularPage.value))
  const paginatedCoverImages = computed(() => paginateImages(filteredCoverImages.value, coverPage.value))
  const paginatedMemeImages = computed(() => paginateImages(filteredMemeImages.value, memePage.value))

  watch(searchQuery, () => {
    regularPage.value = 1
    coverPage.value = 1
    memePage.value = 1
  })

  watch(regularTotalPages, (value) => {
    regularPage.value = clampPage(regularPage.value, value)
  })

  watch(coverTotalPages, (value) => {
    coverPage.value = clampPage(coverPage.value, value)
  })

  watch(memeTotalPages, (value) => {
    memePage.value = clampPage(memePage.value, value)
  })

  function filterImages(source: GalleryImage[]) {
    const query = searchQuery.value.trim().toLowerCase()
    if (!query) return source
    return source.filter((image) => {
      return image.name.toLowerCase().includes(query) || image.url.toLowerCase().includes(query) || Boolean(image.filename?.toLowerCase().includes(query))
    })
  }

  function totalPages(total: number) {
    return Math.max(1, Math.ceil(total / pageSize.value))
  }

  function clampPage(page: number, total: number) {
    return Math.min(Math.max(page, 1), total)
  }

  function paginateImages(source: GalleryImage[], page: number) {
    const start = (clampPage(page, totalPages(source.length)) - 1) * pageSize.value
    return source.slice(start, start + pageSize.value)
  }

  const activePage = computed({
    get: () =>
      activeCollection.value === 'covers'
        ? coverPage.value
        : activeCollection.value === 'memes'
          ? memePage.value
          : regularPage.value,
    set: (value) => {
      if (activeCollection.value === 'covers') coverPage.value = value
      else if (activeCollection.value === 'memes') memePage.value = value
      else regularPage.value = value
    }
  })
  const activeTotalPages = computed(() =>
    activeCollection.value === 'covers'
      ? coverTotalPages.value
      : activeCollection.value === 'memes'
        ? memeTotalPages.value
        : regularTotalPages.value
  )
  const activePageImages = computed(() =>
    activeCollection.value === 'covers'
      ? paginatedCoverImages.value
      : activeCollection.value === 'memes'
        ? paginatedMemeImages.value
        : paginatedRegularImages.value
  )

  return {
    searchQuery,
    activeCollection,
    galleryPurpose,
    galleryGrid,
    pageSize,
    memePage,
    activeMemeGroup,
    regularImages,
    coverImages,
    memeImages,
    activeFilteredCount,
    activePage,
    activeTotalPages,
    activePageImages
  }
}
