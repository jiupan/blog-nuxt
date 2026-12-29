<template>
  <div class="flex flex-wrap items-center gap-4">
    <div class="aspect-video w-44 max-w-full overflow-hidden rounded-lg bg-slate-100">
      <img
        v-if="!broken"
        :key="cover"
        :src="cover || homeHeroFallbackCover"
        alt="默认轮播封面预览"
        class="size-full object-cover"
        @error="broken = true"
      >
      <span v-else class="grid h-full place-items-center text-xs text-slate-500">图片无法加载，请重新选择</span>
    </div>
    <div class="min-w-0 flex-1 basis-64 space-y-2">
      <div class="flex flex-wrap items-center gap-2">
        <input
          id="hero-cover-upload"
          ref="fileInput"
          type="file"
          class="hidden"
          accept="image/jpeg,image/png,image/webp"
          :disabled="disabled"
          @change="$emit('upload', $event)"
        >
        <UButton
          type="button" color="neutral" variant="outline" size="sm" icon="i-lucide-upload"
          :loading="uploading"
          :disabled="disabled"
          @click="fileInput?.click()"
        >
          {{ cover ? '更换图片' : '上传图片' }}
        </UButton>
        <UButton
          type="button" color="neutral" variant="outline" size="sm" icon="i-lucide-images"
          :disabled="disabled"
          @click="openGallery"
        >
          从图库选择
        </UButton>
        <UButton
          v-if="cover" type="button" color="neutral" variant="ghost" size="sm"
          :disabled="disabled"
          @click="cover = ''"
        >
          恢复默认
        </UButton>
      </div>
      <p class="text-xs leading-5 text-slate-500">
        仅在轮播文章没有封面或图片加载失败时显示。建议使用横图，不影响文章封面和分享预览图。
      </p>
    </div>
    <PostGalleryPicker
      v-model:open="open"
      v-model:collection-filter="collection"
      v-model:search-query="search"
      title="选择默认轮播封面"
      description="选择一张横图，保存站点设置后生效。"
      :pending="pending"
      :images="images"
      @refresh="loadGallery"
      @select="selectImage"
    />
  </div>
</template>

<script setup lang="ts">
import type { GalleryImage } from '~~/types/dto/media'
import { homeHeroFallbackCover, isHomeHeroCover } from '~~/shared/home-hero'
import PostGalleryPicker from './PostGalleryPicker.vue'

defineProps<{ disabled: boolean, uploading: boolean }>()
defineEmits<{ upload: [event: Event] }>()
const cover = defineModel<string>({ required: true })
const fileInput = ref<HTMLInputElement>()
const broken = ref(false)
const open = ref(false)
const collection = ref<GalleryImage['collection']>('images')
const search = ref('')
const pending = ref(false)
const images = ref<GalleryImage[]>([])
const toast = useToast()

watch(cover, () => { broken.value = false })

async function loadGallery() {
  if (pending.value) return
  pending.value = true
  try {
    const result = await $fetch('/api/admin/gallery')
    images.value = result.data.filter(image => isHomeHeroCover(image.url))
  } catch {
    toast.add({ title: '图库加载失败，请刷新重试', color: 'error' })
  } finally {
    pending.value = false
  }
}

function openGallery() {
  search.value = ''
  open.value = true
  void loadGallery()
}

function selectImage(image: GalleryImage) {
  cover.value = image.url
  open.value = false
}
</script>
