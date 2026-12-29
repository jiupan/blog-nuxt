import { notFound } from '../../utils/api-error'
import { prisma } from '../../utils/prisma'
import { getPublishedPostById } from '../posts/published-post.service'
import { checkExternalLinks } from './link-checker.service'

async function checkPostLinks(post: { id: number, title: string, slug: string, content: string }, siteUrl: string) {
  const { id, title, slug, content } = post
  return { post: { id, title, slug }, ...await checkExternalLinks(content, siteUrl) }
}

export async function checkAdminPostLinks(postId: number, siteUrl: string) {
  const post = await prisma.post.findUnique({
    where: { id: postId },
    select: { id: true, title: true, slug: true, content: true }
  })
  if (!post) throw notFound('文章不存在')
  return checkPostLinks(post, siteUrl)
}

export async function checkPublishedPostLinks(postId: number, siteUrl: string) {
  return checkPostLinks(await getPublishedPostById(postId), siteUrl)
}
