import { z } from 'zod'
import type { ResumeDocument, ResumeSectionItem } from '../types/resume'
import { createResumeId } from './resume-defaults'
import {
  RESUME_MAX_ITEMS,
  RESUME_MAX_SECTIONS,
  resumeBasicSchema,
  resumeItemSchema,
  resumeLayoutSchema,
  resumeSectionSchema,
  resumeTitleSchema
} from '../../shared/resume'

export const PORTABLE_RESUME_FORMAT = 'blog-nuxt-resume'
export const PORTABLE_RESUME_VERSION = 1
export const PORTABLE_RESUME_MAX_BYTES = 2 * 1024 * 1024

// 旧导入文件允许省略文本和 ID，头像由当前简历提供。
const basic = resumeBasicSchema.shape
const portableBasicSchema = z.object({
  name: basic.name.default(''),
  birth: basic.birth.default(''),
  gender: basic.gender.default(''),
  politicalStatus: basic.politicalStatus.default(''),
  hometown: basic.hometown.default(''),
  phone: basic.phone.default(''),
  email: basic.email.default('')
})

const item = resumeItemSchema.shape
const portableSectionItemSchema = resumeItemSchema.extend({
  id: item.id.optional(),
  range: item.range.default(''),
  heading: item.heading.default(''),
  secondary: item.secondary.default(''),
  tag: item.tag.default(''),
  intro: item.intro.default(''),
  stack: item.stack.default(''),
  bullets: item.bullets.default('')
})

const portableSectionSchema = resumeSectionSchema.extend({
  id: resumeSectionSchema.shape.id.optional(),
  items: z.array(portableSectionItemSchema).max(RESUME_MAX_ITEMS).optional().default([])
})

const portableResumeSchema = z.object({
  format: z.literal(PORTABLE_RESUME_FORMAT),
  version: z.literal(PORTABLE_RESUME_VERSION),
  title: resumeTitleSchema,
  content: z.object({
    basic: portableBasicSchema,
    sections: z.array(portableSectionSchema).max(RESUME_MAX_SECTIONS)
  }),
  layout: resumeLayoutSchema
})

export type PortableResumeFile = z.infer<typeof portableResumeSchema>

function uniqueId(candidate: string | undefined, usedIds: Set<string>) {
  let id = candidate
  while (!id || usedIds.has(id)) id = createResumeId()
  usedIds.add(id)
  return id
}

export function createPortableResume(resume: ResumeDocument): PortableResumeFile {
  const { avatar: _avatar, ...basic } = resume.content.basic

  return {
    format: PORTABLE_RESUME_FORMAT,
    version: PORTABLE_RESUME_VERSION,
    title: resume.title,
    content: {
      basic,
      sections: resume.content.sections.map(section => ({
        id: section.id,
        title: section.title,
        type: section.type,
        ...(section.sharedStack !== undefined ? { sharedStack: section.sharedStack } : {}),
        ...(section.presentation ? { presentation: {
          blocks: section.presentation.blocks.map(block => ({ ...block })),
          ...(section.presentation.projectBlocks ? { projectBlocks: section.presentation.projectBlocks.map(block => ({ ...block })) } : {})
        } } : {}),
        items: section.items.map(item => ({ ...item }))
      }))
    },
    layout: { ...resume.layout }
  }
}

export function parsePortableResume(value: unknown, avatar = ''): ResumeDocument {
  const result = portableResumeSchema.safeParse(value)
  if (!result.success) {
    const issue = result.error.issues[0]
    const path = issue?.path.length ? `${issue.path.join('.')}：` : ''
    throw new Error(`${path}${issue?.message || '文件内容不符合简历格式'}`)
  }

  const sectionIds = new Set<string>()
  const itemIds = new Set<string>()

  return {
    title: result.data.title,
    content: {
      basic: {
        ...result.data.content.basic,
        avatar
      },
      sections: result.data.content.sections.map(section => ({
        id: uniqueId(section.id, sectionIds),
        title: section.title,
        type: section.type,
        ...(section.sharedStack !== undefined ? { sharedStack: section.sharedStack } : {}),
        ...(section.presentation ? { presentation: section.presentation } : {}),
        items: section.items.map((item): ResumeSectionItem => ({
          ...item,
          id: uniqueId(item.id, itemIds)
        }))
      }))
    },
    layout: { ...result.data.layout }
  }
}
