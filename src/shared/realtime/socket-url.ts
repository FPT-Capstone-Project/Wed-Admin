/** Dev routes both HTTP polling and WebSocket transport through the Vite proxy. */
export function resolveSocketUrl(env: { DEV?: boolean; VITE_API_BASE_URL?: string }): string | undefined {
  if (env.DEV) return undefined
  const raw = (env.VITE_API_BASE_URL ?? '').trim()
  if (!raw) return undefined
  const value = raw.replace(/\/+$/, '').replace(/\/api$/i, '')
  const url = new URL(value)
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) throw new Error('Cấu hình kết nối không hợp lệ')
  return url.origin
}
