import { z } from 'zod'

export const menuLocations = ['PRIMARY', 'FOOTER', 'MOBILE', 'CUSTOM'] as const

export const menuItemTypes = ['CUSTOM', 'POST', 'CATEGORY', 'TAG', 'PAGE', 'ARCHIVE', 'HOME'] as const

export const menuItemInputSchema = z.object({
  id: z.number().int().optional().nullable(),
  parentId: z.number().int().optional().nullable(),
  title: z.string().min(1),
  url: z.string().optional().nullable(),
  type: z.enum(menuItemTypes).default('CUSTOM'),
  targetId: z.number().int().positive().optional().nullable(),
  targetSlug: z.string().optional().nullable(),
  targetBlank: z.boolean().default(false),
  badge: z.string().optional().nullable(),
  icon: z.string().optional().nullable(),
  sort: z.number().int().default(0),
  isVisible: z.boolean().default(true)
})

export const menuInputSchema = z.object({
  id: z.number().int().optional().nullable(),
  name: z.string().min(1),
  slug: z.string().optional().nullable(),
  description: z.string().optional().nullable(),
  location: z.enum(menuLocations).default('CUSTOM'),
  isActive: z.boolean().default(true),
  items: z.array(menuItemInputSchema).default([])
})

export const menusInputSchema = z.array(menuInputSchema)

export type MenuInput = z.infer<typeof menuInputSchema>

export type MenuItemInput = z.infer<typeof menuItemInputSchema>

export type MenuLocationInput = typeof menuLocations[number]
