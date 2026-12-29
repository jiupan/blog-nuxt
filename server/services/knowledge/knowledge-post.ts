import { PostStatus } from '@prisma/client'
import { postInclude } from '../posts/post-fields'
import { badRequest, notFound } from '../../utils/api-error'
import { prisma } from '../../utils/prisma'

export async function getIndexablePost(postId: number) {
  const post = await getExistingPost(postId)
  if (post.status !== PostStatus.PUBLISHED) throw badRequest('只有已发布文章可以加入知识库')
  return post
}

export async function getExistingPost(postId: number) {
  const post = await prisma.post.findUnique({ where: { id: postId }, include: postInclude })
  if (!post) throw notFound('文章不存在')
  return post
}
