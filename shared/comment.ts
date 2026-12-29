export const COMMENT_BODY_MAX_LENGTH = 2000
export const COMMENT_NAME_MIN_LENGTH = 2
export const COMMENT_NAME_MAX_LENGTH = 24

/** 按 Unicode 码点计数，避免将一个表情的代理对计为两个字符。 */
export function countCommentCodePoints(value: string) {
  return Array.from(value || '').length
}
