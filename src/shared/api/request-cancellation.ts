import { isCancel } from 'axios'

export function isRequestCanceled(error: unknown): boolean {
  if (isCancel(error)) return true
  if (!error || typeof error !== 'object') return false
  const value = error as { code?: string; name?: string }
  return value.code === 'ERR_CANCELED' || value.name === 'AbortError' || value.name === 'CanceledError'
}
