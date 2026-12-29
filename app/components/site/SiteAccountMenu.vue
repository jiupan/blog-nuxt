<template>
  <div v-if="mobile" class="mobile-account">
    <template v-if="user">
      <NuxtLink to="/account" class="mobile-account-link" @click="emit('navigate')">
        <AccountAvatar :src="user.avatarUrl" :seed="user.displayName || user.username" :size="31" />
        <span>{{ user.displayName || user.username }}<small>账户设置</small></span>
      </NuxtLink>
      <UButton size="sm" color="neutral" variant="ghost" :loading="signingOut" @click="signOut">退出登录</UButton>
    </template>
    <template v-else>
      <NuxtLink :to="loginTo" class="mobile-account-link" @click="emit('navigate')">
        <Icon name="i-lucide-circle-user-round" class="mobile-account-icon" aria-hidden="true" />
        登录
      </NuxtLink>
      <NuxtLink :to="registerTo" class="mobile-register" @click="emit('navigate')">
        注册<Icon name="i-lucide-chevron-right" aria-hidden="true" />
      </NuxtLink>
    </template>
  </div>
  <UDropdownMenu v-else :items="items" :content="{ align: 'end' }" :modal="false">
    <button type="button" class="tool-button desktop-account-trigger" :aria-label="label" :data-tooltip="label">
      <AccountAvatar v-if="followAvatar && user" :src="user.avatarUrl" :seed="user.displayName || user.username" :size="25" :fallback-icon="icon" />
      <UIcon v-else :name="icon" class="desktop-account-icon" aria-hidden="true" />
    </button>
  </UDropdownMenu>
</template>

<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import { getApiErrorMessage } from '~/utils/api-error'

withDefaults(defineProps<{ mobile?: boolean; label?: string; icon?: string; followAvatar?: boolean }>(), {
  label: '账户',
  icon: 'i-lucide-circle-user-round',
  followAvatar: true
})
const emit = defineEmits<{ navigate: [] }>()
const route = useRoute()
const { data, refresh } = useSiteAccount()
const user = computed(() => data.value?.data.user)
const toast = useToast()
const signingOut = ref(false)
const loginTo = computed(() => ({ path: '/login', query: { redirect: route.fullPath } }))
const registerTo = computed(() => ({ path: '/register', query: { redirect: route.fullPath } }))
const items = computed<DropdownMenuItem[][]>(() => user.value ? [
  [{ label: user.value.displayName || user.value.username, type: 'label' }],
  [{ label: '账户设置', to: '/account', icon: 'i-lucide-settings' }],
  [{ label: '退出登录', icon: 'i-lucide-log-out', disabled: signingOut.value, onSelect: signOut }]
] : [[
  { label: '登录', to: loginTo.value, icon: 'i-lucide-log-in' },
  { label: '创建账号', to: registerTo.value, icon: 'i-lucide-user-plus' }
]])

async function signOut() {
  signingOut.value = true
  try {
    await $fetch('/api/auth/logout', { method: 'POST' })
    emit('navigate')
    await refresh()
    await navigateTo('/', { replace: true })
  } catch (error) {
    toast.add({ title: getApiErrorMessage(error, { fallback: '退出失败，请重试' }), color: 'error' })
  } finally {
    signingOut.value = false
  }
}
</script>

<style scoped>
.mobile-account {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 14px;
  border-radius: 16px;
  font-size: 15px;
  background: var(--theme-surface);
}
.mobile-account-link { display: flex; min-width: 0; min-height: 44px; flex: 1; align-items: center; gap: 9px; font-weight: 600; letter-spacing: -.01em; }
.mobile-account-icon { font-size: 26px; color: var(--theme-accent); }
.mobile-register { display: flex; align-items: center; gap: 4px; min-height: 44px; color: var(--theme-text-soft); font-size: 13.5px; font-weight: 500; }
.mobile-account a:is(:hover, :focus-visible) { color: var(--theme-accent); }
.mobile-account-link > span { overflow-wrap: anywhere; }
.mobile-account-link small { display: block; color: var(--theme-text-muted); font-size: 11px; font-weight: 500; }
.desktop-account-trigger { --avatar-icon-size: 20px; }
.desktop-account-trigger .desktop-account-icon {
  width: var(--avatar-icon-size);
  height: var(--avatar-icon-size);
}
@media (max-width: 760px) { .desktop-account-trigger { display: none; } }
</style>
