import { expect, it } from 'vitest'
import { getApiErrorMessage, parseFirstZodIssue } from '../app/utils/api-error'

it('reads the first issue for the field-specific and generic messages', () => {
  const message = JSON.stringify([{ path: ['tagIds', 0], message: '标签无效' }, { message: '内容为空' }])
  expect(parseFirstZodIssue(message)).toEqual({ field: 'tagIds', message: '标签无效' })
  expect(getApiErrorMessage({ data: { data: { message } } })).toBe('标签无效')
})

it('leaves ordinary and malformed error messages intact', () => {
  for (const message of ['请求失败', '[invalid', '[]', '[null]', '[{"message":42}]']) {
    expect(getApiErrorMessage({ message })).toBe(message)
  }
  expect(parseFirstZodIssue(undefined)).toBeUndefined()
})
