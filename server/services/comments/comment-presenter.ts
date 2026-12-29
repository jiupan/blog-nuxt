import type { CommentAuthorKind, CommentBodyFormat, CommentStatus, Prisma } from '@prisma/client'
import type { PublicCommentReply, PublicCommentThread } from '~~/types/dto/comment'
import { publicProfile, publicProfileSelect } from '../users/public-profile'
import { encodeCommentCursor } from './comment-cursor'
import type { CommentViewer } from './comment-identity.service'
import { renderCommentBody } from './comment-render.service'

/** 删除后的占位文案。作者信息不展示，原昵称也不进公开 DTO。 */
export const DELETED_AUTHOR_NAME = '已删除'

type ReplyRow = {
  id: number
  postId: number
  body: string
  bodyFormat: CommentBodyFormat
  status: CommentStatus
  authorKind: CommentAuthorKind
  authorUserId: number | null
  guestTokenHash: string | null
  authorName: string
  createdAt: Date
  author: Prisma.UserGetPayload<{ select: typeof commentAuthorSelect }> | null
  replyTo: Prisma.CommentGetPayload<{ select: typeof replyTargetSelect }> | null
}

export const commentAuthorSelect = { role: true, username: true, ...publicProfileSelect } satisfies Prisma.UserSelect

export const replyTargetSelect = {
  id: true, authorName: true, status: true, postId: true,
  author: { select: { username: true, displayName: true } }
} satisfies Prisma.CommentSelect

type ThreadRow = ReplyRow & {
  replies: ReplyRow[]
  _count: { replies: number }
}

export function toThreadDto(row: ThreadRow, viewer: CommentViewer): PublicCommentThread {
  const isDeleted = row.status === 'DELETED'
  const replyCount = row._count.replies
  const replies = row.replies.map(reply => toReplyDto(reply, viewer, row.postId))

  // 预览已经吃掉了前两条，剩下的用最后一条的位置做游标，展开后从第三条继续。
  const lastPreview = row.replies[row.replies.length - 1]
  const repliesCursor = replyCount > replies.length && lastPreview
    ? encodeCommentCursor(
        { sort: 'oldest', postId: row.postId, threadRootId: row.id },
        { createdAt: lastPreview.createdAt, id: lastPreview.id }
      )
    : null

  return {
    id: row.id,
    bodyHtml: isDeleted ? '' : renderCommentBody(row.body, row.bodyFormat),
    authorName: isDeleted ? DELETED_AUTHOR_NAME : currentAuthorName(row),
    avatarUrl: isDeleted ? null : publicProfile(row.author).avatarUrl,
    authorKind: row.authorKind,
    isOfficial: !isDeleted && isOfficialAuthor(row.author),
    createdAt: row.createdAt.toISOString(),
    replyCount,
    canDelete: canDeleteComment(row, viewer),
    isDeleted,
    replies,
    repliesCursor
  }
}

export function toReplyDto(row: ReplyRow, viewer: CommentViewer, postId: number): PublicCommentReply {
  const isDeleted = row.status === 'DELETED'
  const target = row.replyTo

  // 被回复的目标隐藏或删除时降级成「回复的评论不可见」，不返回作者与正文。
  // 跨文章的引用同样降级 —— 导入数据里的异常父子关系不能顺着公开接口带出去。
  const replyTo = target && target.status === 'VISIBLE' && target.postId === postId
    ? { id: target.id, authorName: currentAuthorName(target) }
    : null

  return {
    id: row.id,
    bodyHtml: isDeleted ? '' : renderCommentBody(row.body, row.bodyFormat),
    authorName: isDeleted ? DELETED_AUTHOR_NAME : currentAuthorName(row),
    avatarUrl: isDeleted ? null : publicProfile(row.author).avatarUrl,
    authorKind: row.authorKind,
    isOfficial: !isDeleted && isOfficialAuthor(row.author),
    createdAt: row.createdAt.toISOString(),
    replyTo,
    canDelete: canDeleteComment(row, viewer),
    isDeleted
  }
}

function currentAuthorName(comment: { authorName: string, author: { displayName: string | null, username: string } | null }) {
  return comment.author?.displayName || comment.author?.username || comment.authorName
}

/** 只有绑定博客账号且当前角色是管理员的评论显示官方标识。旧评论永远不是官方。 */
function isOfficialAuthor(author: { role: string } | null): boolean {
  return author?.role === 'ADMIN'
}

/** 只有原作者本人可以自助删除。 */
export function canDeleteComment(
  comment: { authorUserId: number | null, guestTokenHash: string | null },
  viewer: CommentViewer
): boolean {
  if (viewer.userId && comment.authorUserId === viewer.userId) return true
  if (viewer.guestTokenHash && comment.guestTokenHash && comment.guestTokenHash === viewer.guestTokenHash) {
    return true
  }
  return false
}
