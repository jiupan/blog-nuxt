import { generatePostSummary } from './summary.service'
import { generateSeoCheckAdvice } from './seo-check-advice.service'
import { generateSeoMeta } from './seo-meta.service'
import { generateWritingAssistant } from './writing-assistant.service'
import { runSeoRuleCheck } from '../seo-check/seo-check.service'
import { editorPostContext, publishedPostContext, writingOptions } from './post-context'
import type { EditorPostInput, EditorSeoInput } from './post-input.schema'
import type { AiPostInput } from './types'

export async function summarizeDraft(input: EditorPostInput) {
  return generatePostSummary(await editorPostContext(input))
}

export async function summarizePublishedPost(postId: number) {
  const { post, context } = await publishedPostContext(postId)
  return { post, result: await generatePostSummary(context) }
}

export async function generateDraftSeo(input: EditorPostInput) {
  return generateSeoMeta(await editorPostContext(input))
}

export async function analyzeDraft(input: EditorPostInput) {
  const [context, options] = await Promise.all([editorPostContext(input), writingOptions()])
  return generateWritingAssistant(context, options)
}

export async function analyzePublishedPost(postId: number) {
  const { context } = await publishedPostContext(postId)
  return generateWritingAssistant(context, await writingOptions())
}

async function checkSeo(input: EditorSeoInput, context: AiPostInput) {
  const rules = runSeoRuleCheck(input)
  const advice = await generateSeoCheckAdvice({
    ...context, seoTitle: input.seoTitle, seoDescription: input.seoDescription
  }, rules)
  return { ...rules, advice }
}

export async function checkDraftSeo(input: EditorSeoInput) {
  return checkSeo(input, await editorPostContext(input))
}

export async function checkPublishedSeo(postId: number) {
  const { input, context } = await publishedPostContext(postId)
  return checkSeo(input, context)
}
