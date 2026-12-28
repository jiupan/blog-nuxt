<template>
  <main class="auth-page">
    <section class="auth-card" data-page-enter="0">
      <div class="auth-art" aria-hidden="true">
        <svg class="auth-blob" viewBox="0 0 200 200">
          <path
            fill="currentColor"
            d="M47.7,-57.2C59.9,-46.8,66.8,-30.3,71.2,-13.2C75.5,3.9,77.3,21.6,69.5,35.1C61.6,48.6,44.1,57.9,26.6,62.8C9.1,67.7,-8.4,68.2,-23.7,62.5C-39,56.8,-52.1,44.9,-61.8,29.8C-71.5,14.7,-77.8,-3.6,-74.2,-19.9C-70.6,-36.2,-57.1,-50.5,-42.2,-60.1C-27.3,-69.7,-11,-74.6,3.6,-78.9C18.2,-83.2,35.5,-67.6,47.7,-57.2Z"
            transform="translate(100 100)"
          />
        </svg>
        <div class="auth-art-content">
          <span class="auth-art-icon">
            <UIcon name="i-lucide-book-open" />
          </span>
          <h2>把想法整理成可以继续生长的文字。</h2>
          <p>登录后继续使用 Lab、站内 AI 和内容工具。</p>
        </div>
      </div>

      <div class="auth-panel">
        <NuxtLink :to="hasRedirect ? redirectTarget : '/'" class="auth-back">
          <UIcon name="i-lucide-arrow-left" />
          {{ hasRedirect ? '返回原页面' : '返回博客' }}
        </NuxtLink>

        <div class="auth-heading">
          <NuxtLink to="/" class="auth-brand">Dyu<span>.</span></NuxtLink>
          <h1>欢迎回来</h1>
          <p>登录账号，继续你的写作与实验。</p>
        </div>

        <form class="auth-form" @submit.prevent="login">
          <label class="auth-field">
            <span>账号</span>
            <input
              v-model="form.username"
              autocomplete="username"
              type="text"
              placeholder="用户名或邮箱"
              required
            >
          </label>

          <label class="auth-field">
            <span>密码</span>
            <div class="auth-password">
              <input
                v-model="form.password"
                :type="showPassword ? 'text' : 'password'"
                autocomplete="current-password"
                placeholder="请输入密码"
                required
              >
              <button
                type="button"
                aria-label="切换密码显示"
                @click="showPassword = !showPassword"
              >
                <UIcon :name="showPassword ? 'i-lucide-eye' : 'i-lucide-eye-off'" />
              </button>
            </div>
          </label>

          <UAlert
            v-if="errorMessage"
            color="error"
            variant="soft"
            :description="errorMessage"
          />

          <button type="submit" class="auth-submit" :disabled="pending">
            <span>{{ pending ? '登录中...' : '登录' }}</span>
            <UIcon v-if="!pending" name="i-lucide-arrow-right" />
            <UIcon v-else name="i-lucide-loader-2" class="auth-spin" />
          </button>
        </form>

        <p class="auth-switch">
          还没有账号？
          <NuxtLink :to="registerLink">注册</NuxtLink>
          <span aria-hidden="true"> · </span>
          <NuxtLink to="/account/forgot">忘记密码</NuxtLink>
        </p>
      </div>
    </section>
  </main>
</template>

<script setup lang="ts">
import '~/assets/css/auth-page.css'
import { getApiErrorMessage } from '~/utils/api-error'
import { resolveAuthRedirect } from '~/utils/auth-redirect'

definePageMeta({
  layout: 'standalone'
})

const route = useRoute()
const hasRedirect = computed(() => typeof route.query.redirect === 'string')
const redirectTarget = computed(() => resolveAuthRedirect(route.query.redirect))
const registerLink = computed(() => hasRedirect.value
  ? { path: '/register', query: { redirect: redirectTarget.value } }
  : { path: '/register' })
const { data: sessionData } = await useFetch('/api/auth/me')

if (sessionData.value?.data.user) {
  await navigateTo(redirectTarget.value, { replace: true })
}

const form = reactive({
  username: '',
  password: ''
})

const pending = ref(false)
const errorMessage = ref('')
const showPassword = ref(false)

async function login() {
  pending.value = true
  errorMessage.value = ''

  try {
    await $fetch('/api/auth/login', {
      method: 'POST',
      body: form
    })
    await refreshNuxtData('site-account')
    await navigateTo(redirectTarget.value, { replace: true })
  } catch (error: unknown) {
    errorMessage.value = getApiErrorMessage(error, { fallback: '登录失败' })
  } finally {
    pending.value = false
  }
}
</script>
