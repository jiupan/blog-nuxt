import { beforeEach, expect, it, vi } from 'vitest'
import { runBlogQuestion } from '../server/services/rag/ask-workflow.service'
import { streamBlogAnswerFromResults } from '../server/services/rag/ask.service'

const { auth, settings, consume, ledger, search, generate, stream, log } = vi.hoisted(() => ({
  auth: vi.fn(), settings: vi.fn(), consume: vi.fn(), ledger: vi.fn(),
  search: vi.fn(), generate: vi.fn(), stream: vi.fn(), log: vi.fn()
}))
vi.mock('../server/utils/auth', () => ({ requireUser: auth }))
vi.mock('../server/utils/prisma', () => ({ prisma: { ragQueryLog: { create: log } } }))
vi.mock('../server/services/settings/settings.service', () => ({ getKnowledgeRuntimeSettings: settings }))
vi.mock('../server/services/security/rate-limit.service', () => ({
  consumeFixedWindow: consume, createFixedWindowStore: () => new Map(), getClientIp: () => '127.0.0.1'
}))
vi.mock('../server/services/ai/usage-ledger.service', () => ({ withUsageLedger: ledger }))
vi.mock('../server/services/rag/retrieval.service', () => ({ searchPostChunks: search }))
vi.mock('../server/services/ai/blog-answer.service', () => ({
  generateBlogAnswer: generate, generateBlogAnswerStream: stream
}))

const event = {} as never
const question = '这篇文章讲了什么？'
const config = {
  topK: 8, contextLimit: 4, dailyUserLimit: 10, ipHourlyLimit: 9, systemPrompt: 'prompt', noAnswerPrompt: '暂无相关内容'
}
const source = {
  sourceType: 'FILE' as const, knowledgeFileId: 2, title: '手册', slug: 'guide', headingPath: '章节',
  excerpt: '  内容   摘要 ', chunkId: 11, chunkIndex: 1, pageNumber: 3, score: 1
}

beforeEach(() => {
  vi.resetAllMocks()
  auth.mockResolvedValue({ id: 12, role: 'USER' })
  settings.mockResolvedValue(config)
  ledger.mockImplementation((_event, _identity, _feature, _limit, work) => work())
  log.mockResolvedValue({})
  search.mockResolvedValue([])
})

it('authenticates once, applies both limits and accounts for a question without matches', async () => {
  await expect(runBlogQuestion(event, question)).resolves.toEqual({
    answer: config.noAnswerPrompt, citations: [], relatedPosts: []
  })
  expect(auth).toHaveBeenCalledTimes(1)
  expect(settings).toHaveBeenCalledTimes(1)
  expect(consume.mock.calls.map(call => call[1])).toEqual(['user:12', 'ip:127.0.0.1'])
  expect(consume.mock.calls[1]?.[3]).toBe(9)
  expect(ledger).toHaveBeenCalledTimes(1)
  expect(ledger).toHaveBeenCalledWith(event, { userId: 12 }, 'ask-blog', 10, expect.any(Function))
  expect(search).toHaveBeenCalledWith({ query: question, includePrivateFiles: false, limit: 8 })
  expect(generate).not.toHaveBeenCalled()
  expect(log).toHaveBeenCalledWith({ data: expect.objectContaining({ userId: 12, status: 'NO_KNOWLEDGE', question }) })
})

it('uses the same file source for both modes and only exposes chunk references when streaming', async () => {
  auth.mockResolvedValue({ id: 12, role: 'ADMIN' })
  search.mockResolvedValue([source])
  generate.mockResolvedValue({ answer: '答案', citationIds: [1] })
  const result = await runBlogQuestion(event, question)
  expect(settings).toHaveBeenCalledTimes(1)
  expect(ledger.mock.calls[0]?.[3]).toBeNull()
  expect(search).toHaveBeenCalledWith({ query: question, includePrivateFiles: true, limit: 8 })
  expect(generate).toHaveBeenCalledWith(question, [{
    sourceId: 1, title: '手册', slug: 'guide', headingPath: '章节 / 第 3 页', excerpt: '内容 摘要'
  }], config.systemPrompt)
  expect(result.relatedPosts).toEqual([])
  expect(result.citations[0]).not.toHaveProperty('chunkId')
  expect(result.citations[0]).not.toHaveProperty('referenceId')
  expect(log).toHaveBeenCalledWith({ data: expect.objectContaining({ status: 'SUCCESS', citations: result.citations }) })
  stream.mockResolvedValue('答案[ref:1][ref:1][ref:99]')
  const streamed = await streamBlogAnswerFromResults(question, [source], config, { onDelta: vi.fn() })
  expect(stream.mock.calls[0]?.[1]).toEqual(generate.mock.calls[0]?.[1])
  expect(streamed.citations).toEqual([{ ...result.citations[0], chunkId: 11, referenceId: 1 }])
})

it('does not charge or log anonymous requests', async () => {
  auth.mockRejectedValue(new Error('login'))
  await expect(runBlogQuestion(event, question)).rejects.toThrow('login')
  expect(ledger).not.toHaveBeenCalled()
  expect(log).not.toHaveBeenCalled()
})

it('propagates generation failures even when writing the failure log fails', async () => {
  search.mockResolvedValue([source])
  generate.mockRejectedValue(new Error('generation'))
  log.mockRejectedValue(new Error('write'))
  await expect(runBlogQuestion(event, question)).rejects.toThrow('generation')
  expect(log).toHaveBeenCalledWith({ data: expect.objectContaining({ status: 'FAILED', question }) })
  expect(ledger).toHaveBeenCalledTimes(1)
})

it('records a quota rejection without invoking retrieval', async () => {
  ledger.mockRejectedValue(new Error('quota'))
  await expect(runBlogQuestion(event, question)).rejects.toThrow('quota')
  expect(search).not.toHaveBeenCalled()
  expect(log).toHaveBeenCalledWith({ data: expect.objectContaining({ status: 'FAILED' }) })
})
