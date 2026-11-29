import type { QueryClient } from '@tanstack/react-query'
import type { CultivationFloorMapping, IotMaster } from '../../types/iot'
import type { IotMetadata, SensorUpdated, MasterStatusUpdated, SsrStateUpdated } from './socket-events'

/** Retained arrivals are broker replays, not fresh measurements. */
export class TelemetryOrder {
  private times = new Map<string, number>()
  clear() { this.times.clear() }
  accept(key: string, event: IotMetadata) {
    const time = Date.parse(event.receivedAt)
    if (event.retained !== false || !Number.isFinite(time) || time <= (this.times.get(key) ?? -Infinity)) return false
    this.times.set(key, time)
    return true
  }
}

export function createIotRealtime(client: QueryClient) {
  const order = new TelemetryOrder()
  const pending = new Map<string, Set<'sensor' | 'status' | 'ssr'>>()
  let timer: ReturnType<typeof setTimeout> | undefined
  function flush() {
    timer = undefined
    const masters = client.getQueryData<IotMaster[]>(['iot', 'masters']) ?? []
    const floors = client.getQueryData<CultivationFloorMapping[]>(['iot', 'floors']) ?? []
    for (const [masterId, kinds] of pending) {
      const master = masters.find(m => m.masterId === masterId)
      const floorIds = new Set(floors.filter(f => f.master_id === master?.id).map(f => f.floor_id))
      // Only current state queries. Never invalidate sensor/history/chart/log queries per packet.
      void client.invalidateQueries({ predicate: q => {
        const k = q.queryKey
        if (k[0] !== 'iot') return false
        if (kinds.has('status') && k[1] === 'masters') return true
        if (kinds.has('sensor') && k[1] === 'sensors' && k[2] === masterId) return true
        if (kinds.has('sensor') && k[1] === 'floors' && floorIds.has(Number(k[2])) && k[3] === 'environment') return true
        return kinds.has('ssr') && k[1] === 'auto-control-status' && floorIds.has(Number(k[2]))
      } })
    }
    pending.clear()
  }
  function schedule(kind: 'sensor' | 'status' | 'ssr', key: string, event: IotMetadata) {
    if (!event || typeof event.masterId !== 'string' || !order.accept(key, event)) return
    const kinds = pending.get(event.masterId) ?? new Set()
    kinds.add(kind); pending.set(event.masterId, kinds)
    if (!timer) timer = setTimeout(flush, 1000)
  }
  return {
    sensor: (e: SensorUpdated) => {
      if (!e || typeof e.ok !== 'boolean' || !Number.isInteger(e.nodeId) || !Number.isInteger(e.sensorId)) return
      if (e.ok && (!Number.isFinite(e.temperature) || !Number.isFinite(e.humidity))) return
      if (!e.ok && (e.temperature !== null || e.humidity !== null)) return
      schedule('sensor', `${e.masterId}:sensor:${e.nodeId}:${e.sensorId}`, e)
    },
    status: (e: MasterStatusUpdated) => { if (e && ['online', 'offline'].includes(e.status)) schedule('status', `${e.masterId}:status`, e) },
    ssr: (e: SsrStateUpdated) => { if (e && ['ON', 'OFF'].includes(e.state)) schedule('ssr', `${e.masterId}:ssr:${e.channel}`, e) },
    dispose: () => { clearTimeout(timer); timer = undefined; pending.clear(); order.clear() },
  }
}
