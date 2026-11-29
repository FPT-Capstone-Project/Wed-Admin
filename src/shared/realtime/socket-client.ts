import { io, type Socket } from 'socket.io-client'
import { normalizeApiBaseUrl } from '../api/api-config'
import type { ClientToServerEvents, ServerToClientEvents } from './socket-events'

export type RealtimeSocket = Socket<ServerToClientEvents, ClientToServerEvents>
export function resolveSocketUrl(env: { DEV?: boolean; VITE_API_BASE_URL?: string }): string | undefined {
  if (env.DEV) return undefined // same origin through Vite's /socket.io proxy
  const value = normalizeApiBaseUrl(env.VITE_API_BASE_URL ?? '')
  return value ? new URL(value).origin : undefined
}
export function createSocketClient(): RealtimeSocket {
  return io(resolveSocketUrl(import.meta.env), { autoConnect: false })
}
