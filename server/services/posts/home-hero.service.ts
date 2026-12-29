import { homeHeroLimit, isHomeHeroCover, parseHomeHeroSelection } from '~~/shared/home-hero'
import type { HomeHeroPayload, HomeHeroPost } from '~~/types/dto/post'
import { resolveHomeCoverColor } from '../media/cover-color'
import { publicPostDefaultOrder } from './post-fields'
import { buildPublishedPostWhere } from './post-visibility'
import { getSettingsMap } from '../settings/settings.service'
import { prisma } from '../../utils/prisma'

export async function getHomeHero(siteUrl: string, uploadDir: string): Promise<HomeHeroPayload> {
  const settings = await getSettingsMap(['home_hero_posts', 'home_hero_fallback_cover'])
  const custom = settings.home_hero_fallback_cover
  const fallbackCover = custom && isHomeHeroCover(custom) ? custom : undefined
  const selection = parseHomeHeroSelection(settings.home_hero_posts) ?? []

  const fields = { id: true, slug: true, title: true, cover: true, isPinned: true } as const
  const [recent, posts] = await Promise.all([
    prisma.post.findMany({
      where: buildPublishedPostWhere(),
      select: { ...fields, publishedAt: true, category: { select: { name: true } } },
      orderBy: publicPostDefaultOrder,
      take: 6
    }),
    selection.length
      ? prisma.post.findMany({
          where: buildPublishedPostWhere({ id: { in: selection.map(item => item.postId) } }),
          select: fields
        })
      : []
  ])
  const byId = new Map(posts.map(post => [post.id, post]))
  const selected = selection.flatMap(({ postId, color }) => {
    const post = byId.get(postId)
    return post ? [{ ...post, color }] : []
  })
  const chosen: Array<HomeHeroPost & { color?: string }> = selected.length ? selected : recent.slice(0, homeHeroLimit)
  const slides = await Promise.all(chosen.map(async ({ id, slug, title, cover, isPinned, color }) => ({
    id, slug, title, cover, isPinned,
    color: color || await resolveHomeCoverColor(cover, siteUrl, uploadDir, fallbackCover)
  })))
  return { slides, recent, fallbackCover, configured: selected.length > 0 }
}
