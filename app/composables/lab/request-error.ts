import { getApiErrorMessage } from '~/utils/api-error'

export function getLabApiErrorMessage(error: unknown, fallback: string, authMessage?: string) {
  return getApiErrorMessage(error, {
    fallback,
    unauthorized: authMessage,
    forbidden: authMessage
  })
}
