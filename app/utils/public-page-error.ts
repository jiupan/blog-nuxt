import { createError } from '#app'

export function publicPageError(
  error: { statusCode?: number, status?: number } | null | undefined,
  missingMessage = '页面不存在'
) {
  const status = error?.statusCode ?? error?.status
  const statusCode = status && status >= 400 && status < 600 ? status : 500
  if (import.meta.server) useResponseHeader('Cache-Control').value = 'no-store'
  return createError({
    statusCode,
    message: statusCode === 404 ? missingMessage : '页面暂时无法访问，请稍后再试'
  })
}
