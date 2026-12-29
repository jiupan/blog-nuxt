import { getQuery } from 'h3'
import { ok } from '~~/server/utils/response'
import { requireAdmin } from '~~/server/utils/auth'
import { getCommentStats } from '~~/server/services/comments/comment-admin.service'

/**
 * 评论队列计数。
 *
 * 后台的筛选按钮要显示每个队列里还剩多少条。带 postId 时只统计该文章的评论，
 * 这样按文章定位之后，队列数字仍然对得上当前看到的范围。
 */
export default defineEventHandler(async (event) => {
  await requireAdmin(event)

  const rawPostId = getQuery(event).postId
  const parsedPostId = Number(rawPostId)
  const postId = Number.isInteger(parsedPostId) && parsedPostId > 0 ? parsedPostId : undefined
  return ok(await getCommentStats(postId))
})
