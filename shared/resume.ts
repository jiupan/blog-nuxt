import { z } from 'zod'

export const RESUME_MAX_SECTIONS = 30
export const RESUME_MAX_ITEMS = 30
export const resumeTitleSchema = z.string().trim().min(1, '简历名称不能为空').max(150)

const blockSchema = z.object({
  key: z.enum(['heading', 'secondary', 'intro', 'stack', 'bullets']),
  visible: z.boolean(),
  label: z.string().max(100),
  style: z.enum(['tags', 'text']).optional()
})
const blocksSchema = z.array(blockSchema).max(5).refine(
  blocks => new Set(blocks.map(block => block.key)).size === blocks.length,
  '内容块不能重复'
)

export const resumeSectionPresentationSchema = z.object({
  blocks: blocksSchema,
  projectBlocks: blocksSchema.optional()
})

export const resumeBasicSchema = z.object({
  name: z.string().max(100),
  birth: z.string().max(50),
  gender: z.string().max(30),
  politicalStatus: z.string().max(50),
  hometown: z.string().max(100),
  phone: z.string().max(50),
  email: z.string().max(200)
})

export const resumeItemSchema = z.object({
  id: z.string().min(1).max(100),
  range: z.string().max(100),
  heading: z.string().max(300),
  badge: z.string().max(100).optional().default(''),
  direction: z.string().max(500).optional().default(''),
  secondary: z.string().max(500),
  tag: z.string().max(200),
  projectRole: z.string().max(200).optional().default(''),
  intro: z.string().max(5000),
  stack: z.string().max(3000),
  bullets: z.string().max(15000)
})

export const resumeSectionSchema = z.object({
  id: z.string().min(1).max(100),
  title: z.string().trim().min(1, '栏目名称不能为空').max(100),
  type: z.enum(['education', 'skills', 'project', 'experience', 'research', 'campus']),
  items: z.array(resumeItemSchema).max(RESUME_MAX_ITEMS),
  sharedStack: z.string().max(100_000).optional(),
  presentation: resumeSectionPresentationSchema.optional()
})

export const resumeLayoutSchema = z.object({
  template: z.enum(['classic', 'modern']).optional().default('classic'),
  sectionGap: z.number().min(0).max(12),
  lineHeight: z.number().min(1).max(2.2),
  pageMargin: z.number().min(3).max(24),
  verticalMargin: z.number().min(3).max(24).optional(),
  fontSize: z.number().min(7).max(16)
}).transform(layout => ({
  ...layout,
  verticalMargin: layout.verticalMargin ?? layout.pageMargin
}))
