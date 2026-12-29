import type { SeoCheckResult } from '~~/types/dto/ai'

export type { SummaryResult as PostSummaryResult, WritingAssistantResult } from '~~/types/dto/ai'
export type {
  AiBlogAnswerOutput as BlogAnswerResult,
  AiRelatedPostsOutput as RelatedPostsResult,
  AiSeoMetaOutput as SeoMetaResult
} from './schemas'

export type AiPostInput = {
  title: string
  summary?: string | null
  content: string
  category?: {
    name: string
  } | null
  tags?: Array<{
    name: string
  }>
}

export type WritingAssistantOption = {
  id: number
  name: string
}

export type SeoCheckAdviceResult = SeoCheckResult['advice']

export type BlogAnswerSource = {
  sourceId: number
  title: string
  slug: string
  headingPath?: string | null
  excerpt: string
}
