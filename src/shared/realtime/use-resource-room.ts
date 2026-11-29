import { useContext, useEffect } from 'react'
import { RealtimeContext } from './realtime-context'
import type { ResourceRoomRequest } from './socket-events'

export function useResourceRoom(type: ResourceRoomRequest['type'], id: number | null | undefined, enabled = true) {
  useResourceRooms(type, [id], enabled)
}
export function useResourceRooms(type: ResourceRoomRequest['type'], ids: readonly (number | null | undefined)[], enabled = true) {
  const registry = useContext(RealtimeContext)
  const key = [...new Set(ids.filter((id): id is number => Number.isSafeInteger(id) && Number(id) > 0))].sort((a, b) => a - b).join(',')
  useEffect(() => {
    if (!enabled || !registry || !key) return
    const releases = key.split(',').map(id => registry.acquire({ type, id: Number(id) }))
    return () => releases.forEach(release => release())
  }, [registry, type, key, enabled])
}
