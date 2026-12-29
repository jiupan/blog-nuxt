import type { Ref } from 'vue'
import type { CommentDraft, CommentIdentityChoice } from '../usePostComments'

/** 生成一个 UUID 形态的请求编号。非安全上下文里没有 randomUUID，用随机数兜底。 */
export function createRequestId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }

  const bytes = new Uint8Array(16)
  crypto.getRandomValues(bytes)
  bytes[6] = (bytes[6]! & 0x0f) | 0x40
  bytes[8] = (bytes[8]! & 0x3f) | 0x80
  const hex = [...bytes].map(byte => byte.toString(16).padStart(2, '0')).join('')

  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

export function useCommentDrafts(postIdRef: Ref<number>) {
  function draftStorageKey(identity: CommentIdentityChoice, targetId: number | null, postId = postIdRef.value) {
    // 草稿按文章、身份和回复对象隔离。换身份或换回复对象时互不串味。
    return `blog-comment-draft:${postId}:${identity}:${targetId ?? 0}`
  }

  function readDraft(identity: CommentIdentityChoice, targetId: number | null, postId = postIdRef.value): CommentDraft | null {
    if (typeof sessionStorage === 'undefined') return null

    try {
      const raw = sessionStorage.getItem(draftStorageKey(identity, targetId, postId))
      if (!raw) return null
      const parsed = JSON.parse(raw) as Partial<CommentDraft>
      if (typeof parsed?.body !== 'string') return null
      return {
        body: parsed.body,
        requestId: typeof parsed.requestId === 'string' && parsed.requestId ? parsed.requestId : createRequestId(),
        displayName: typeof parsed.displayName === 'string' ? parsed.displayName : undefined
      }
    } catch {
      return null
    }
  }

  function writeDraft(identity: CommentIdentityChoice, targetId: number | null, draft: CommentDraft) {
    if (typeof sessionStorage === 'undefined') return

    try {
      sessionStorage.setItem(draftStorageKey(identity, targetId), JSON.stringify(draft))
    } catch {
      // 隐私模式下 sessionStorage 可能不可写，放弃保存草稿，不影响提交。
    }
  }

  function clearDraft(identity: CommentIdentityChoice, targetId: number | null, postId = postIdRef.value) {
    if (typeof sessionStorage === 'undefined') return

    try {
      sessionStorage.removeItem(draftStorageKey(identity, targetId, postId))
    } catch {
      // 同上，忽略。
    }
  }

  return { readDraft, writeDraft, clearDraft }
}
