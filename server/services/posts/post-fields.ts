import type { Prisma } from '@prisma/client'

export const postInclude = {
  category: true,
  tags: { include: { tag: true } }
} satisfies Prisma.PostInclude

export const publicPostDefaultOrder: Prisma.PostOrderByWithRelationInput[] = [
  { isPinned: 'desc' },
  { pinnedAt: { sort: 'desc', nulls: 'last' } },
  { publishedAt: { sort: 'desc', nulls: 'last' } },
  { id: 'desc' }
]

type TaggedPost = { tags: { tag: { id: number, name: string, slug: string } }[] }

export function mapPostTags<T extends TaggedPost>(post: T): Omit<T, 'tags'> & { tags: Array<T['tags'][number]['tag']> } {
  return {
    ...post,
    tags: post.tags.map((item) => item.tag)
  }
}
