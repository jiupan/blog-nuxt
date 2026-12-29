import type { Prisma } from '@prisma/client'
import { notFound } from '../../utils/api-error'
import { prisma } from '../../utils/prisma'
import { normalizePostSlug } from '../../utils/slug'
import type { PublicCommentListPayload, PublicCommentRepliesPayload } from '~~/types/dto/comment'
import { buildPublishedPostWhere } from '../posts/post-visibility'
import { decodeCommentCursor, encodeCommentCursor } from './comment-cursor'
import type { CommentViewer } from './comment-identity.service'
import { REPLY_PREVIEW_COUNT, type CommentListQuery, type CommentRepliesQuery } from './comment.schema'
import { commentAuthorSelect, replyTargetSelect, toThreadDto, toReplyDto } from './comment-presenter'

export { DELETED_AUTHOR_NAME, canDeleteComment } from './comment-presenter'

/**
 * 主讨论列表。
 *
 * 只返回可展示的主评论：正常可见的，以及还有可见回复的删除占位。
 * 回复预览取正序前两条，展开时用预览最后一条的游标继续，避免重复。
 */
export async function listPublicCommentThreads(
  postId: number,
  query: CommentListQuery,
  viewer: CommentViewer
): Promise<PublicCommentListPayload> {
  const scope = { sort: query.sort, postId }
  const position = query.cursor ? decodeCommentCursor(query.cursor, scope) : null

  const visibility: Prisma.CommentWhereInput = {
    postId,
    threadRootId: null,
    OR: [
      { status: 'VISIBLE' },
      { status: 'DELETED', replies: { some: { status: 'VISIBLE' } } }
    ]
  }

  const where: Prisma.CommentWhereInput = position
    ? { AND: [visibility, buildCursorWhere(query.sort, position.createdAt, position.id)] }
    : visibility

  const [rows, total] = await Promise.all([
    prisma.comment.findMany({
      where,
      orderBy: query.sort === 'oldest'
        ? [{ createdAt: 'asc' }, { id: 'asc' }]
        : [{ createdAt: 'desc' }, { id: 'desc' }],
      take: query.limit + 1,
      include: {
        author: { select: commentAuthorSelect },
        replyTo: { select: replyTargetSelect },
        replies: {
          where: { status: 'VISIBLE' },
          orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
          take: REPLY_PREVIEW_COUNT,
          include: {
            author: { select: commentAuthorSelect },
            replyTo: { select: replyTargetSelect }
          }
        },
        _count: { select: { replies: { where: { status: 'VISIBLE' } } } }
      }
    }),
    prisma.comment.count({ where: visibility })
  ])

  const hasMore = rows.length > query.limit
  const page = hasMore ? rows.slice(0, query.limit) : rows
  const last = page[page.length - 1]

  return {
    items: page.map(row => toThreadDto(row, viewer)),
    nextCursor: hasMore && last
      ? encodeCommentCursor(scope, { createdAt: last.createdAt, id: last.id })
      : null,
    total
  }
}

/**
 * 楼中楼回复列表。固定正序，与预览一致。
 * 主讨论不可展示时返回 404，不区分「不存在」和「不可见」。
 */
export async function listPublicCommentReplies(
  postId: number,
  threadRootId: number,
  query: CommentRepliesQuery,
  viewer: CommentViewer
): Promise<PublicCommentRepliesPayload> {
  await assertThreadVisible(postId, threadRootId)

  const scope = { sort: 'oldest' as const, postId, threadRootId }
  const position = query.cursor ? decodeCommentCursor(query.cursor, scope) : null

  const visibility: Prisma.CommentWhereInput = {
    postId,
    threadRootId,
    status: 'VISIBLE'
  }

  const where: Prisma.CommentWhereInput = position
    ? { AND: [visibility, buildCursorWhere('oldest', position.createdAt, position.id)] }
    : visibility

  const rows = await prisma.comment.findMany({
    where,
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    take: query.limit + 1,
    include: {
      author: { select: commentAuthorSelect },
      replyTo: { select: replyTargetSelect }
    }
  })

  const hasMore = rows.length > query.limit
  const page = hasMore ? rows.slice(0, query.limit) : rows
  const last = page[page.length - 1]

  return {
    threadRootId,
    items: page.map(row => toReplyDto(row, viewer, postId)),
    nextCursor: hasMore && last
      ? encodeCommentCursor(scope, { createdAt: last.createdAt, id: last.id })
      : null
  }
}

/**
 * 解析 slug 到已发布文章。
 * 草稿、归档与未来发布的文章一律 404 —— 公开读写与作者删除共用同一口径。
 */
export async function requirePublishedPostId(rawSlug: string): Promise<number> {
  const slug = normalizePostSlug(rawSlug)
  const post = await prisma.post.findFirst({
    where: buildPublishedPostWhere({ slug }),
    select: { id: true }
  })

  if (!post) throw notFound('文章不存在')

  return post.id
}

/**
 * 主讨论是否可展示。
 * 隐藏与待审的主讨论整条不展示；删除的主评论只在还有可见回复时留占位。
 */
export async function assertThreadVisible(postId: number, threadRootId: number) {
  const root = await prisma.comment.findFirst({
    where: { id: threadRootId, postId, threadRootId: null },
    select: { id: true, status: true }
  })

  if (!root) throw notFound('讨论不存在')
  if (root.status === 'VISIBLE') return

  if (root.status === 'DELETED') {
    const visibleReplies = await prisma.comment.count({
      where: { postId, threadRootId, status: 'VISIBLE' }
    })
    if (visibleReplies > 0) return
  }

  throw notFound('讨论不存在')
}

function buildCursorWhere(
  sort: 'newest' | 'oldest',
  createdAt: Date,
  id: number
): Prisma.CommentWhereInput {
  const asc = sort === 'oldest'
  return {
    OR: [
      { createdAt: asc ? { gt: createdAt } : { lt: createdAt } },
      { createdAt, id: asc ? { gt: id } : { lt: id } }
    ]
  }
}
