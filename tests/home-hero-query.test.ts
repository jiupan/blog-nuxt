import { beforeEach, expect, it, vi } from 'vitest'
import { getHomeHero } from '../server/services/posts/home-hero.service'

const { settings, posts, color } = vi.hoisted(() => ({ settings: vi.fn(), posts: vi.fn(), color: vi.fn() }))
vi.mock('../server/services/settings/settings.service', () => ({ getSettingsMap: settings }))
vi.mock('../server/utils/prisma', () => ({ prisma: { post: { findMany: posts } } }))
vi.mock('../server/services/media/cover-color', () => ({ resolveHomeCoverColor: color }))

const recent = Array.from({ length: 6 }, (_, i) => ({
  id: i + 1, slug: 'post-' + i, title: 'title', cover: '/cover-' + i, isPinned: i === 0
}))

beforeEach(() => {
  vi.resetAllMocks()
  color.mockResolvedValue('#778899')
  posts.mockResolvedValueOnce(recent)
})

it('keeps the configured slide order and colors without admitting unpublished selections', async () => {
  settings.mockResolvedValue({ home_hero_posts: JSON.stringify([
    { postId: 3, color: '#112233' }, { postId: 9, color: '' }, { postId: 1, color: '' }
  ]) })
  posts.mockResolvedValueOnce([recent[0], recent[2]])
  const hero = await getHomeHero('https://example.test', 'uploads')
  for (const [args] of posts.mock.calls) {
    expect(args.where).toMatchObject({ status: 'PUBLISHED', publishedAt: { lte: expect.any(Date) } })
  }
  expect(hero).toEqual({
    configured: true, recent,
    slides: [{ ...recent[2], color: '#112233' }, { ...recent[0], color: '#778899' }]
  })
  expect(color).toHaveBeenCalledTimes(1)
  expect(color).toHaveBeenCalledWith('/cover-0', 'https://example.test', 'uploads', undefined)
})

it('falls back to five recent slides if the last configured article becomes unavailable', async () => {
  settings.mockResolvedValue({ home_hero_posts: '[{"postId":9,"color":""}]' })
  posts.mockResolvedValueOnce([])
  const hero = await getHomeHero('https://example.test', 'uploads')
  expect(hero.configured).toBe(false)
  expect(hero.recent).toHaveLength(6)
  expect(hero.slides.map(item => item.id)).toEqual([1, 2, 3, 4, 5])
})

it('provides a separate fallback without replacing the post cover or recent items', async () => {
  const fallbackCover = '/uploads/2026/12/banner.webp'
  settings.mockResolvedValue({ home_hero_posts: '[]', home_hero_fallback_cover: fallbackCover })
  const hero = await getHomeHero('https://example.test', 'uploads')
  expect(hero.fallbackCover).toBe(fallbackCover)
  expect(hero.slides[0]?.cover).toBe('/cover-0')
  expect(hero.recent).toEqual(recent)
  expect(color).toHaveBeenCalledWith('/cover-0', 'https://example.test', 'uploads', fallbackCover)
})
