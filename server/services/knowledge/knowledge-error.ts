export function getKnowledgeErrorMessage(error: unknown) {
  return error instanceof Error ? error.message.slice(0, 2000) : '未知同步错误'
}
