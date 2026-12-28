<template>
  <div class="summary-field">
    <span>选择文章</span>
    <div ref="selectRef" class="summary-select" :class="{ 'is-open': open }" @keydown.esc="dismiss">
      <button
        ref="trigger"
        type="button"
        class="summary-select-button"
        :disabled="disabled"
        :aria-expanded="open"
        @click="open = !open"
      >
        <span>{{ selectedPost?.title || placeholder }}</span>
        <ChevronRightIcon aria-hidden="true" />
      </button>

      <div v-if="open" class="summary-select-menu">
        <input ref="searchInput" v-model="search" type="search" maxlength="200" placeholder="搜索文章标题" aria-label="搜索文章标题">
        <div v-if="pages > 1" class="summary-pages">
          <button type="button" :disabled="loading || page <= 1" @click="page--">上一页</button>
          <span aria-live="polite">{{ page }} / {{ pages }}</span>
          <button type="button" :disabled="loading || page >= pages" @click="page++">下一页</button>
        </div>
        <div ref="results" class="summary-options" :aria-busy="loading">
          <p v-if="loading" role="status">正在查找文章…</p>
          <button v-else-if="failed" type="button" class="summary-select-option" @click="retry++">加载失败，点击重试</button>
          <p v-else-if="!posts.length" role="status">没有匹配的文章</p>
          <button
            v-for="post in posts"
            :key="post.id"
            type="button"
            class="summary-select-option"
            :class="{ 'is-active': selectedId === String(post.id) }"
            @click="$emit('selectPost', post)"
          >
            {{ post.title }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ChevronRight as ChevronRightIcon } from '@lucide/vue'
import type { SummaryPost } from './lab.types'

defineProps<{
  selectedPost?: SummaryPost | null
  selectedId: string
  disabled: boolean
  placeholder?: string
}>()

defineEmits<{
  selectPost: [post: SummaryPost]
}>()

const open = defineModel<boolean>('open', { required: true })
const selectRef = useTemplateRef<HTMLElement>('selectRef')
function closeOutside(event: PointerEvent) {
  if (event.target instanceof Node && !selectRef.value?.contains(event.target)) open.value = false
}
onMounted(() => document.addEventListener('pointerdown', closeOutside))
onBeforeUnmount(() => document.removeEventListener('pointerdown', closeOutside))
const trigger = useTemplateRef<HTMLButtonElement>('trigger')
const searchInput = useTemplateRef<HTMLInputElement>('searchInput')
const results = useTemplateRef<HTMLElement>('results')
const search = ref('')
const page = ref(1)
const pages = ref(1)
const posts = ref<SummaryPost[]>([])
const loading = ref(false)
const failed = ref(false)
const retry = ref(0)

function dismiss(event: KeyboardEvent) {
  if (!open.value) return
  event.preventDefault()
  event.stopPropagation()
  open.value = false
  trigger.value?.focus()
}

watch(open, visible => {
  if (visible) nextTick(() => {
    searchInput.value?.focus({ preventScroll: true })
    selectRef.value?.scrollIntoView({ block: 'nearest' })
  })
  else if (selectRef.value?.contains(document.activeElement)) trigger.value?.focus({ preventScroll: true })
})
watch(search, () => { page.value = 1 })
watch([open, search, page, retry], ([visible, title, current], previous, cleanup) => {
  if (!visible) return
  loading.value = true
  failed.value = false
  posts.value = []
  const controller = new AbortController()
  const timer = setTimeout(async () => {
    try {
      const { data } = await $fetch<{ data: { items: SummaryPost[], total: number, pageSize: number } }>('/api/post-options', {
        query: { page: current, title: title.trim() || undefined },
        signal: controller.signal
      })
      if (controller.signal.aborted) return
      posts.value = data.items
      pages.value = Math.max(1, Math.ceil(data.total / data.pageSize))
      page.value = Math.min(page.value, pages.value)
      if (results.value) results.value.scrollTop = 0
      if (searchInput.value === document.activeElement) nextTick(() => selectRef.value?.scrollIntoView({ block: 'nearest' }))
    } catch {
      if (!controller.signal.aborted) failed.value = true
    } finally {
      if (!controller.signal.aborted) loading.value = false
    }
  }, previous[0] && previous[1] !== title ? 250 : 0)
  cleanup(() => {
    clearTimeout(timer)
    controller.abort()
  })
}, { immediate: true })
</script>
