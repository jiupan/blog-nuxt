<template>
  <img
    :key="src + (original ? '-original' : '-preview')"
    ref="image"
    :src="src"
    :srcset="original ? undefined : coverSrcset(src)"
    alt=""
    decoding="async"
    @error="recover"
  >
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { homeHeroFallbackCover } from '~~/shared/home-hero'
import { coverSrcset } from '~/utils/responsive-image'

const props = defineProps<{ cover?: string | null, fallbackCover?: string }>()
const image = ref<HTMLImageElement | null>(null)
const original = ref(false)
const failed = ref<string[]>([])
const src = computed(() => {
  const { cover, fallbackCover } = props
  if (cover && !failed.value.includes(cover)) return cover
  if (fallbackCover && !failed.value.includes(fallbackCover)) return fallbackCover
  return homeHeroFallbackCover
})

function recover(event?: Event) {
  const img = image.value
  // WebKit can send a late error for a detached preview after the original has loaded.
  if (!img || (event && event.currentTarget !== img) || img.naturalWidth > 0) return
  if (img.currentSrc?.startsWith('data:') || src.value === homeHeroFallbackCover) return
  // A failed preview doesn't imply that the original is missing. Retry only this slide.
  if (!original.value && img.hasAttribute('srcset')) {
    original.value = true
    return
  }
  failed.value.push(src.value)
  original.value = false
}

watch([() => props.cover, () => props.fallbackCover], () => {
  failed.value = []
  original.value = false
})
onMounted(() => {
  // An eager image may already have failed before hydration attached the error listener.
  if (image.value?.complete && !image.value.naturalWidth) recover()
})
</script>
