import type { ResumeDocument } from '~/types/resume'

export function useSectionReorder(resume: ResumeDocument, resumeEditor: Ref<HTMLElement | null>, showStatus: (message: string) => void) {
  const draggedSectionId = ref<string | null>(null)
  const dragOverSectionId = ref<string | null>(null)

  function moveSection(index: number, offset: -1 | 1) {
    const targetIndex = index + offset
    if (targetIndex < 0 || targetIndex >= resume.content.sections.length) return
    const [section] = resume.content.sections.splice(index, 1)
    if (section) resume.content.sections.splice(targetIndex, 0, section)
  }

  let draggedSectionMoved = false
  let sectionDragPointerId: number | null = null
  let sectionDragGhost: HTMLElement | null = null
  let sectionDragOffsetX = 0
  let sectionDragOffsetY = 0
  const sectionMoveAnimations = new Map<string, Animation>()

  function startSectionDrag(event: PointerEvent, sectionId: string) {
    if (event.button !== 0) return
    event.preventDefault()
    ;(event.currentTarget as HTMLElement).focus({ preventScroll: true })
    draggedSectionId.value = sectionId
    dragOverSectionId.value = sectionId
    draggedSectionMoved = false
    sectionDragPointerId = event.pointerId
    createSectionDragGhost(event, sectionId)
    document.body.style.cursor = 'grabbing'
    document.body.style.userSelect = 'none'
    window.addEventListener('pointermove', handleSectionDrag, { passive: false })
    window.addEventListener('pointerup', stopSectionDrag)
    window.addEventListener('pointercancel', stopSectionDrag)
  }

  function handleSectionDrag(event: PointerEvent) {
    if (event.pointerId !== sectionDragPointerId || !draggedSectionId.value) return
    event.preventDefault()
    positionSectionDragGhost(event.clientX, event.clientY)
    autoScrollSectionList(event.clientY)

    const targetCard = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('[data-section-id]')
    const targetId = targetCard?.dataset.sectionId
    if (!targetCard || !targetId) return
    dragOverSectionId.value = targetId
    if (targetId === draggedSectionId.value) return

    const currentIndex = resume.content.sections.findIndex(section => section.id === draggedSectionId.value)
    const targetIndex = resume.content.sections.findIndex(section => section.id === targetId)
    if (currentIndex < 0 || targetIndex < 0) return

    const insertAfterTarget = event.clientY > targetCard.getBoundingClientRect().top + targetCard.offsetHeight / 2
    let nextIndex = targetIndex + (insertAfterTarget ? 1 : 0)
    if (nextIndex > currentIndex) nextIndex -= 1
    if (nextIndex === currentIndex) return

    const previousPositions = sectionCardPositions()
    const [section] = resume.content.sections.splice(currentIndex, 1)
    if (section) {
      resume.content.sections.splice(nextIndex, 0, section)
      draggedSectionMoved = true
      nextTick(() => animateSectionCards(previousPositions))
    }
  }

  function createSectionDragGhost(event: PointerEvent, sectionId: string) {
    const source = resumeEditor.value?.querySelector<HTMLElement>(`[data-section-id="${CSS.escape(sectionId)}"]`)
    const sourceHeader = source?.querySelector<HTMLElement>(':scope > header')
    if (!source || !sourceHeader) return

    sectionDragGhost?.remove()
    const sourceRect = source.getBoundingClientRect()
    sectionDragOffsetX = event.clientX - sourceRect.left
    sectionDragOffsetY = event.clientY - sourceRect.top

    const ghost = document.createElement('section')
    ghost.className = 'editor-card section-card section-drag-ghost'
    ghost.setAttribute('aria-hidden', 'true')
    Array.from(source.attributes).forEach((attribute) => {
      if (attribute.name.startsWith('data-v-')) ghost.setAttribute(attribute.name, '')
    })
    const header = sourceHeader.cloneNode(true) as HTMLElement
    const sourceInputs = sourceHeader.querySelectorAll<HTMLInputElement>('input')
    header.querySelectorAll<HTMLInputElement>('input').forEach((input, index) => {
      input.value = sourceInputs[index]?.value || ''
    })
    header.querySelectorAll<HTMLElement>('button, input').forEach((element) => { element.tabIndex = -1 })
    ghost.appendChild(header)
    ghost.style.width = `${sourceRect.width}px`
    document.body.appendChild(ghost)
    sectionDragGhost = ghost
    positionSectionDragGhost(event.clientX, event.clientY)
    requestAnimationFrame(() => ghost.classList.add('is-visible'))
  }

  function positionSectionDragGhost(clientX: number, clientY: number) {
    if (!sectionDragGhost) return
    sectionDragGhost.style.transform = `translate3d(${clientX - sectionDragOffsetX}px, ${clientY - sectionDragOffsetY}px, 0) rotate(.35deg) scale(1.015)`
  }

  function sectionCardPositions() {
    return new Map(Array.from(resumeEditor.value?.querySelectorAll<HTMLElement>('[data-section-id]') || []).map(card => (
      [card.dataset.sectionId || '', card.getBoundingClientRect().top]
    )))
  }

  function animateSectionCards(previousPositions: Map<string, number>) {
    resumeEditor.value?.querySelectorAll<HTMLElement>('[data-section-id]').forEach((card) => {
      const id = card.dataset.sectionId || ''
      const previousTop = previousPositions.get(id)
      if (previousTop === undefined) return
      const delta = previousTop - card.getBoundingClientRect().top
      if (Math.abs(delta) < 1) return
      sectionMoveAnimations.get(id)?.cancel()
      const animation = card.animate(
        [{ transform: `translateY(${delta}px)` }, { transform: 'translateY(0)' }],
        { duration: 190, easing: 'cubic-bezier(.2, .8, .2, 1)' }
      )
      sectionMoveAnimations.set(id, animation)
      animation.addEventListener('finish', () => sectionMoveAnimations.delete(id), { once: true })
    })
  }

  function autoScrollSectionList(clientY: number) {
    const edgeSize = 72
    if (window.matchMedia('(max-width: 800px)').matches) {
      if (clientY < edgeSize) window.scrollBy(0, -12)
      else if (clientY > window.innerHeight - edgeSize) window.scrollBy(0, 12)
      return
    }

    const editor = resumeEditor.value
    if (!editor) return
    const rect = editor.getBoundingClientRect()
    if (clientY < rect.top + edgeSize) editor.scrollBy(0, -12)
    else if (clientY > rect.bottom - edgeSize) editor.scrollBy(0, 12)
  }

  function stopSectionDrag(event?: PointerEvent) {
    if (event && event.pointerId !== sectionDragPointerId) return
    const moved = draggedSectionMoved
    const droppedSectionId = draggedSectionId.value
    draggedSectionId.value = null
    dragOverSectionId.value = null
    draggedSectionMoved = false
    sectionDragPointerId = null
    document.body.style.cursor = ''
    document.body.style.userSelect = ''
    window.removeEventListener('pointermove', handleSectionDrag)
    window.removeEventListener('pointerup', stopSectionDrag)
    window.removeEventListener('pointercancel', stopSectionDrag)
    finishSectionDragGhost(droppedSectionId)
    if (moved) showStatus('栏目顺序已调整')
  }

  function finishSectionDragGhost(sectionId: string | null) {
    const ghost = sectionDragGhost
    if (!ghost) return
    sectionDragGhost = null
    const destination = sectionId
      ? resumeEditor.value?.querySelector<HTMLElement>(`[data-section-id="${CSS.escape(sectionId)}"]`)?.getBoundingClientRect()
      : null
    ghost.style.transition = 'transform 140ms cubic-bezier(.2, .8, .2, 1), opacity 120ms ease'
    ghost.style.opacity = '0'
    if (destination) {
      ghost.style.transform = `translate3d(${destination.left}px, ${destination.top}px, 0) rotate(0) scale(.985)`
    }
    window.setTimeout(() => ghost.remove(), 150)
  }

  function reorderSectionWithKeyboard(event: KeyboardEvent, sectionId: string) {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
    event.preventDefault()
    const index = resume.content.sections.findIndex(section => section.id === sectionId)
    const offset = event.key === 'ArrowUp' ? -1 : 1
    if (index < 0 || index + offset < 0 || index + offset >= resume.content.sections.length) return
    moveSection(index, offset)
    showStatus(`“${resume.content.sections[index + offset]?.title || '栏目'}”已${offset < 0 ? '上移' : '下移'}`)
  }

  return {
    draggedSectionId,
    dragOverSectionId,
    startSectionDrag,
    stopSectionDrag,
    reorderSectionWithKeyboard
  }
}
