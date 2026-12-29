import type { H3Event } from 'h3'
import { notFound } from '../../utils/api-error'
import { prisma } from '../../utils/prisma'
import { assertSameOrigin } from '../../utils/origin'
import { resolveCommentViewer } from './comment-identity.service'
import { canDeleteComment } from './comment-query.service'

/**
 * 作者自助删除。
 *
 * 软删除并清空正文。重复删除返回成功 —— 删除是幂等的。
 * 非本人一律 404，不区分「不存在」和「不属于你」。
 */
export async function deleteOwnComment(
  event: H3Event,
  postId: number,
  commentId: number
) {
  assertSameOrigin(event)

  const viewer = await resolveCommentViewer(event)
  const comment = await prisma.comment.findFirst({
    where: { id: commentId, postId },
    select: {
      id: true,
      status: true,
      authorUserId: true,
      guestTokenHash: true
    }
  })

  if (!comment) throw notFound('评论不存在')
  if (!canDeleteComment(comment, viewer)) throw notFound('评论不存在')

  if (comment.status === 'DELETED') {
    return { id: comment.id, alreadyDeleted: true }
  }

  await prisma.comment.update({
    where: { id: comment.id },
    data: { status: 'DELETED', body: '', deletedAt: new Date() }
  })

  return { id: comment.id, alreadyDeleted: false }
}
