import { createHash, randomBytes } from 'node:crypto'
import type { H3Event } from 'h3'
import { getCookie, setCookie } from 'h3'
import { RESERVED_DISPLAY_NAMES, normalizeDisplayName, reservedKey, generateAnonymousNickname } from './comment-display-name'

/**
 * 访客凭证 Cookie。
 *
 * 生产环境用 __Host- 前缀：浏览器只接受 Secure + Path=/ + 无 Domain 的形式，
 * 页面 JS 读不到，避免 XSS 直接偷走凭证。非生产环境没有 Secure 要求，用普通名字。
 */
export const GUEST_COOKIE_NAME = process.env.NODE_ENV === 'production' ? '__Host-blog-comment' : 'blog-comment'

const GUEST_COOKIE_MAX_AGE = 60 * 60 * 24 * 180

const GUEST_COOKIE_VERSION = 'v1'

/** randomBytes(32) 的 base64url 长度固定为 43。 */
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/

export type GuestCredential = {
  token: string
  nickname: string
}

/** 取当前访客凭证摘要，没有凭证时返回 null。用于自助删除时校验归属。 */
export function getGuestTokenHash(event: H3Event): string | null {
  const parsed = parseGuestCookie(getCookie(event, GUEST_COOKIE_NAME))
  return parsed ? hashGuestToken(parsed.token) : null
}

/** 访客凭证摘要。库里只存这个，不存明文 token。 */
export function hashGuestToken(token: string): string {
  return createHash('sha256').update(`comment-guest:${token}`).digest('hex')
}

/**
 * 读取访客凭证，没有就现场签发一个。
 * token 与匿名昵称一起存在 Cookie 里，保证同一浏览器多次发言显示同一个昵称。
 */
export function ensureGuestCredential(event: H3Event): GuestCredential {
  const parsed = parseGuestCookie(getCookie(event, GUEST_COOKIE_NAME))
  const token = parsed?.token ?? randomBytes(32).toString('base64url')
  const nickname = parsed?.nickname ?? generateAnonymousNickname()

  if (!parsed?.nickname) {
    writeGuestCredential(event, { token, nickname })
  }

  return { token, nickname }
}

function parseGuestCookie(raw: string | undefined): { token: string, nickname: string | null } | null {
  if (!raw) return null

  const parts = raw.split('.')
  if (parts.length !== 3 || parts[0] !== GUEST_COOKIE_VERSION) return null

  const token = parts[1] ?? ''
  if (!TOKEN_PATTERN.test(token)) return null

  return { token, nickname: decodeNickname(parts[2] ?? '') }
}

function decodeNickname(value: string): string | null {
  if (!value) return null

  try {
    const decoded = normalizeDisplayName(Buffer.from(value, 'base64url').toString('utf8'))
    if (decoded.length === 0) return null
    if (RESERVED_DISPLAY_NAMES.has(reservedKey(decoded))) return null
    return decoded
  } catch {
    return null
  }
}

function writeGuestCredential(event: H3Event, credential: GuestCredential) {
  setCookie(event, GUEST_COOKIE_NAME, serializeGuestCookie(credential), {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: GUEST_COOKIE_MAX_AGE
  })
}

function serializeGuestCookie(credential: GuestCredential): string {
  const nickname = Buffer.from(credential.nickname, 'utf8').toString('base64url')
  return `${GUEST_COOKIE_VERSION}.${credential.token}.${nickname}`
}
