import { z } from 'zod'

export const aiPostIdSchema = z.object({
  postId: z.coerce.number().int().positive()
})

export const editorPostSchema = z.object({
  title: z.string().min(1),
  summary: z.string().optional().nullable(),
  content: z.string().min(1),
  categoryId: z.number().int().optional().nullable(),
  tagIds: z.array(z.number().int()).default([])
})

export const editorSeoSchema = editorPostSchema.extend({
  seoTitle: z.string().optional().nullable(),
  seoDescription: z.string().optional().nullable()
})

// 关联推荐对分类和标签 ID 额外要求正整数。
export const editorRecommendationSchema = z.object({
  postId: z.number().int().positive().optional(),
  ...editorPostSchema.pick({ title: true, summary: true, content: true }).shape,
  categoryId: z.number().int().positive().optional().nullable(),
  tagIds: z.array(z.number().int().positive()).default([])
})

export type EditorPostInput = z.infer<typeof editorPostSchema>
export type EditorSeoInput = z.infer<typeof editorSeoSchema>
