import type { PostRelationSource, PostRelationType } from '../../shared/post-relations'
import type { PaginationPayload } from '../api'
import type { TaxonomySummary } from './taxonomy'
import type { KnowledgeStatus } from './knowledge'

export type PostStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED'

export type PostSummary = {
  id: number
  title: string
  slug: string
  summary?: string | null
  content?: string
  cover?: string | null
  status?: PostStatus
  viewCount?: number | null
  categoryId?: number | null
  category?: TaxonomySummary | null
  tags?: TaxonomySummary[]
  tagIds?: number[]
  seoTitle?: string | null
  seoDescription?: string | null
  isPinned?: boolean
  pinnedAt?: string | Date | null
  createdAt?: string | Date
  updatedAt?: string | Date
  publishedAt?: string | Date | null
}

export type PublicPostCard = Pick<PostSummary,
  'id' | 'title' | 'slug' | 'cover' | 'summary' | 'publishedAt' | 'createdAt' |
  'isPinned' | 'pinnedAt' | 'viewCount' | 'categoryId' | 'category' | 'tags'>

export type PublicPostListPayload = PaginationPayload<PublicPostCard>

export type HomeHeroPost = Pick<PostSummary, 'id' | 'slug' | 'title' | 'cover' | 'isPinned'>
export type HomeHeroPayload = {
  fallbackCover?: string
  slides: Array<HomeHeroPost & { color: string }>
  recent: Array<HomeHeroPost & { publishedAt?: PostSummary['publishedAt'], category?: { name: string } | null }>
  configured: boolean
}

export type FooterReadingPost = Pick<PostSummary, 'id' | 'slug' | 'title'>

export type FooterReadingPayload = {
  featured: FooterReadingPost | null
  recent: FooterReadingPost[]
}

export type PublicArchivePayload = PaginationPayload<PublicPostCard> & {
  years: number[]
}

export type AdminPostListItem = PostSummary & {
  content: string
  status: PostStatus
  tags: TaxonomySummary[]
  createdAt: string | Date
  updatedAt: string | Date
  knowledgeDocument?: {
    enabled: boolean
    status: KnowledgeStatus
    chunkCount: number
    lastIndexedAt?: string | Date | null
  } | null
}

export type AdminPostListPayload = PaginationPayload<AdminPostListItem>

export type AdminPostOverview = {
  total: number
  published: number
  drafts: number
  archived: number
  views: number
}

export type { PostRelationSource, PostRelationType } from '../../shared/post-relations'

export type PostRelationItem = {
  relatedPostId: number
  title: string
  slug: string
  type: PostRelationType
  reason: string
  source: PostRelationSource
}
