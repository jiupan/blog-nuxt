import { renderPostMarkdown } from './post-render'
import { prisma } from '../../utils/prisma'
import { normalizePostSlug } from '../../utils/slug'
import { notFound } from '../../utils/api-error'
import { getPostRelations } from '../related-posts/relation.service'
import { buildPublishedPostWhere } from './post-visibility'
import { postInclude, mapPostTags } from './post-fields'

export async function getPublicPostDetail(rawSlug: string) {
  const slug = normalizePostSlug(rawSlug)
  const now = new Date()
  const post = await prisma.post.findFirst({
    where: buildPublishedPostWhere({ slug }, now),
    include: postInclude
  }) ?? await prisma.post.findFirst({
    where: buildPublishedPostWhere({ slugRecords: { some: { slug } } }, now),
    include: postInclude
  })

  if (!post) {
    throw notFound('文章不存在')
  }

  const [previous, next, rendered, relations] = await Promise.all([
    findAdjacentPublicPost(post, 'previous', now),
    findAdjacentPublicPost(post, 'next', now),
    renderPostMarkdown(post.content),
    getPostRelations(post.id)
  ])

  return {
    ...mapPostTags(post),
    rendered,
    previous,
    next,
    relations
  }
}

function findAdjacentPublicPost(
  post: { id: number, publishedAt: Date | null },
  direction: 'previous' | 'next',
  now: Date
) {
  if (!post.publishedAt) return null
  const isPrevious = direction === 'previous'

  return prisma.post.findFirst({
    where: buildPublishedPostWhere({
      OR: [
        { publishedAt: isPrevious ? { gt: post.publishedAt } : { lt: post.publishedAt } },
        {
          publishedAt: post.publishedAt,
          id: isPrevious ? { gt: post.id } : { lt: post.id }
        }
      ]
    }, now),
    orderBy: [
      { publishedAt: isPrevious ? 'asc' : 'desc' },
      { id: isPrevious ? 'asc' : 'desc' }
    ],
    select: { title: true, slug: true }
  })
}
