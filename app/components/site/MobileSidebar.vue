<template>
  <Teleport to="body">
    <Transition name="mobile-panel" appear @enter="showPanel" @after-leave="finishClose">
      <dialog
        v-if="open" ref="overlay" class="mobile-sidebar-overlay" aria-label="侧边菜单"
        @cancel.prevent="close" @click.self="close" @keydown.tab="trapTab"
      >
        <div class="mobile-sidebar-panel">
          <button type="button" class="mobile-panel-close" autofocus aria-label="关闭侧边菜单" @click="close">
            <Icon name="i-lucide-x" aria-hidden="true" />
          </button>
          <SiteAccountMenu mobile @navigate="close" />
          <section class="mobile-stats-card">
            <NuxtLink to="/archive" @click="close">
              <span>文章</span>
              <strong>{{ totalPosts }}</strong>
            </NuxtLink>
            <NuxtLink to="/tags" @click="close">
              <span>标签</span>
              <strong>{{ tags.length }}</strong>
            </NuxtLink>
            <NuxtLink to="/categories" @click="close">
              <span>分类</span>
              <strong>{{ categories.length }}</strong>
            </NuxtLink>
          </section>

          <div class="mobile-panel-group">
            <h3>博客</h3>
            <div class="mobile-panel-grid">
              <NuxtLink
                v-for="item in mobileMenuItems"
                :key="item.key"
                :to="item.to"
                :target="item.targetBlank ? '_blank' : undefined"
                :rel="item.targetBlank ? 'noopener noreferrer' : undefined"
                class="mobile-panel-row"
                @click="close"
              >
                <Icon v-if="item.icon" :name="item.icon" class="mobile-row-icon" aria-hidden="true" />
                <component :is="footerActionIcon(item.fallbackIcon)" v-else class="mobile-row-icon" aria-hidden="true" />
                <span>{{ item.to === '/about' && item.title === '我的' ? '关于作者' : item.title }}</span>
              </NuxtLink>
            </div>
          </div>

          <div v-if="cloudTags.length" class="mobile-panel-group">
            <h3>热门标签</h3>
            <div class="mobile-tag-grid">
              <NuxtLink v-for="tag in cloudTags" :key="tag.name" :to="`/tags/${tag.slug}`" @click="close">
                # {{ tag.name }}
              </NuxtLink>
            </div>
          </div>
        </div>
      </dialog>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
import type { Component } from 'vue'
import SiteAccountMenu from './SiteAccountMenu.vue'
import type { MobileMenuItem, TaxonomyItem } from '~/composables/useSiteNavigation'

const props = defineProps<{
  open: boolean
  totalPosts: number
  tags: TaxonomyItem[]
  categories: TaxonomyItem[]
  mobileMenuItems: MobileMenuItem[]
  cloudTags: TaxonomyItem[]
  footerActionIcon: (icon?: string) => Component
}>()

const emit = defineEmits<{
  close: []
}>()

const router = useRouter()
const overlay = useTemplateRef<HTMLDialogElement>('overlay')
let opener: HTMLElement | null = null
let viewport: MediaQueryList | undefined
let closing: Promise<void> | undefined
let resolveClose: (() => void) | undefined
let removeGuard: (() => void) | undefined

function close() {
  if (!props.open || closing) return
  if (overlay.value) closing = new Promise<void>((resolve) => { resolveClose = resolve })
  emit('close')
}

function finishClose() {
  if (opener?.isConnected) opener.focus({ preventScroll: true })
  opener = null
  resolveClose?.()
  resolveClose = undefined
  closing = undefined
}

function showPanel(element: Element) {
  opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
  // Native modal dialogs make all other page content inert.
  if (element instanceof HTMLDialogElement) element.showModal()
}

function trapTab(event: KeyboardEvent) {
  const targets = overlay.value?.querySelectorAll<HTMLElement>('a[href], button:not(:disabled)')
  if (!targets?.length) return
  const first = targets[0]!
  const last = targets[targets.length - 1]!
  if (document.activeElement === (event.shiftKey ? first : last)) {
    event.preventDefault()
    const target = event.shiftKey ? last : first
    target.focus()
  }
}

function closeOnDesktop() {
  if (viewport?.matches) close()
}

onMounted(() => {
  viewport = window.matchMedia('(min-width: 761px)')
  viewport.addEventListener('change', closeOnDesktop)
  removeGuard = router.beforeResolve(async (to, from) => {
    if (to.path === from.path) return
    close()
    await closing
  })
})

onBeforeUnmount(() => {
  viewport?.removeEventListener('change', closeOnDesktop)
  removeGuard?.()
  finishClose()
})
</script>
