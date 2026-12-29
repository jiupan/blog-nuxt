import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { sendArticleChatMessage, streamArticleChatMessage } from '../server/services/article-chat/article-chat.service'

const { db, prepare, ledger, search, answer, stream } = vi.hoisted(() => ({
  db: {
    post: { findFirst: vi.fn() },
    articleChatConversation: { findFirst: vi.fn(), update: vi.fn() },
    articleChatMessage: { findMany: vi.fn(), create: vi.fn() }
  },
  prepare: vi.fn(), ledger: vi.fn(), search: vi.fn(), answer: vi.fn(), stream: vi.fn()
}))
vi.mock('../server/utils/prisma', () => ({ prisma: db }))
vi.mock('../server/services/article-chat/article-chat-turn', () => ({ prepareArticleChatTurn: prepare }))
vi.mock('../server/services/security/account-session.service', () => ({
  readAccountSession: async () => ({ id: 7, status: 'ACTIVE' })
}))
vi.mock('../server/services/security/rate-limit.service', () => ({
  createFixedWindowStore: vi.fn(), consumeFixedWindow: vi.fn(), getClientIp: () => 'local'
}))
vi.mock('../server/services/ai/usage-ledger.service', () => ({ articleChatFeature: 'article-chat', withUsageLedger: ledger }))
vi.mock('../server/services/rag/retrieval.service', () => ({ searchPostChunks: search }))
vi.mock('../server/services/rag/ask.service', () => ({ answerBlogFromResults: answer, streamBlogAnswerFromResults: stream }))
vi.mock('../server/services/settings/settings.service', () => ({
  getKnowledgeRuntimeSettings: async () => ({ dailyUserLimit: 10, topK: 4 })
}))

const input = { message: '示例问题', conversationId: 5, retryMessageId: 20 }
const event = {} as never
const send = (streaming: boolean, onMeta = vi.fn()) => streaming
  ? streamArticleChatMessage(event, 'post', input, { onMeta, onDelta: vi.fn() })
  : sendArticleChatMessage(event, 'post', input)

beforeEach(() => {
  vi.resetAllMocks()
  vi.stubGlobal('getUserSession', async () => ({ user: { id: 7 } }))
  ledger.mockImplementation((_event, _identity, _feature, _limit, work) => work())
  db.post.findFirst.mockResolvedValue({ id: 3 })
  db.articleChatConversation.findFirst.mockResolvedValue({ id: 5 })
  db.articleChatMessage.findMany.mockResolvedValue([])
  db.articleChatMessage.create.mockImplementation(async ({ data }) => ({ ...data, id: 21 }))
  prepare.mockResolvedValue({ role: 'USER', content: input.message, id: 20 })
  search.mockResolvedValue([])
  for (const generate of [stream, answer]) generate.mockResolvedValue({ answer: '回答', citations: [] })
})
afterEach(() => vi.unstubAllGlobals())

it.each([false, true])('checks ownership, retry window and one usage reservation (streaming=%s)', async streaming => {
  const meta = vi.fn()
  const result = await send(streaming, meta)
  expect(ledger).toHaveBeenCalledTimes(1)
  expect(ledger).toHaveBeenCalledWith(event, { userId: 7 }, 'article-chat', 10, expect.any(Function))
  expect(db.articleChatConversation.findFirst).toHaveBeenCalledWith({
    where: { id: 5, status: 'ACTIVE', postId: 3, userId: 7 }
  })
  expect(db.articleChatMessage.findMany).toHaveBeenCalledWith(expect.objectContaining({
    where: { conversationId: 5, status: 'COMPLETED', id: { lt: 20 } }, take: 6
  }))
  expect(search).toHaveBeenCalledWith(expect.objectContaining({ postId: 3, limit: 4 }))
  expect(meta).toHaveBeenCalledTimes(streaming ? 1 : 0)
  expect(result).toHaveProperty('assistantMessage.content', '回答')
  expect('userMessage' in result).toBe(!streaming)
  expect(db.articleChatMessage.create).toHaveBeenCalledTimes(1)
})

it.each([false, true])('does not create a turn for an unowned conversation (streaming=%s)', async streaming => {
  db.articleChatConversation.findFirst.mockResolvedValue(null)
  await expect(send(streaming)).rejects.toMatchObject({ statusCode: 404 })
  expect(prepare).not.toHaveBeenCalled()
  expect(search).not.toHaveBeenCalled()
})

it.each([false, true])('preserves the existing failure history policy (streaming=%s)', async streaming => {
  search.mockRejectedValueOnce(new Error('unavailable'))
  await expect(send(streaming)).rejects.toThrow('unavailable')
  expect(db.articleChatMessage.create).toHaveBeenCalledTimes(streaming ? 0 : 1)
  if (!streaming) expect(db.articleChatMessage.create.mock.calls[0]?.[0].data.status).toBe('FAILED')
  expect(db.articleChatConversation.update).not.toHaveBeenCalled()
})
