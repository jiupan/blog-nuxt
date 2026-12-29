import { z } from 'zod'

const iconSchema = z
  .string()
  .regex(/^i-lucide-[a-z0-9-]+$/)
  .optional()
  .or(z.literal(''))

export const createCategorySchema = z.object({
  name: z.string().min(1),
  slug: z.string().optional(),
  icon: iconSchema,
  isFeatured: z.boolean().optional()
})

export const updateCategorySchema = createCategorySchema.extend({
  slug: z.string().min(1)
})

export const createTagSchema = z.object({
  name: z.string().min(1),
  slug: z.string().optional()
})

export const updateTagSchema = createTagSchema.extend({
  slug: z.string().min(1)
})

export const listAdminTagsSchema = z.object({
  search: z.string().trim().max(80).default(''),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(10).max(100).default(40)
})

export type CreateCategoryInput = z.infer<typeof createCategorySchema>

export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>

export type CreateTagInput = z.infer<typeof createTagSchema>

export type UpdateTagInput = z.infer<typeof updateTagSchema>

export type ListAdminTagsInput = z.infer<typeof listAdminTagsSchema>
