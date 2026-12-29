export async function consumeArticleChatStream(
  body: ReadableStream<Uint8Array>,
  handlers: Record<'meta' | 'delta' | 'done' | 'error', (data: unknown) => void>
) {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  while (true) {
    const { done, value } = await reader.read()
    buffer += decoder.decode(value, { stream: !done })
    const events = buffer.split(/\r?\n\r?\n/)
    buffer = events.pop() || ''
    for (const block of events) {
      const eventName = block.match(/^event:\s*(.+)$/m)?.[1]?.trim() as keyof typeof handlers | undefined
      const dataText = block.match(/^data:\s*(.+)$/m)?.[1]
      if (eventName && dataText && handlers[eventName]) handlers[eventName](JSON.parse(dataText))
    }
    if (done) break
  }
}

export async function readStreamHttpError(response: Response) {
  const payload = await response.json().catch(() => null) as { statusMessage?: string, message?: string, data?: { message?: string } } | null
  return payload?.data?.message || payload?.statusMessage || payload?.message || '无法建立流式连接'
}

export function getArticleChatError(error: unknown) {
  const candidate = error as { data?: { statusMessage?: string, message?: string, data?: { message?: string } }, statusMessage?: string }
  return candidate.data?.data?.message || candidate.data?.statusMessage || candidate.data?.message || candidate.statusMessage || '回答生成失败，请稍后重试'
}
