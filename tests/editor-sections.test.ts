import { computed, nextTick, reactive, ref } from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useMenuTree } from '../app/composables/admin/useMenuTree'
import { useResumeSections } from '../app/composables/resume/useResumeSections'
import { createDefaultResume, createEmptySectionItem } from '../app/utils/resume-defaults'

beforeEach(() => {
  vi.stubGlobal('ref', ref)
  vi.stubGlobal('reactive', reactive)
  vi.stubGlobal('computed', computed)
  vi.stubGlobal('nextTick', nextTick)
})

afterEach(() => vi.unstubAllGlobals())

it('selects the parent when a menu group containing the active item collapses', () => {
  const tree = useMenuTree()
  tree.createQuickMenu()
  const root = tree.treeItems.value[0]!.item
  tree.addChildMenuItem(root)
  expect(tree.activeItem.value?.parentId).toBe(root.id)
  expect(tree.isGroupOpen(root.id)).toBe(true)
  tree.toggleGroup(root)
  expect(tree.activeItem.value?.id).toBe(root.id)
  expect(tree.treeItems.value[0]?.children).toHaveLength(1)
})

it('keeps shared employment fields when removing a project and clearing the last one', () => {
  const resume = createDefaultResume()
  const company = { heading: '公司', range: '2026', stack: 'Vue', tag: '开发' }
  resume.content.sections = [{
    id: 'work', type: 'experience', title: '工作经历',
    items: [
      { ...createEmptySectionItem(), ...company, intro: '项目 A' },
      { ...createEmptySectionItem(), intro: '项目 B' }
    ]
  }]
  const editor = useResumeSections(resume, ref(null), vi.fn())
  const items = resume.content.sections[0]!.items
  editor.requestEntryDelete(0, 0)
  editor.confirmEntryDelete()
  expect(items).toHaveLength(1)
  expect(items[0]).toMatchObject({ ...company, intro: '项目 B' })
  editor.requestEntryDelete(0, 0)
  editor.confirmEntryDelete()
  expect(items).toHaveLength(1)
  expect(items[0]).toMatchObject({ ...company, intro: '' })
})
