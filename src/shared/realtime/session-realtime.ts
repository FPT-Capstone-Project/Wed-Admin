import type { QueryClient, QueryKey } from '@tanstack/react-query'
import type { SessionChange, SessionUpdated } from './socket-events'

export const SESSION_GROUPS = {
  growth: ['TRAYS_ASSIGNED', 'GROWTH_UPDATED', 'HARVEST_READINESS_CHANGED', 'STAGE_CHANGED', 'SESSION_CANCELLED'],
  tray: ['TRAY_INSPECTION_RECORDED', 'TRAY_INSPECTION_UPDATED', 'TRAY_INSPECTION_IMAGE_ADDED'],
  spawn: ['SPAWN_INSPECTION_RECORDED', 'SPAWN_INSPECTION_UPDATED', 'SPAWN_INSPECTION_IMAGE_ADDED', 'SPAWN_REPLACEMENT_ISSUED'],
  harvest: ['HARVEST_STARTED', 'HARVEST_YIELD_RECORDED', 'HARVEST_COMPLETED', 'HARVEST_HANDOVER_COMPLETED'],
} as const satisfies Record<string, readonly SessionChange[]>

/** Existing query key layouts; details stay scoped, collection caches are marked stale. */
export function sessionQueryMatches(key: QueryKey, event: SessionUpdated): boolean {
  const { sessionId: id, changeType: change } = event
  const groups = Object.entries(SESSION_GROUPS).filter(([, values]) => (values as readonly string[]).includes(change)).map(([group]) => group)
  if (!groups.length) return false
  const [root, kind, resource] = key
  if (root === 'admin-cultivation-sessions' || root === 'farm-session-views') {
    if (kind === 'detail' || kind === 'progress') return resource === id
    return true
  }
  if (root === 'session-growth-status') return kind === id
  if (root === 'farm') {
    if (kind === 'session') return resource === id
    if (kind === 'spawn-inspections') return groups.includes('spawn') && resource === id
    return kind === 'sessions'
  }
  if (root === 'session-inspections') return (groups.includes('tray') || event.growthSynchronized === true) && resource === id
  if (root === 'cultivation-batches') return true
  if (root === 'cultivation') return groups.some(g => g === 'growth' || g === 'harvest')
  // Events deliberately contain no orderId. Refresh active order views; hidden ones stay stale.
  if (root === 'orders' || root === 'admin-orders' || root === 'customer-orders') return true
  if (root === 'harvests' || root === 'harvest-requests') return groups.includes('harvest')
  return false
}

export function createSessionRealtime(client: QueryClient) {
  const pending = new Map<string, SessionUpdated>()
  let timer: ReturnType<typeof setTimeout> | undefined
  function dispose() { clearTimeout(timer); timer = undefined; pending.clear() }
  return {
    updated(event: SessionUpdated) {
      if (!event || !Number.isSafeInteger(event.sessionId) || event.sessionId <= 0 || !Object.values(SESSION_GROUPS).some(values => (values as readonly string[]).includes(event.changeType))) return
      pending.set(`${event.sessionId}:${event.changeType}`, event)
      if (!timer) timer = setTimeout(() => {
        const events = [...pending.values()]; pending.clear(); timer = undefined
        void client.invalidateQueries({ predicate: query => events.some(event => sessionQueryMatches(query.queryKey, event)) })
      }, 350)
    },
    dispose,
  }
}

export function refreshNotifications(client: QueryClient) {
  return client.invalidateQueries({ queryKey: ['notifications'] })
}
