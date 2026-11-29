import type { AutoMistingConfiguration, FloorEnvironmentResponse } from '../../../types/iot'
import { displayEnvironment } from './environment-display.ts'

const record = (v: unknown): Record<string, unknown> | null => v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : null
const text = (v: unknown) => typeof v === 'string' && v.trim() ? v : null
function number(v: unknown): number | null {
  if (v == null || typeof v === 'boolean' || typeof v === 'string' && !v.trim()) return null
  return (typeof v === 'number' || typeof v === 'string') && Number.isFinite(Number(v)) ? Number(v) : null
}
export function normalizeFloorEnvironment(raw: unknown): FloorEnvironmentResponse | null {
  const envelope = record(raw)
  if (!envelope) return null
  const obj = record(envelope.data) ?? record(envelope.content) ?? envelope
  const environment: FloorEnvironmentResponse = {
    masterId: text(obj.masterId) ?? '', nodeId: number(obj.nodeId) ?? 0, receivedAt: text(obj.receivedAt),
    avgHumidity: number(obj.averageHumidity ?? obj.avgHumidity), avgTemperature: number(obj.averageTemperature ?? obj.avgTemperature),
    spread: number(obj.spread ?? obj.spreadPercent), temperatureSpread: number(obj.temperatureSpread),
    healthy: typeof obj.healthy === 'boolean' ? obj.healthy : null, reason: text(obj.reason),
    thresholds: record(obj.thresholds) as unknown as AutoMistingConfiguration | null,
    sensors: (Array.isArray(obj.sensors) ? obj.sensors : []).map(value => {
      const s = record(value) ?? {}, ok = s.is_valid ?? s.ok
      return { sensorId: number(s.sensorId ?? s.sensor_address ?? s.id) ?? 0,
        lastReceivedAt: text(s.lastReceivedAt ?? s.last_received_at), ok: typeof ok === 'boolean' ? ok : undefined,
        humidity: number(s.humidity), temperature: number(s.temperature), valid: s.valid === true,
        ageMs: number(s.ageMs), retained: s.retained === true }
    }),
  }
  const display = displayEnvironment(environment)
  return { ...environment, avgTemperature: display.temperature, avgHumidity: display.humidity }
}
