import { expect, it } from 'vitest'
import { markdownToPlainText } from '../server/utils/markdown-text'

it('keeps inline code and link text but removes fenced code, markup and image URLs', () => {
  const markdown = [
    '# 标题', '***正文*** <b>加粗</b> [链接](https://example.com)',
    '![alt](/image.png) `inline`', '```ts', 'const x = 1', '```'
  ].join('\n')
  expect(markdownToPlainText(markdown)).toBe('标题 正文 加粗 链接 inline')
})
