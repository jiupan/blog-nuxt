import { useAdminUnsavedChanges } from '~/composables/useAdminUnsavedChanges'
import type { ApiResult } from '~~/types/api'
import { aiSecretKeys, embeddingDimensions, type AiRuntimeValues, type AiSecretKey, type AiSecretStatuses } from '~~/types/dto/settings'
import { getApiErrorMessage } from '~/utils/api-error'

const configDefaults = {
  ai_base_url: 'https://api.deepseek.com',
  ai_model: 'deepseek-v4-flash',
  ai_embedding_base_url: 'https://api.openai.com/v1',
  ai_embedding_model: 'text-embedding-3-small',
  ai_rerank_enabled: 'false',
  ai_rerank_base_url: 'https://api.cohere.com/v2',
  ai_rerank_model: 'rerank-v3.5',
  ai_rerank_top_n: '8',
  rag_top_k: '10',
  rag_context_limit: '8',
  rag_system_prompt: '',
  rag_no_answer_prompt: '',
  rag_daily_user_limit: '20',
  rag_ip_hourly_limit: '60'
}

export type KnowledgeSettingsPayload = typeof configDefaults & {
  aiSecretStatus: AiSecretStatuses
  aiRuntime: AiRuntimeValues
}

export function useKnowledgeConfig(
  settingsData: Ref<ApiResult<KnowledgeSettingsPayload> | undefined | null>,
  configError: Ref<unknown>,
  refreshConfig: () => Promise<void>
) {
  const toast = useToast()
  const configForm = reactive({ ...configDefaults })
  const savedConfig = shallowRef({ ...configForm })

  const invalidDimensions = computed(() => {
    const runtime = settingsData.value?.data.aiRuntime.ai_embedding_dimensions
    return runtime && runtime.value !== embeddingDimensions ? runtime : undefined
  })

  function loadConfig(settings: KnowledgeSettingsPayload) {
    for (const key of Object.keys(configForm) as (keyof typeof configForm)[]) {
      configForm[key] = settings[key] ?? configForm[key]
    }
    savedConfig.value = { ...configForm }
  }

  if (settingsData.value?.data) loadConfig(settingsData.value.data)
  const emptySecretDrafts: Record<AiSecretKey, string | null> = {
    ai_api_key: '',
    ai_embedding_api_key: '',
    ai_rerank_api_key: ''
  }
  const secretDrafts = reactive({ ...emptySecretDrafts })

  const savingConfig = ref(false)
  const configSaveError = ref('')

  const configTabs = [
    {
      label: '对话模型',
      value: 'chat',
      icon: 'i-lucide-message-square-text',
      keys: ['ai_base_url', 'ai_model', 'ai_api_key'],
      description: '用于知识库问答以及摘要、SEO、写作助手等生成能力。'
    },
    {
      label: 'Embedding',
      value: 'embedding',
      icon: 'i-lucide-brain-circuit',
      keys: ['ai_embedding_base_url', 'ai_embedding_model', 'ai_embedding_api_key'],
      description: '将博客文章和上传文件转换为语义检索向量。'
    },
    {
      label: 'Rerank',
      value: 'rerank',
      icon: 'i-lucide-list-filter',
      keys: ['ai_rerank_enabled', 'ai_rerank_base_url', 'ai_rerank_model', 'ai_rerank_top_n', 'ai_rerank_api_key'],
      description: '对混合检索候选结果二次排序，减少问答上下文噪声。'
    },
    {
      label: 'RAG 策略',
      value: 'rag',
      icon: 'i-lucide-sliders-horizontal',
      keys: ['rag_top_k', 'rag_context_limit', 'rag_system_prompt', 'rag_no_answer_prompt', 'rag_daily_user_limit', 'rag_ip_hourly_limit'],
      description: '控制召回、上下文、问答提示词和访问限额。'
    }
  ] as const satisfies readonly { label: string; value: string; icon: string; description: string; keys: readonly (keyof typeof configForm | AiSecretKey)[] }[]
  const changedConfigTabs = computed(() => configTabs.filter(tab => tab.keys.some(key =>
    key in secretDrafts
      ? secretDrafts[key as AiSecretKey] !== emptySecretDrafts[key as AiSecretKey]
      : configForm[key as keyof typeof configForm] !== savedConfig.value[key as keyof typeof configForm]
  )))
  const activeConfigTab = ref<(typeof configTabs)[number]['value']>('chat')
  const currentConfigTab = computed(
    () => configTabs.find((item) => item.value === activeConfigTab.value) || configTabs[0]
  )

  const {
    isDirty: configDirty,
    markSaved: markConfigSaved
  } = useAdminUnsavedChanges(() => ({ settings: configForm, secrets: secretDrafts }))

  function resetConfig() {
    if (savingConfig.value) return
    Object.assign(configForm, savedConfig.value)
    Object.assign(secretDrafts, emptySecretDrafts)
    configSaveError.value = ''
  }

  async function saveConfig(repairDimensions = false) {
    if (savingConfig.value || configError.value || !settingsData.value) return
    const repair = invalidDimensions.value?.source === 'database'
    if (repairDimensions ? !repair : !configDirty.value) return
    const submittedSettings = { ...configForm }
    const changedSettings = Object.fromEntries(
      Object.entries(submittedSettings).filter(([key, value]) => savedConfig.value[key as keyof typeof configForm] !== value)
    )
    const submittedSecrets = { ...secretDrafts }
    const secretChanges = aiSecretKeys.filter(key => submittedSecrets[key] === null || submittedSecrets[key]?.trim())
    savingConfig.value = true
    configSaveError.value = ''
    try {
      await $fetch('/api/admin/knowledge/config', {
        method: 'PUT',
        body: {
          ...(repairDimensions ? {} : changedSettings),
          ...(repair ? { ai_embedding_dimensions: embeddingDimensions } : {}),
          ...(repairDimensions ? {} : Object.fromEntries(secretChanges.map(key => [key, submittedSecrets[key]])))
        }
      })
      if (!repairDimensions) {
        for (const key of aiSecretKeys) {
          const status = settingsData.value?.data.aiSecretStatus?.[key]
          if (status && secretChanges.includes(key)) status.stored = submittedSecrets[key] !== null
          if (secretDrafts[key] === submittedSecrets[key]) secretDrafts[key] = ''
        }
        savedConfig.value = submittedSettings
        markConfigSaved(JSON.stringify({ settings: submittedSettings, secrets: emptySecretDrafts }))
      }
      toast.add({ id: 'knowledge-config-save', title: repairDimensions ? '向量维度已修正' : 'AI 模型与检索配置已保存', color: 'success' })
      await refreshConfig()
    } catch (error: unknown) {
      configSaveError.value = getApiErrorMessage(error, { fallback: '保存配置失败，请重试。' })
    } finally {
      savingConfig.value = false
    }
  }

  async function reloadConfig() {
    await refreshConfig()
    if (!settingsData.value?.data) return
    loadConfig(settingsData.value.data)
    Object.assign(secretDrafts, emptySecretDrafts)
    markConfigSaved()
  }

  return {
    configForm,
    secretDrafts,
    invalidDimensions,
    savingConfig,
    configSaveError,
    configTabs,
    changedConfigTabs,
    activeConfigTab,
    currentConfigTab,
    configDirty,
    resetConfig,
    saveConfig,
    reloadConfig
  }
}
