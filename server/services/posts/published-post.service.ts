import { prisma } from '../../utils/prisma'
import { notFound } from '../../utils/api-error'
import { buildPublishedPostWhere } from './post-visibility'
import { postInclude } from './post-fields'

export async function getPublishedPostById(postId: number) {
  const post = await prisma.post.findFirst({
    where: buildPublishedPostWhere({ id: postId }),
    include: postInclude
  })

  if (!post) {
    throw notFound('文章不存在或尚未发布')
  }

  return post
}
