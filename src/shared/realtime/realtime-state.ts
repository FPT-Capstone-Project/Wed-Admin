import { create } from 'zustand'
import type { PresenceSnapshot, PresenceUpdated } from './socket-events'

interface RealtimeState { connected: boolean; presenceReady: boolean; onlineUserIds: ReadonlySet<number> }
export const useRealtimeState = create<RealtimeState>(() => ({ connected: false, presenceReady: false, onlineUserIds: new Set() }))
export function resetRealtimeState() { useRealtimeState.setState({ connected: false, presenceReady: false, onlineUserIds: new Set() }) }
export function applyPresenceSnapshot(event: PresenceSnapshot) {
  if (!event || !Array.isArray(event.userIds)) return
  useRealtimeState.setState({ presenceReady: true, onlineUserIds: new Set(event.userIds.filter(id => Number.isSafeInteger(id) && id > 0)) })
}
export function applyPresenceUpdate(event: PresenceUpdated) {
  if (!event || !Number.isSafeInteger(event.userId) || event.userId <= 0 || typeof event.online !== 'boolean') return
  useRealtimeState.setState(state => {
    const ids = new Set(state.onlineUserIds)
    if (event.online) ids.add(event.userId); else ids.delete(event.userId)
    return { onlineUserIds: ids }
  })
}
