import { prisma } from '../../utils/prisma'
import { getPublishedPostById } from '../posts/published-post.service'
import type { EditorPostInput } from './post-input.schema'
import type { AiPostInput } from './types'

export async function editorPostContext(input: EditorPostInput): Promise<AiPostInput> {
  const { title, summary, content, categoryId, tagIds } = input
  const [category, tags] = await Promise.all([
    categoryId
      ? prisma.category.findUnique({ where: { id: categoryId }, select: { name: true } })
      : null,
    tagIds.length
      ? prisma.tag.findMany({ where: { id: { in: tagIds } }, select: { name: true } })
      : []
  ])
  return { title, summary, content, category, tags }
}

export async function publishedPostContext(postId: number) {
  const post = await getPublishedPostById(postId)
  const { id, title, slug, summary, content, categoryId, category, seoTitle, seoDescription } = post
  const tagIds = post.tags.map(item => item.tagId)
  const tags = post.tags.map(item => item.tag)
  return {
    post: { id, title, slug },
    context: { title, summary, content, category, tags },
    input: { title, summary, content, categoryId, tagIds, seoTitle, seoDescription }
  }
}

export async function writingOptions() {
  const [categories, tags] = await Promise.all([
    prisma.category.findMany({ orderBy: [{ name: 'asc' }], select: { id: true, name: true } }),
    prisma.tag.findMany({ orderBy: [{ name: 'asc' }], select: { id: true, name: true } })
  ])
  return { categories, tags }
}
