import {
  getApiErrorRawMessage,
  getApiErrorStatus,
  isUniqueConstraintMessage,
  parseFirstZodIssue
} from '~/utils/api-error'

export function getSaveErrorMessage(error: unknown) {
  const rawMessage = getApiErrorRawMessage(error)
  const zodMessage = parseZodMessage(rawMessage)

  if (zodMessage) {
    return zodMessage
  }

  if (isUniqueConstraintMessage(rawMessage)) {
    return '文章别名已存在，请换一个别名后重试。'
  }

  if (rawMessage.includes('文章别名不能为空')) {
    return '文章别名不能为空。'
  }

  if (getApiErrorStatus(error) === 401) {
    return '登录状态已失效，请重新登录后再保存。'
  }

  return rawMessage || '保存时发生未知错误，请稍后重试。'
}

function parseZodMessage(message: string) {
  const firstIssue = parseFirstZodIssue(message)
  const field = firstIssue?.field

  if (field === 'title') {
    return '请先填写文章标题。'
  }

  if (field === 'content') {
    return '请先填写文章内容。'
  }

  if (field === 'slug') {
    return '文章别名不能为空。'
  }

  if (field === 'categoryId') {
    return '分类数据格式不正确，请重新选择分类。'
  }

  if (field === 'tagIds') {
    return '标签数据格式不正确，请重新选择标签。'
  }

  return firstIssue?.message ? `表单内容不完整：${firstIssue.message}` : ''
}
