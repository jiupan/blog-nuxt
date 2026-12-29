<template>
  <picture>
    <source
      v-if="original && !failed"
      media="(max-width: 768px) and (prefers-reduced-motion: no-preference)"
      :srcset="original"
    >
    <img ref="image" :src="src" alt="" loading="lazy" decoding="async" @error="failed = true">
  </picture>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'

const props = defineProps<{ src: string }>()
// Desktop, reduced motion and failed animations use the single-frame thumbnail.
const original = computed(() => props.src.match(/^(\/uploads\/memes\/[^?#,\s]+\.(?:gif|webp))\?preview=96$/i)?.[1])
const failed = ref(false)
const image = ref<HTMLImageElement | null>(null)
onMounted(() => {
  // The SSR image may have failed before Vue attached the error listener.
  if (image.value?.complete && !image.value.naturalWidth) failed.value = true
})
watch(() => props.src, () => { failed.value = false })
</script>

<style scoped>
picture, img { display: block; width: 100%; height: 100%; min-width: 0; min-height: 0; }
img { object-fit: contain; }
</style>
