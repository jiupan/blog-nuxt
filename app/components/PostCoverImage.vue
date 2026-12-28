<template>
  <img
    ref="image"
    class="post-cover-image"
    :class="{ 'is-pending': pending }"
    :src="src"
    :srcset="coverSrcset(src)"
    :sizes="sizes || '176px'"
    :alt="alt"
    :fetchpriority="prioritized ? 'high' : 'low'"
    :loading="prioritized ? 'eager' : 'lazy'"
    decoding="async"
    @load="loaded"
    @error="failed"
  >
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { coverSrcset } from '~/utils/responsive-image'

const props = defineProps<{ src: string, alt: string, sizes?: string }>()
const emit = defineEmits<{ load: [], error: [] }>()
const image = ref<HTMLImageElement | null>(null)
// SSR 保留图片，挂载后让屏幕外的封面等到进入视口再显现。
const pending = ref(false)
const prioritized = ref(false)
let ready = false
let inView = false
let observer: IntersectionObserver | undefined

function stopObserving() {
  observer?.disconnect()
  observer = undefined
}

function reveal() {
  if (!pending.value || !ready || !inView) return
  pending.value = false
  stopObserving()
  emit('load')
}

function loaded() {
  if (ready) return
  ready = true
  reveal()
}

function failed() {
  pending.value = false
  stopObserving()
  emit('error')
}

function syncImage() {
  const element = image.value
  if (!element) return
  stopObserving()
  // 新列表渲染时只提高当前视口内的封面优先级。隐藏的响应式布局不参与。
  const { width, height, top, bottom, left, right } = element.getBoundingClientRect()
  prioritized.value = width > 0 && height > 0 && bottom > 0 && top < window.innerHeight
    && right > 0 && left < window.innerWidth
  pending.value = true
  ready = false
  inView = typeof IntersectionObserver !== 'function'
  if (!inView) {
    observer = new IntersectionObserver((entries, currentObserver) => {
      if (observer !== currentObserver) return
      inView = entries.at(-1)?.isIntersecting ?? false
      reveal()
    })
    observer.observe(element)
  }
  if (element.complete) {
    if (element.naturalWidth > 0) loaded()
    else failed()
  }
}

onMounted(syncImage)
watch(() => props.src, syncImage, { flush: 'post' })
onBeforeUnmount(stopObserving)
</script>

<style scoped>
.post-cover-image {
  --post-cover-fade: opacity 1s cubic-bezier(.4, 0, .25, 1);
  opacity: 1;
  transition: var(--post-cover-fade);
}
.post-cover-image.is-pending {
  --post-cover-fade: opacity 0s;
  opacity: 0;
}
@media (prefers-reduced-motion: reduce) {
  .post-cover-image { transition: none !important; }
}
</style>
