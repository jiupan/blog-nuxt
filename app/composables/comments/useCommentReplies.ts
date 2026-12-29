import { ref, type Ref } from 'vue'
import type { PublicCommentRepliesPayload, PublicCommentThread } from '~~/types/dto/comment'
import type { CommentExpandedReplies } from '../usePostComments'

export function useCommentReplies(postSlug: Ref<string>) {
  const expandedReplies = ref<Record<number, CommentExpandedReplies>>({})

  async function expandReplies(thread: PublicCommentThread) {
    // 加载失败允许重试，其余情况不重复拉。
    if (expandedReplies.value[thread.id] && !expandedReplies.value[thread.id]!.failed) return
    if (!thread.repliesCursor) return

    expandedReplies.value = {
      ...expandedReplies.value,
      [thread.id]: { items: [], nextCursor: null, loading: true, failed: false }
    }

    try {
      const data = await fetchReplies(thread.id, thread.repliesCursor)
      expandedReplies.value = {
        ...expandedReplies.value,
        [thread.id]: { items: data.items, nextCursor: data.nextCursor, loading: false, failed: false }
      }
    } catch {
      expandedReplies.value = {
        ...expandedReplies.value,
        [thread.id]: { items: [], nextCursor: null, loading: false, failed: true }
      }
    }
  }

  async function loadMoreReplies(thread: PublicCommentThread) {
    const state = expandedReplies.value[thread.id]
    if (!state?.nextCursor || state.loading) return

    expandedReplies.value = {
      ...expandedReplies.value,
      [thread.id]: { ...state, loading: true }
    }

    try {
      const data = await fetchReplies(thread.id, state.nextCursor)
      expandedReplies.value = {
        ...expandedReplies.value,
        [thread.id]: {
          items: [...state.items, ...data.items],
          nextCursor: data.nextCursor,
          loading: false,
          failed: false
        }
      }
    } catch {
      expandedReplies.value = {
        ...expandedReplies.value,
        [thread.id]: { ...state, loading: false, failed: true }
      }
    }
  }

  async function fetchReplies(threadRootId: number, cursor: string | null) {
    const response = await $fetch<{ data: PublicCommentRepliesPayload }>(
      `/api/posts/${encodeURIComponent(postSlug.value)}/comments/${threadRootId}/replies`,
      { query: { cursor: cursor || undefined } }
    )
    return response.data
  }

  return { expandedReplies, expandReplies, loadMoreReplies }
}
