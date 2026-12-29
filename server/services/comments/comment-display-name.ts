import { randomInt } from 'node:crypto'
import { validationError } from '../../utils/api-error'

/**
 * 保留昵称。访客不能用这些名字冒充站方或管理员。
 * 判定时忽略大小写与所有空白，所以 "Admin" 和 "ad min" 都会被拦下。
 */
export const RESERVED_DISPLAY_NAMES = new Set([
  '博主',
  '管理员',
  '站长',
  '作者',
  '官方',
  '客服',
  'admin',
  'administrator',
  'blogger',
  'owner',
  'root',
  'moderator'
])

/**
 * 控制字符与格式字符（零宽、双向文本控制符、BOM 等）。
 * \p{Cc} 覆盖控制字符，\p{Cf} 覆盖 U+200B-200F、U+202A-202E、U+2060-2064、U+2066-2069、U+FEFF。
 */
const INVISIBLE_PATTERN = /[\p{Cc}\p{Cf}]/gu

/** 全角字母数字转半角，用于保留名比对。 */
const FULLWIDTH_PATTERN = /[！-～]/gu

/** 昵称合法性校验。保留名与纯符号名都拒绝。 */
export function assertUsableDisplayName(value: string, allowReserved = false): string {
  const normalized = normalizeDisplayName(value)
  if (normalized.length === 0) {
    throw validationError('昵称不可用，请更换一个')
  }
  if (!allowReserved && RESERVED_DISPLAY_NAMES.has(reservedKey(normalized))) {
    throw validationError('昵称不可用，请更换一个')
  }
  return normalized
}

/** 去掉控制字符与零宽字符，空白折叠成单个半角空格。 */
export function normalizeDisplayName(value: string): string {
  return value
    .replace(INVISIBLE_PATTERN, '')
    .replace(/\s+/g, ' ')
    .trim()
}

/** 保留名比对键：忽略大小写、空白与常见同形字符。 */
export function reservedKey(value: string): string {
  return value
    .replace(/\s+/g, '')
    .toLowerCase()
    .replace(FULLWIDTH_PATTERN, char => String.fromCharCode(char.charCodeAt(0) - 0xfee0))
}

export function generateAnonymousNickname(): string {
  return `访客${randomInt(1000, 9999)}`
}
