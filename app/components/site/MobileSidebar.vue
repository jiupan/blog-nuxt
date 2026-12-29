<template>
  <Teleport to="body">
    <Transition name="mobile-panel" appear @enter="showPanel" @after-leave="finishClose">
      <dialog
        v-if="open" ref="overlay" class="mobile-sidebar-overlay" aria-label="侧边菜单"
        @cancel.prevent="close" @click.self="close" @keydown.tab="trapTab"
      >
        <div class="mobile-sidebar-panel">
          <header class="mobile-panel-header">
            <section class="mobile-stats-card" aria-label="博客统计">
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
            <button type="button" autofocus aria-label="关闭侧边菜单" @click="close">
              <Icon name="i-lucide-x" aria-hidden="true" />
            </button>
          </header>
          <SiteAccountMenu mobile @navigate="close" />

          <nav v-if="mobileMenuItems.length" class="mobile-panel-group" aria-label="站点导航">
            <h3>站点导航</h3>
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
                <span class="mobile-row-icon" aria-hidden="true">
                  <Icon v-if="item.icon" :name="item.icon" />
                  <component :is="footerActionIcon(item.fallbackIcon)" v-else />
                </span>
                <span>{{ item.to === '/about' && item.title === '我的' ? '关于作者' : item.title }}</span>
                <ChevronRight aria-hidden="true" />
              </NuxtLink>
            </div>
          </nav>

          <nav v-if="panelCategories.length" class="mobile-panel-group" aria-label="文章分类">
            <h3>文章分类<NuxtLink to="/categories" @click="close">全部分类<ChevronRight aria-hidden="true" /></NuxtLink></h3>
            <div class="mobile-panel-grid">
              <NuxtLink
                v-for="category in panelCategories" :key="category.id"
                :to="`/categories/${category.slug}`" class="mobile-panel-row" @click="close"
              >
                <span class="mobile-row-icon" aria-hidden="true"><Icon :name="category.icon || 'i-lucide-folder'" /></span>
                <span>{{ category.name }}</span>
                <ChevronRight aria-hidden="true" />
              </NuxtLink>
            </div>
          </nav>

          <div v-if="cloudTags.length" class="mobile-panel-group">
            <h3>热门标签<NuxtLink to="/tags" @click="close">全部标签<ChevronRight aria-hidden="true" /></NuxtLink></h3>
            <div class="mobile-tag-grid">
              <NuxtLink v-for="tag in cloudTags" :key="tag.id" :to="`/tags/${tag.slug}`" @click="close">
                <span>{{ tag.name }}</span>
                <sup v-if="tag._count">{{ tag._count.posts }}</sup>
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
import { ChevronRight } from '@lucide/vue'
import { categoryNavigation } from '~/utils/category-navigation'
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
const panelCategories = computed(() => categoryNavigation(props.categories).slice(0, 8))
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
  if (!overlay.value || event.altKey || event.ctrlKey || event.metaKey) return
  // WebKit may skip links by default, leaving the dialog after the close button.
  const targets = Array.from(overlay.value.querySelectorAll<HTMLElement>('a[href], button:not(:disabled)'))
  if (!targets.length) return
  const current = targets.findIndex(target => target === document.activeElement)
  const next = event.shiftKey
    ? (current <= 0 ? targets.length - 1 : current - 1)
    : (current + 1) % targets.length
  event.preventDefault()
  targets[next]?.focus()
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
