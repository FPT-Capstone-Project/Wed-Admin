import type { FloorEnvironmentResponse } from '../../types/iot'
import type { SensorUpdated } from './socket-events'
import { displayEnvironment } from '../../features/devices/api/environment-display.ts'

export function timestamp(value: string | null | undefined): number {
  const ms = value ? Date.parse(value) : NaN
  return Number.isFinite(ms) ? ms : -Infinity
}

/** Only telemetry state is derived here, never actuation or automation outcomes. */
export function updateEnvironment(old: FloorEnvironmentResponse, event: SensorUpdated, now = Date.now()): FloorEnvironmentResponse {
  if (old.masterId !== event.masterId || old.nodeId !== event.nodeId) return old
  const previous = old.sensors.find(sensor => sensor.sensorId === event.sensorId)
  if (event.retained && previous?.retained === false && previous.ok !== false && previous.lastReceivedAt) return old
  if (timestamp(event.receivedAt) <= timestamp(previous?.lastReceivedAt)) return old
  const next = {
    sensorId: event.sensorId, humidity: event.humidity, temperature: event.temperature,
    ok: event.ok, online: !event.retained, valid: event.ok && !event.retained, retained: event.retained,
    lastReceivedAt: event.receivedAt, ageMs: Math.max(0, now - timestamp(event.receivedAt)),
  }
  const maxAge = old.thresholds?.sensor_max_age_ms ?? 20_000
  const sensors = [...old.sensors.filter(sensor => sensor.sensorId !== event.sensorId), next].sort((a, b) => a.sensorId - b.sensorId).map(sensor => {
    const age = Number.isFinite(timestamp(sensor.lastReceivedAt)) ? now - timestamp(sensor.lastReceivedAt) : sensor.ageMs
    const valid = (sensor.ok ?? sensor.valid) && !sensor.retained && age != null && age >= 0 && age <= maxAge
      && sensor.humidity != null && Number.isFinite(sensor.humidity) && sensor.humidity >= 0 && sensor.humidity <= 100
    return { ...sensor, ageMs: age, valid }
  })
  const good = sensors.filter(sensor => sensor.valid)
  const humidities = good.map(sensor => sensor.humidity as number)
  const temperatures = good.map(sensor => sensor.temperature).filter((n): n is number => n != null && Number.isFinite(n) && n >= -40 && n <= 80)
  const spread = (values: number[]) => values.length ? Math.max(...values) - Math.min(...values) : null
  const humiditySpread = spread(humidities), temperatureSpread = spread(temperatures)
  const required = old.thresholds?.required_valid_sensors ?? 3
  const dataReason = good.length < required ? 'Dữ liệu cảm biến bị thiếu, không hợp lệ, là bản tin lưu giữ hoặc đã quá cũ'
    : old.thresholds?.cooling_enabled && temperatures.length < required ? 'Dữ liệu cảm biến nhiệt độ bị thiếu hoặc không hợp lệ' : null
  const spreadReason = humiditySpread != null && old.thresholds && humiditySpread > old.thresholds.max_sensor_spread_percent ? 'Chênh lệch độ ẩm giữa các cảm biến vượt ngưỡng cho phép'
    : old.thresholds?.cooling_enabled && temperatureSpread != null && temperatureSpread > (old.thresholds.max_temperature_spread_c ?? Infinity) ? 'Chênh lệch nhiệt độ giữa các cảm biến vượt ngưỡng cho phép' : null
  const display = displayEnvironment({ ...old, sensors, avgHumidity: null, avgTemperature: null })
  return { ...old, sensors, receivedAt: timestamp(event.receivedAt) > timestamp(old.receivedAt) ? event.receivedAt : old.receivedAt,
    avgHumidity: display.humidity, avgTemperature: display.temperature, spread: humiditySpread, temperatureSpread,
    healthy: !dataReason && !spreadReason, reason: dataReason ?? spreadReason }
}
