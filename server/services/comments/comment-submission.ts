import { createHash } from 'node:crypto'
import type { Prisma } from '@prisma/client'
import { commentClosed, notFound } from '../../utils/api-error'
import { lockCommentPost, lockCommentTarget, lockCommentThreadRoot } from './comment-lock.service'

/**
 * 解析回复对象。
 *
 * 只接受同一篇文章里公开可见的评论。待审与隐藏的评论对公众不存在，返回 404；
 * 已删除的评论留了占位，返回 409 说明这条讨论不再接受回复。
 *
 * 锁顺序固定为 文章 → 线程根 → 回复目标。目标与线程根的状态在拿到锁之后重读，
 * 所以审核刚好把线程隐藏掉时，这次回复会拿到 404 而不是写进一条看不见的讨论。
 */
export async function lockAndResolveReplyTarget(
  tx: Prisma.TransactionClient,
  postId: number,
  replyToId: number
) {
  const peek = await tx.comment.findFirst({
    where: { id: replyToId, postId },
    select: { id: true, threadRootId: true }
  })
  if (!peek) throw notFound('评论不存在')

  await lockCommentPost(tx, postId)
  if (peek.threadRootId) await lockCommentThreadRoot(tx, peek.threadRootId)
  await lockCommentTarget(tx, peek.id)

  const target = await tx.comment.findFirst({
    where: { id: peek.id, postId },
    select: {
      id: true,
      threadRootId: true,
      status: true,
      threadRoot: { select: { id: true, status: true } }
    }
  })
  if (!target) throw notFound('评论不存在')

  // 线程根不公开时，整条讨论都不公开。
  const rootStatus = target.threadRoot ? target.threadRoot.status : target.status
  if (rootStatus === 'PENDING' || rootStatus === 'HIDDEN') throw notFound('评论不存在')

  if (target.status === 'PENDING' || target.status === 'HIDDEN') throw notFound('评论不存在')
  if (target.status === 'DELETED') throw commentClosed('该评论已删除，不能再回复')

  return target
}

/**
 * 请求快照摘要。
 *
 * 覆盖正文、回复对象、身份与访客昵称 —— 其中任何一项变化都算新的快照，
 * 用同一个 requestId 提交会判成冲突。超时重试复用原 ID 时内容不变，摘要也就不变。
 */
export function hashCommentPayload(input: {
  body: string
  replyToId: number | null
  identityMode: string
  authorUserId: number | null
  guestTokenHash: string | null
  displayName: string
}) {
  return createHash('sha256')
    .update(
      JSON.stringify([
        input.body,
        input.replyToId,
        input.identityMode,
        input.authorUserId,
        input.guestTokenHash,
        input.displayName
      ])
    )
    .digest('hex')
}
