// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { computed, createApp, h, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useResumeDraft } from '../app/composables/useResumeDraft'
import { createDefaultResume } from '../app/utils/resume-defaults'

const accountKey = 'resume-draft-v1:8'
const guestKey = 'resume-draft-v1:guest'
function draft(title: string) {
  const document = { ...createDefaultResume(), title }
  return JSON.stringify({ document, savedSnapshot: JSON.stringify(document), id: null })
}

beforeEach(() => {
  for (const [name, value] of Object.entries({ computed, ref, nextTick, watch, onMounted, onBeforeUnmount })) {
    vi.stubGlobal(name, value)
  }
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  localStorage.clear()
  sessionStorage.clear()
})

async function mount() {
  const resume = reactive(createDefaultResume())
  let controls!: ReturnType<typeof useResumeDraft>
  const app = createApp({
    setup() {
      controls = useResumeDraft(resume, ref(null), ref({ id: 8 }), value => Object.assign(resume, value), vi.fn())
      return () => h('div')
    }
  })
  app.mount(document.createElement('div'))
  await nextTick()
  return { resume, controls, app }
}

it('keeps guest and account drafts when the user declines replacing a draft', async () => {
  const guest = draft('guest')
  const account = draft('account')
  localStorage.setItem(guestKey, guest)
  localStorage.setItem(accountKey, account)
  sessionStorage.setItem('resume-transfer-guest', '1')
  vi.stubGlobal('confirm', () => false)
  const { resume, app } = await mount()
  expect(resume.title).toBe('account')
  app.unmount()
  expect(localStorage.getItem(accountKey)).toBe(account)
  expect(localStorage.getItem(guestKey)).toBe(guest)
})

it('does not clear or overwrite another window’s more recent draft on exit', async () => {
  const { resume, controls, app } = await mount()
  const newer = draft('newer')
  localStorage.setItem(accountKey, newer)
  resume.title = 'older'
  await nextTick()
  expect(controls.persistDraft()).toBe(false)
  controls.clearLocalDraft()
  app.unmount()
  expect(localStorage.getItem(accountKey)).toBe(newer)
})
