import type { H3Event } from 'h3'
import { commentDisabled, unauthorized } from '../../utils/api-error'
import { readAccountSession, type AccountCookie } from '../security/account-session.service'
import { getGuestTokenHash, hashGuestToken, ensureGuestCredential } from './guest-credential'
import { assertUsableDisplayName } from './comment-display-name'

export {
  GUEST_COOKIE_NAME,
  type GuestCredential,
  getGuestTokenHash,
  hashGuestToken,
  ensureGuestCredential
} from './guest-credential'
export { assertUsableDisplayName, normalizeDisplayName } from './comment-display-name'

export type CommentAuthorKind = 'ACCOUNT' | 'GUEST'

export type CommentIdentity = {
  kind: CommentAuthorKind
  /** 写入 Comment.authorUserId。访客身份恒为 null —— 不关联任何账户。 */
  authorUserId: number | null
  /** 写入 Comment.guestTokenHash。只存摘要，不存明文。 */
  guestTokenHash: string | null
  /** 写入 Comment.authorName 的展示名快照。 */
  displayName: string
  /** 账号评论重试时使用稳定的用户名。 */
  accountUsername?: string
  /**
   * 限流配额归属的账户 id。
   * 已登录用户选择访客身份时，authorUserId 仍为 null，但账户限额照样扣减，
   * 否则换个身份就能绕过按账户计的配额。
   */
  quotaUserId: number | null
}

/**
 * 当前访问者。
 * 决定 canDelete，也决定公开评论响应不能进共享缓存。
 */
export type CommentViewer = {
  userId: number | null
  guestTokenHash: string | null
}

export type SessionAccount = {
  id: number
  username: string
  status: string
  displayName: string | null
  avatar: { id: string } | null
}

/**
 * 解析提交者的身份。
 *
 * 账号身份要求有有效会话，从账户资料读取昵称。
 * 访客身份允许登录用户选择：此时不关联账户，但仍然按访客走审核队列。
 */
export async function resolveCommentIdentity(
  event: H3Event,
  input: { identityMode: CommentAuthorKind, displayName?: string }
): Promise<CommentIdentity> {
  const session = await getUserSession(event) as AccountCookie
  const account = await readAccountSession(event, session)
  if (session.user?.id && !account) throw unauthorized('登录已过期，请重新登录')

  if (input.identityMode === 'ACCOUNT') {
    if (!account) throw unauthorized('请先登录后再评论')
    if (account.status !== 'ACTIVE') throw commentDisabled()

    return {
      kind: 'ACCOUNT',
      authorUserId: account.id,
      guestTokenHash: null,
      displayName: account.displayName || account.username,
      accountUsername: account.username,
      quotaUserId: account.id
    }
  }

  // 访客身份。被禁用的账户不能靠切访客身份绕过禁用。
  if (account && account.status !== 'ACTIVE') throw commentDisabled()

  const credential = ensureGuestCredential(event)
  const displayName = input.displayName
    ? assertUsableDisplayName(input.displayName)
    : credential.nickname

  return {
    kind: 'GUEST',
    authorUserId: null,
    guestTokenHash: hashGuestToken(credential.token),
    displayName,
    quotaUserId: account?.id ?? null
  }
}

/**
 * 只读地解析当前访问者，不签发任何凭证。
 * 公开列表用它算 canDelete，没有访客 Cookie 的访客不会因此拿到一个 Cookie。
 */
export async function resolveCommentViewer(event: H3Event): Promise<CommentViewer> {
  const user = await readAccountSession(event)

  return {
    userId: user?.status === 'ACTIVE' ? user.id : null,
    guestTokenHash: getGuestTokenHash(event)
  }
}

/** 取当前登录账户。库里没有对应记录时返回 null。 */
export async function resolveSessionAccount(event: H3Event): Promise<SessionAccount | null> {
  return loadSessionAccount(event)
}

async function loadSessionAccount(event: H3Event): Promise<SessionAccount | null> {
  return readAccountSession(event)
}
