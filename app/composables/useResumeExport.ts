import type { ResumeDocument } from '~/types/resume'
import { createPortableResume } from '~/utils/resume-portable'

export function useResumeExport(
  resume: ResumeDocument, user: Readonly<Ref<{ id: number } | null>>,
  loginWithDraft: () => Promise<void>, showStatus: (message: string, error?: boolean) => void
) {
  const exporting = ref(false)

  function safeFileName(value: string) {
    return Array.from(value.trim() || 'resume', (character) => {
      const codePoint = character.codePointAt(0) ?? 0
      return '<>:"/\\|?*'.includes(character) || codePoint < 32 ? '_' : character
    }).join('')
  }

  function exportResumeJson() {
    const json = JSON.stringify(createPortableResume(resume), null, 2)
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `${safeFileName(resume.title)}.resume.json`
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()
    setTimeout(() => URL.revokeObjectURL(url), 0)
    showStatus('可编辑 JSON 已导出（不含证件照）')
  }

  async function exportPdf() {
    if (!user.value) {
      await loginWithDraft()
      return
    }
    if (exporting.value) return

    exporting.value = true
    showStatus('正在生成 PDF…')
    try {
      const pdf = await $fetch<Blob>('/api/resumes/export', {
        method: 'POST',
        body: {
          title: resume.title,
          content: resume.content,
          layout: resume.layout
        },
        responseType: 'blob'
      })
      const url = URL.createObjectURL(pdf)
      const anchor = document.createElement('a')
      const fileName = safeFileName(resume.title)
      anchor.href = url
      anchor.download = `${fileName}.pdf`
      anchor.click()
      URL.revokeObjectURL(url)
      showStatus('PDF 已生成')
    } catch {
      showStatus('PDF 生成失败，请稍后重试', true)
    } finally {
      exporting.value = false
    }
  }

  return { exporting, exportResumeJson, exportPdf }
}
