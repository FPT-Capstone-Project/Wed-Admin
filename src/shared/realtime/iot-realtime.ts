import type { QueryClient, QueryKey } from '@tanstack/react-query'
import type { CultivationFloorMapping, FloorEnvironmentResponse, IotMaster, IotSensorsResponse } from '../../types/iot'
import type { AutoUpdated, IotMetadata, SensorUpdated, MasterStatusUpdated, SsrStateUpdated } from './socket-events'
import { timestamp, updateEnvironment } from './environment-cache.ts'

export class TelemetryOrder {
  private times = new Map<string, number>()
  private live = new Set<string>()
  clear() { this.times.clear(); this.live.clear() }
  accept(key: string, event: IotMetadata, allowRetained = false) {
    const time = timestamp(event.receivedAt)
    if (typeof event.retained !== 'boolean' || event.retained && (!allowRetained || this.live.has(key)) || !Number.isFinite(time) || time <= (this.times.get(key) ?? -Infinity)) return false
    this.times.set(key, time)
    if (!event.retained) this.live.add(key)
    return true
  }
}

export function createIotRealtime(client: QueryClient) {
  const order = new TelemetryOrder()
  const sensors = new Map<string, SensorUpdated>()
  const statuses = new Map<string, MasterStatusUpdated>()
  const pendingRuntimeMasters = new Set<string>()
  let timer: ReturnType<typeof setTimeout> | undefined
  let unsubscribe: (() => void) | undefined
  function apply(key: QueryKey) {
    if (key[0] !== 'iot') return
    if (key[1] === 'floors' && key[3] === 'environment') {
      client.setQueryData<FloorEnvironmentResponse | null>(key, old => {
        if (!old || !Array.isArray(old.sensors)) return undefined
        let next = old
        for (const event of sensors.values()) next = updateEnvironment(next, event)
        return next === old ? undefined : next
      })
    } else if (key[1] === 'sensors') {
      client.setQueryData<IotSensorsResponse>(key, old => {
        if (!old || !Array.isArray(old.sensors)) return undefined
        let next = old
        for (const event of sensors.values()) {
          if (event.masterId !== old.masterId) continue
          const previous = next.sensors.find(s => s.nodeId === event.nodeId && s.sensorId === event.sensorId)
          if (event.retained && previous?.retained === false && previous.ok && previous.lastReceivedAt) continue
          if (timestamp(event.receivedAt) <= timestamp(previous?.lastReceivedAt)) continue
          next = { ...next, sensors: [...next.sensors.filter(s => s !== previous), {
            masterId: event.masterId, nodeId: event.nodeId, sensorId: event.sensorId, ok: event.ok,
            temperature: event.temperature, humidity: event.humidity, retained: event.retained,
            lastReceivedAt: event.receivedAt, lastValidAt: event.ok ? event.receivedAt : previous?.lastValidAt ?? null, measuredAt: null,
          }] }
        }
        return next === old ? undefined : next
      })
    } else if (key[1] === 'masters') {
      client.setQueryData<IotMaster[]>(key, old => {
        const updated = old?.map(master => {
        let next = master
        const event = [...sensors.values()].filter(e => e.masterId === master.masterId && !e.retained).sort((a, b) => timestamp(b.receivedAt) - timestamp(a.receivedAt))[0]
        if (event && timestamp(event.receivedAt) > Math.max(timestamp(master.lastSeenAt), timestamp(master.statusReceivedAt))) next = { ...next, reportedStatus: 'online', lastSeenAt: event.receivedAt }
        const status = statuses.get(master.masterId)
        if (status && timestamp(status.receivedAt) > Math.max(timestamp(next.statusReceivedAt), timestamp(next.lastSeenAt))) next = { ...next, reportedStatus: status.status, statusReceivedAt: status.receivedAt, statusRetained: false }
        return next
        })
        return updated?.some((master, index) => master !== old?.[index]) ? updated : undefined
      })
    }
  }
  function listen() {
    if (unsubscribe) return
    // Reapply packets after an older in-flight REST response, without another request.
    unsubscribe = client.getQueryCache().subscribe(event => {
      if (event.type === 'updated' && event.action.type === 'success' && !event.action.manual) apply(event.query.queryKey)
    })
  }
  listen()
  function flush() {
    timer = undefined
    for (const query of client.getQueryCache().findAll({ queryKey: ['iot'] })) apply(query.queryKey)
    if (pendingRuntimeMasters.size) {
      const masters = client.getQueryData<IotMaster[]>(['iot', 'masters']) ?? []
      const floors = client.getQueryData<CultivationFloorMapping[]>(['iot', 'floors']) ?? []
      const ids = new Set(floors.filter(f => masters.some(m => m.id === f.master_id && pendingRuntimeMasters.has(m.masterId))).map(f => f.floor_id))
      void client.invalidateQueries({ predicate: q => q.queryKey[0] === 'iot' && q.queryKey[1] === 'auto-control-status' && ids.has(Number(q.queryKey[2])) })
      pendingRuntimeMasters.clear()
    }
  }
  function schedule() { listen(); if (!timer) timer = setTimeout(flush, 100) }
  return {
    auto: (event: AutoUpdated) => {
      if (!event || !Number.isSafeInteger(event.floorId) || event.floorId <= 0 || !['RUNNING', 'STOPPED', 'FAULT'].includes(event.status)) return
      void client.invalidateQueries({ predicate: query => query.queryKey[0] === 'iot' &&
        ['auto-control-status', 'auto-control-logs', 'auto-control-config', 'auto-control-suggestions'].includes(String(query.queryKey[1])) && query.queryKey[2] === event.floorId })
    },
    sensor: (e: SensorUpdated) => {
      if (!e || typeof e.masterId !== 'string' || !Number.isInteger(e.nodeId) || e.nodeId < 1 || e.nodeId > 247 || !Number.isInteger(e.sensorId) || e.sensorId < 1 || e.sensorId > 3 || typeof e.ok !== 'boolean') return
      if (e.ok && (!Number.isFinite(e.temperature) || e.temperature < -40 || e.temperature > 125 || !Number.isFinite(e.humidity) || e.humidity < 0 || e.humidity > 100)) return
      if (!e.ok && (e.temperature !== null || e.humidity !== null)) return
      const key = `${e.masterId}:sensor:${e.nodeId}:${e.sensorId}`
      if (!order.accept(key, e, true)) return
      const master = client.getQueryData<IotMaster[]>(['iot', 'masters'])?.find(m => m.masterId === e.masterId)
      if (!e.retained && master && master.reportedStatus !== 'online' &&
        timestamp(e.receivedAt) > Math.max(timestamp(master.lastSeenAt), timestamp(master.statusReceivedAt))) {
        pendingRuntimeMasters.add(e.masterId)
      }
      sensors.set(key, e); schedule()
    },
    status: (e: MasterStatusUpdated) => {
      if (e && typeof e.masterId === 'string' && ['online', 'offline'].includes(e.status) && order.accept(`${e.masterId}:status`, e)) {
        const master = client.getQueryData<IotMaster[]>(['iot', 'masters'])?.find(m => m.masterId === e.masterId)
        if (master?.reportedStatus !== e.status) pendingRuntimeMasters.add(e.masterId)
        statuses.set(e.masterId, e); schedule()
      }
    },
    ssr: (e: SsrStateUpdated) => {
      if (e && ['ON', 'OFF'].includes(e.state) && order.accept(`${e.masterId}:ssr:${e.channel}`, e)) { pendingRuntimeMasters.add(e.masterId); schedule() }
    },
    dispose: () => { clearTimeout(timer); timer = undefined; sensors.clear(); statuses.clear(); pendingRuntimeMasters.clear(); order.clear(); unsubscribe?.(); unsubscribe = undefined },
  }
}
