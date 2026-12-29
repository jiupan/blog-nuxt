import type { ResumeDocument, ResumeSectionType } from '~/types/resume'
import { createEmptySectionItem, createResumeId } from '~/utils/resume-defaults'
import { sectionTypeOptions } from '~/utils/resume-fields'

export function useResumeSections(resume: ResumeDocument, workspaceBody: Ref<HTMLElement | null>, showStatus: (message: string) => void) {
  const sectionPickerOpen = ref(false)
  const collapsedSections = reactive<Record<string, boolean>>({})

  const entryDeleteDialog = ref<HTMLDialogElement | null>(null)
  const pendingEntryDelete = ref<{
    sectionId: string
    itemId: string
    kind: '条目' | '项目'
    label: string
    description: string
  } | null>(null)

  function addSection(type: ResumeSectionType) {
    const option = sectionTypeOptions.find(item => item.type === type)
    const section = {
      id: createResumeId(),
      title: option?.title || '新栏目',
      type,
      items: [createEmptySectionItem()]
    }
    resume.content.sections.push(section)
    collapsedSections[section.id] = false
    sectionPickerOpen.value = false
  }

  function deleteSection(index: number) {
    const title = resume.content.sections[index]?.title || '此栏目'
    if (window.confirm(`确定删除“${title}”及其中全部内容吗？`)) {
      const [removed] = resume.content.sections.splice(index, 1)
      if (removed) Reflect.deleteProperty(collapsedSections, removed.id)
    }
  }

  function toggleSection(id: string) {
    collapsedSections[id] = !isSectionCollapsed(id)
  }

  function isSectionCollapsed(id: string) {
    return collapsedSections[id] ?? true
  }

  async function addSectionItem(index: number) {
    const section = resume.content.sections[index]
    if (!section) return
    const item = createEmptySectionItem()
    section.items.push(item)
    collapsedSections[section.id] = false
    await nextTick()
    const entry = Array.from(workspaceBody.value?.querySelectorAll<HTMLElement>('[data-item-id]') || [])
      .find(element => element.dataset.itemId === item.id)
    entry?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    entry?.querySelector<HTMLInputElement | HTMLTextAreaElement>('input, textarea')?.focus({ preventScroll: true })
  }

  function requestEntryDelete(sectionIndex: number, itemIndex: number) {
    const section = resume.content.sections[sectionIndex]
    const item = section?.items[itemIndex]
    if (!section || !item) return
    const kind = section.type === 'experience' ? '项目' : '条目'
    const preferredName = section.type === 'experience' ? item.intro || item.heading : item.heading || item.intro
    const name = preferredName.split(/\r?\n/)[0]?.trim()
    pendingEntryDelete.value = {
      sectionId: section.id,
      itemId: item.id,
      kind,
      label: name ? `${kind} ${itemIndex + 1} · ${name.slice(0, 28)}` : `${kind} ${itemIndex + 1}`,
      description: section.type === 'experience' && section.items.length === 1
        ? '的项目内容将被清空，公司信息与共用技术栈会保留。'
        : '及其中填写的内容将被删除，此操作无法撤销。'
    }
    nextTick(() => entryDeleteDialog.value?.showModal())
  }

  function closeEntryDeleteDialog() {
    entryDeleteDialog.value?.close()
    pendingEntryDelete.value = null
  }

  function confirmEntryDelete() {
    const pending = pendingEntryDelete.value
    if (!pending) return
    const section = resume.content.sections.find(candidate => candidate.id === pending.sectionId)
    const itemIndex = section?.items.findIndex(item => item.id === pending.itemId) ?? -1
    if (!section || itemIndex < 0) {
      closeEntryDeleteDialog()
      return
    }

    if (section.type !== 'experience') {
      section.items.splice(itemIndex, 1)
      closeEntryDeleteDialog()
      showStatus('条目已删除')
      return
    }

    const item = section.items[itemIndex]
    if (!item) {
      closeEntryDeleteDialog()
      return
    }
    if (section.items.length === 1) {
      item.intro = ''
      item.secondary = ''
      item.bullets = ''
      item.projectRole = ''
      closeEntryDeleteDialog()
      showStatus('最后一个项目的内容已清空')
      return
    }

    const [removed] = section.items.splice(itemIndex, 1)
    if (itemIndex === 0 && removed && section.items[0]) {
      section.items[0].heading = removed.heading
      section.items[0].tag = removed.tag
      section.items[0].range = removed.range
      section.items[0].badge = removed.badge
      section.items[0].stack = removed.stack
    }
    closeEntryDeleteDialog()
    showStatus('项目已删除')
  }

  return {
    sectionPickerOpen,
    collapsedSections,
    entryDeleteDialog,
    pendingEntryDelete,
    addSection,
    deleteSection,
    toggleSection,
    isSectionCollapsed,
    addSectionItem,
    requestEntryDelete,
    closeEntryDeleteDialog,
    confirmEntryDelete
  }
}
