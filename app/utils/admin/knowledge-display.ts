export function number(value: number) {
  return new Intl.NumberFormat('zh-CN').format(value)
}
export function formatTime(value: string) {
  return new Date(value).toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  })
}
export function documentStatusLabel(value: string) {
  return (
    (
      {
        PENDING: '待同步',
        SYNCING: '同步中',
        SYNCED: '已同步',
        STALE: '需要更新',
        FAILED: '同步失败',
        DISABLED: '未启用'
      } as Record<string, string>
    )[value] || value
  )
}
export function jobStatusLabel(value: string) {
  return (
    (
      {
        PENDING: '等待中',
        RUNNING: '执行中',
        COMPLETED: '已完成',
        PARTIAL_FAILED: '部分失败',
        FAILED: '失败',
        SUCCESS: '成功',
        NO_KNOWLEDGE: '无知识'
      } as Record<string, string>
    )[value] || value
  )
}
export function queryStatusLabel(value: string) {
  return (
    ({ SUCCESS: '成功', NO_KNOWLEDGE: '无知识', FAILED: '失败' } as Record<string, string>)[value] || value
  )
}
export function jobTypeLabel(value: string) {
  return (
    (
      {
        SINGLE_POST: '单文章同步',
        BATCH_SYNC: '批量同步',
        FULL_REBUILD: '全量重建',
        REMOVE_STALE: '清理失效数据',
        FILE_SYNC: '文件同步'
      } as Record<string, string>
    )[value] || value
  )
}
export function statusTone(value: string) {
  return (
    (
      {
        SYNCED: 'is-success',
        COMPLETED: 'is-success',
        SUCCESS: 'is-success',
        SYNCING: 'is-info',
        RUNNING: 'is-info',
        PENDING: 'is-warning',
        STALE: 'is-warning',
        PARTIAL_FAILED: 'is-warning',
        FAILED: 'is-error',
        DISABLED: 'is-muted',
        NO_KNOWLEDGE: 'is-muted'
      } as Record<string, string>
    )[value] || 'is-muted'
  )
}
export function formatBytes(value: number) {
  if (value < 1024) return `${value} B`
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`
  return `${(value / 1024 / 1024).toFixed(1)} MB`
}
export function fileIcon(extension: string) {
  return (
    (
      {
        pdf: 'i-lucide-file-text',
        docx: 'i-lucide-file-type-2',
        md: 'i-lucide-file-code-2',
        txt: 'i-lucide-file-text'
      } as Record<string, string>
    )[extension] || 'i-lucide-file'
  )
}
