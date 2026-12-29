export const relationTypes = ['PREREQUISITE', 'EXTENSION', 'SAME_TOPIC', 'PRACTICE', 'BACKGROUND'] as const
export const relationSources = ['AI', 'MANUAL'] as const

export type PostRelationType = typeof relationTypes[number]
export type PostRelationSource = typeof relationSources[number]

export const relationLabels: Record<PostRelationType, string> = {
  PREREQUISITE: '前置阅读',
  EXTENSION: '延伸阅读',
  SAME_TOPIC: '同主题',
  PRACTICE: '实战补充',
  BACKGROUND: '背景知识'
}
