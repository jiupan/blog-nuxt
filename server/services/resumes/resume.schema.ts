import { z } from 'zod'
import {
  RESUME_MAX_SECTIONS,
  resumeBasicSchema,
  resumeLayoutSchema,
  resumeSectionSchema,
  resumeTitleSchema
} from '../../../shared/resume'

export const saveResumeSchema = z.object({
  title: resumeTitleSchema,
  content: z.object({
    basic: resumeBasicSchema.extend({ avatar: z.string().max(14_000_000) }),
    sections: z.array(resumeSectionSchema).max(RESUME_MAX_SECTIONS)
  }),
  layout: resumeLayoutSchema
})

export type SaveResumeInput = z.infer<typeof saveResumeSchema>
