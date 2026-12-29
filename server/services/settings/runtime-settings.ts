import { settingsDefaults } from './settings.schema'
import {
  getSettingsMap,
  aiSecretAliases,
  readAiSetting,
  parseEnabled,
  normalizeInteger,
  normalizeBoundedInteger
} from './settings-read'

export type AiProviderSettings = {
  apiKey: string
  baseUrl: string
  model: string
}

export type EmbeddingSettings = AiProviderSettings & {
  dimensions: number
}

export type RerankSettings = AiProviderSettings & {
  enabled: boolean
  topN: number
}

export type KnowledgeRuntimeSettings = {
  topK: number
  contextLimit: number
  systemPrompt: string
  noAnswerPrompt: string
  dailyUserLimit: number
  ipHourlyLimit: number
}

export async function getAiProviderSettings(): Promise<AiProviderSettings> {
  const settings = await getSettingsMap(['ai_api_key', 'ai_base_url', 'ai_model'])

  return {
    apiKey: readAiSetting(settings, 'ai_api_key', ...aiSecretAliases.ai_api_key),
    baseUrl: readAiSetting(settings, 'ai_base_url').replace(/\/+$/, ''),
    model: readAiSetting(settings, 'ai_model')
  }
}

export async function getEmbeddingSettings(): Promise<EmbeddingSettings> {
  const settings = await getSettingsMap([
    'ai_embedding_api_key',
    'ai_embedding_base_url',
    'ai_embedding_model',
    'ai_embedding_dimensions'
  ])
  return {
    apiKey: readAiSetting(settings, 'ai_embedding_api_key', ...aiSecretAliases.ai_embedding_api_key),
    baseUrl: readAiSetting(settings, 'ai_embedding_base_url').replace(/\/+$/, ''),
    model: readAiSetting(settings, 'ai_embedding_model'),
    dimensions: normalizeInteger(readAiSetting(settings, 'ai_embedding_dimensions'), 1536)
  }
}

export async function getRerankSettings(): Promise<RerankSettings> {
  const settings = await getSettingsMap([
    'ai_rerank_enabled',
    'ai_rerank_api_key',
    'ai_rerank_base_url',
    'ai_rerank_model',
    'ai_rerank_top_n'
  ])
  return {
    enabled: parseEnabled(readAiSetting(settings, 'ai_rerank_enabled')),
    apiKey: readAiSetting(settings, 'ai_rerank_api_key', ...aiSecretAliases.ai_rerank_api_key),
    baseUrl: readAiSetting(settings, 'ai_rerank_base_url').replace(/\/+$/, ''),
    model: readAiSetting(settings, 'ai_rerank_model'),
    topN: normalizeBoundedInteger(readAiSetting(settings, 'ai_rerank_top_n'), 8, 1, 20)
  }
}

export async function getKnowledgeRuntimeSettings(): Promise<KnowledgeRuntimeSettings> {
  const settings = await getSettingsMap([
    'rag_top_k', 'rag_context_limit', 'rag_system_prompt', 'rag_no_answer_prompt',
    'rag_daily_user_limit', 'rag_ip_hourly_limit'
  ])
  return {
    topK: normalizeBoundedInteger(settings.rag_top_k, 10, 1, 40),
    contextLimit: normalizeBoundedInteger(settings.rag_context_limit, 8, 1, 20),
    systemPrompt: settings.rag_system_prompt.trim() || settingsDefaults.rag_system_prompt,
    noAnswerPrompt: settings.rag_no_answer_prompt.trim() || settingsDefaults.rag_no_answer_prompt,
    dailyUserLimit: normalizeBoundedInteger(settings.rag_daily_user_limit, 20, 1, 10000),
    ipHourlyLimit: normalizeBoundedInteger(settings.rag_ip_hourly_limit, 60, 1, 100000)
  }
}
