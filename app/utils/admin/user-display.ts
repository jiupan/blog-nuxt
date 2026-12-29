import type { AdminUserAuditItem } from '~~/types/dto/user'

export function auditChange(log: AdminUserAuditItem) {
  const before = log.before as { role?: string, status?: string } | null
  const after = log.after as { role?: string, status?: string } | null
  if (before?.role && after?.role) return `${roleLabel(before.role)} → ${roleLabel(after.role)}`
  if (before?.status && after?.status) return `${statusLabel(before.status)} → ${statusLabel(after.status)}`
  return ''
}

export function roleLabel(value: string) {
  return value === 'ADMIN' ? '管理员' : '普通用户'
}
export function statusLabel(value: string) {
  return value === 'ACTIVE' ? '正常' : '已禁用'
}
export function auditLabel(value: string) {
  return (
    (
      {
        USER_CREATED: '创建用户',
        USER_ROLE_CHANGED: '修改角色',
        USER_STATUS_CHANGED: '修改状态',
        USER_PASSWORD_RESET: '重置密码',
        USER_RESET_SENT: '发送重置邮件',
        USER_INVITE_SENT: '发送账号邀请'
      } as Record<string, string>
    )[value] || value
  )
}
export function aiStatusLabel(value: string) {
  return ({ SUCCESS: '成功', FAILED: '失败', BLOCKED: '被拦截', PENDING: '待结算' } as Record<string, string>)[value] || value
}
export function formatDate(value?: string | Date | null) {
  return value ? new Date(value).toLocaleDateString('zh-CN') : '从未登录'
}
export function formatLastLogin(value?: string | Date | null) {
  return value
    ? new Date(value).toLocaleString('zh-CN', {
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false
      })
    : '尚未登录'
}
export function formatDateTime(value?: string | Date | null) {
  return value ? new Date(value).toLocaleString('zh-CN', { hour12: false }) : '从未登录'
}
export function formatNumber(value: number) {
  return new Intl.NumberFormat('zh-CN').format(value)
}
