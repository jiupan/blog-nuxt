import type { z } from 'zod'
import type {
  resumeBasicSchema,
  resumeItemSchema,
  resumeLayoutSchema,
  resumeSectionPresentationSchema,
  resumeSectionSchema
} from '../../shared/resume'

export type ResumeBasic = z.output<typeof resumeBasicSchema> & { avatar: string }
export type ResumeSectionItem = z.output<typeof resumeItemSchema>
export type ResumeSection = z.output<typeof resumeSectionSchema>
export type ResumeSectionType = ResumeSection['type']
export type ResumeSectionPresentation = z.output<typeof resumeSectionPresentationSchema>
export type ResumeBlockConfig = ResumeSectionPresentation['blocks'][number]
export type ResumeBlockKey = ResumeBlockConfig['key']
export type ResumeLayout = z.output<typeof resumeLayoutSchema>
export type ResumeTemplate = ResumeLayout['template']

export type ResumeContent = {
  basic: ResumeBasic
  sections: ResumeSection[]
}

export type ResumeDocument = {
  title: string
  content: ResumeContent
  layout: ResumeLayout
}

export type ResumeLibraryItem = {
  id: number
  title: string
  updatedAt: string
}
