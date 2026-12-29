<template>
  <div class="default-layout" :class="{ 'is-viewport-fit': useViewportFit }">
    <SiteHeader
      :is-scrolled="useStandardHeader ? false : navigation.isScrolled.value"
      :is-article-route="useStandardHeader ? false : navigation.isArticleRoute.value"
      :active-path="navigation.headerPath.value"
      :site-settings="navigation.siteSettings.value"
      :site-settings-loaded="navigation.siteSettingsLoaded.value"
      :brand-text="navigation.brandText.value"
      :brand-mark-style="navigation.brandMarkStyle.value"
      :scroll-title="navigation.scrollTitle.value"
      :primary-menu-items="navigation.primaryMenuItems.value"
      :mobile-panel-open="navigation.mobilePanelOpen.value"
      @brand-click="navigation.handleBrandClick"
      @scroll-top="navigation.scrollToTop"
      @open-mobile-panel="navigation.openMobilePanel"
    />

    <main>
      <slot />
    </main>

    <ClientOnly>
      <MobileSidebar
        :open="navigation.mobilePanelOpen.value"
        :total-posts="navigation.totalPosts.value"
        :tags="navigation.tags.value"
        :categories="navigation.categories.value"
        :mobile-menu-items="navigation.mobileMenuItems.value"
        :cloud-tags="navigation.cloudTags.value"
        :footer-action-icon="navigation.footerActionIcon"
        @close="navigation.closeMobilePanel"
      />
    </ClientOnly>

    <SiteFooter
      :compact="useCompactFooter"
      :footer-action-left="navigation.footerActionLeft.value"
      :footer-action-right="navigation.footerActionRight.value"
      :footer-groups="navigation.footerGroups.value"
      :footer-copyright-parts="navigation.footerCopyrightParts.value"
      :icp-number="navigation.siteSettings.value.footer_icp"
      :footer-bottom-links="navigation.footerBottomLinks.value"
      :site-name="navigation.siteName.value"
      :description="navigation.siteSettings.value.site_subtitle"
      @scroll-top="navigation.scrollToTop"
    />

    <CuteBackToTop @scroll-top="navigation.scrollToTop" />
  </div>
</template>

<script setup lang="ts">
import CuteBackToTop from '~/components/site/CuteBackToTop.vue'
import MobileSidebar from '~/components/site/MobileSidebar.vue'
import SiteFooter from '~/components/site/SiteFooter.vue'
import SiteHeader from '~/components/site/SiteHeader.vue'

const navigation = await useSiteNavigation()
const route = useRoute()
const aboutLayoutActive = useState<boolean>('about-layout-active', () => route.path === '/about')
const { forceStandardHeader = false, compactFooter = false, viewportFit = false } = defineProps<{
  forceStandardHeader?: boolean
  compactFooter?: boolean
  viewportFit?: boolean
}>()
const isAboutHeader = computed(() => /^\/about\/?$/.test(navigation.headerPath.value))
const useStandardHeader = computed(() => forceStandardHeader || isAboutHeader.value)
const useCompactFooter = computed(() => compactFooter || aboutLayoutActive.value)
const useViewportFit = computed(() => viewportFit || aboutLayoutActive.value)

// A native dialog can mark its autofocus target as focus-visible even after a tap.
// Track the input that opened it, including events inside teleported dialogs.
function updateInputMode(event: PointerEvent | KeyboardEvent) {
  document.documentElement.toggleAttribute('data-touch-input', 'pointerType' in event && event.pointerType === 'touch')
}

onMounted(() => {
  navigation.syncHeaderState()
  window.addEventListener('scroll', navigation.syncHeaderState, { passive: true })
  window.addEventListener('pointerdown', updateInputMode, true)
  window.addEventListener('keydown', updateInputMode, true)
})

onBeforeUnmount(() => {
  window.removeEventListener('scroll', navigation.syncHeaderState)
  window.removeEventListener('pointerdown', updateInputMode, true)
  window.removeEventListener('keydown', updateInputMode, true)
  document.documentElement.removeAttribute('data-touch-input')
})
</script>

<style scoped>
.default-layout {
  width: 100%;
  max-width: 100%;
  overflow-x: clip;
}

.default-layout.is-viewport-fit {
  display: flex;
  min-height: 100vh;
  min-height: 100dvh;
  overflow-x: clip;
  flex-direction: column;
}

.default-layout.is-viewport-fit > main {
  display: flex;
  min-width: 0;
  flex: 1 1 auto;
  overflow-x: clip;
}

.default-layout.is-viewport-fit > :deep(.site-header),
.default-layout.is-viewport-fit > :deep(.home-footer) {
  flex: 0 0 auto;
}

.default-layout.is-viewport-fit > main > :deep(*) {
  flex: 1 0 auto;
}
</style>
