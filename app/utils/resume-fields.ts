import type { Component } from 'vue'
import type { ResumeSectionItem, ResumeSectionType, ResumeTemplate } from '~/types/resume'
import {
  BriefcaseBusiness as BriefcaseBusinessIcon,
  FlaskConical as FlaskConicalIcon,
  FolderKanban as FolderKanbanIcon,
  GraduationCap as GraduationCapIcon,
  Sparkles as SparklesIcon,
  Users as UsersIcon
} from '@lucide/vue'

type EditableSectionItemKey = Exclude<keyof ResumeSectionItem, 'id'>
type SectionField = {
  key: EditableSectionItemKey
  label: string
  placeholder: string
  wide?: boolean
  textarea?: boolean
  rich?: boolean
}
type SectionTypeOption = {
  type: ResumeSectionType
  title: string
  description: string
  icon: Component
}

export const sectionTypeOptions: SectionTypeOption[] = [
  { type: 'education', title: '教育背景', description: '院校、学历与成绩课程', icon: GraduationCapIcon },
  { type: 'skills', title: '技能特长', description: '按行填写技能与能力', icon: SparklesIcon },
  { type: 'project', title: '项目经验', description: '项目介绍、技术栈与成果', icon: FolderKanbanIcon },
  { type: 'experience', title: '实习 / 工作经历', description: '公司、职位与工作内容', icon: BriefcaseBusinessIcon },
  { type: 'research', title: '科研经历', description: '课题、论文与研究成果', icon: FlaskConicalIcon },
  { type: 'campus', title: '校园经历', description: '组织、角色与活动成果', icon: UsersIcon }
]
export const resumeTemplateOptions: Array<{ value: ResumeTemplate, label: string }> = [
  { value: 'classic', label: '经典模板' },
  { value: 'modern', label: '新模板' }
]

const sectionFieldMap: Record<ResumeSectionType, SectionField[]> = {
  education: [
    { key: 'range', label: '就读时间', placeholder: '2022-09 ~ 2025-06' },
    { key: 'heading', label: '院校名称', placeholder: '学校名称' },
    { key: 'badge', label: '院校标签', placeholder: '双一流 211' },
    { key: 'tag', label: '专业与学历', placeholder: '软件工程（硕士）' },
    { key: 'direction', label: '研究方向', placeholder: '研究方向：计算机视觉', wide: true },
    { key: 'intro', label: '成绩、课程与荣誉', placeholder: 'GPA、排名、主修课程、奖学金等', wide: true, textarea: true, rich: true }
  ],
  skills: [
    { key: 'bullets', label: '技能描述（每行一项）', placeholder: '编程语言：熟悉 Java、TypeScript\n工程实践：熟悉 Git、Docker、Linux', wide: true, textarea: true, rich: true }
  ],
  project: [
    { key: 'range', label: '项目时间', placeholder: '2024-08 ~ 2025-03' },
    { key: 'heading', label: '项目名称', placeholder: '项目名称' },
    { key: 'tag', label: '项目角色', placeholder: '后端开发 / 项目负责人' },
    { key: 'intro', label: '项目描述', placeholder: '项目背景、目标和主要能力', wide: true, textarea: true, rich: true },
    { key: 'bullets', label: '项目成果（每行一项）', placeholder: '描述你的工作、解决的问题和量化结果', wide: true, textarea: true, rich: true }
  ],
  experience: [],
  research: [
    { key: 'range', label: '研究时间', placeholder: '2023-09 ~ 至今' },
    { key: 'heading', label: '课题 / 论文名称', placeholder: '研究课题或论文名称' },
    { key: 'tag', label: '角色 / 状态', placeholder: '第一作者 / 在投' },
    { key: 'intro', label: '研究概述', placeholder: '研究问题、思路与个人贡献', wide: true, textarea: true, rich: true },
    { key: 'stack', label: '方法与工具', placeholder: 'Python、PyTorch、CUDA...', wide: true },
    { key: 'bullets', label: '研究成果（每行一项）', placeholder: '论文、专利、指标或阶段性成果', wide: true, textarea: true, rich: true }
  ],
  campus: [
    { key: 'range', label: '参与时间', placeholder: '2020-09 ~ 2021-09' },
    { key: 'heading', label: '活动 / 组织', placeholder: '社团、学生组织或活动名称' },
    { key: 'tag', label: '担任角色', placeholder: '负责人 / 组长' },
    { key: 'bullets', label: '经历与成果（每行一项）', placeholder: '组织的活动、承担的职责和取得的成果', wide: true, textarea: true, rich: true }
  ]
}

export function sectionFields(type: ResumeSectionType) {
  return sectionFieldMap[type]
}

export function sectionTypeLabel(type: ResumeSectionType) {
  return sectionTypeOptions.find(option => option.type === type)?.title || '自定义栏目'
}

export function sectionTitleInputSize(title: string) {
  return Math.max(4, Math.min(Array.from(title.trim()).length || 4, 14))
}
