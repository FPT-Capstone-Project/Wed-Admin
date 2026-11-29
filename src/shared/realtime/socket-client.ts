import { io, type Socket } from 'socket.io-client'
import { resolveSocketUrl } from './socket-url'
export { resolveSocketUrl } from './socket-url'
import type { ClientToServerEvents, ServerToClientEvents } from './socket-events'

export type RealtimeSocket = Socket<ServerToClientEvents, ClientToServerEvents>
export function createSocketClient(): RealtimeSocket {
  return io(resolveSocketUrl(import.meta.env), { autoConnect: false })
}
