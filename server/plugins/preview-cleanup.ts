import { cleanupPreviews } from '~~/server/services/media/preview-cleanup'

export default defineNitroPlugin((nitroApp) => {
  if (import.meta.dev || import.meta.prerender) return
  const { uploadDir } = useRuntimeConfig()
  let closed = false
  async function run() {
    try {
      const count = await cleanupPreviews(uploadDir)
      if (count) console.info('[previews] 已清理缓存文件', count)
    } catch {
      console.warn('[previews] 清理未完成，请检查缓存目录权限')
    }
    if (!closed) timer = setTimeout(run, 86400000).unref()
  }
  let timer = setTimeout(run, 60000).unref()
  nitroApp.hooks.hook('close', () => {
    closed = true
    clearTimeout(timer)
  })
})
