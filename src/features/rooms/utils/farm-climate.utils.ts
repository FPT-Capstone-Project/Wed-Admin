import { getClimateDirection, getClimateTone, type ClimateTone } from './climate-tone.utils.ts'
import {
  evaluateTemperature, evaluateHumidity, type ClimateThresholds,
} from './tray-climate.utils.ts'

export interface FloorClimatePoint {
  floorName: string
  temperature: number | null
  humidity: number | null
  thresholds: ClimateThresholds | null
}

/** Display adapter only: never substitute guessed cultivation thresholds. */
export function climateThresholdsFromConfig(config: {
  temperature_min?: number | null
  temperature_max?: number | null
  humidity_min?: number | null
  humidity_max?: number | null
} | null | undefined): ClimateThresholds | null {
  if (!config) return null
  const finite = (value: number | null | undefined) =>
    value != null && Number.isFinite(value) ? value : null
  return {
    tempMin: finite(config.temperature_min), tempMax: finite(config.temperature_max),
    humidityMin: finite(config.humidity_min), humidityMax: finite(config.humidity_max),
  }
}

export interface FarmClimateSummary {
  value: number | null
  tone: ClimateTone
  label: string
  missingCount: number
  coverageNote: string
  details: string[]
}

export function summarizeFarmClimate(
  points: readonly FloorClimatePoint[],
  metric: 'temperature' | 'humidity',
): FarmClimateSummary {
  const values = points.flatMap(point => {
    const value = point[metric]
    return value != null && Number.isFinite(value) ? [value] : []
  })
  const readings = points.map(point => ({
    point,
    reading: (metric === 'temperature' ? evaluateTemperature : evaluateHumidity)(point[metric], point.thresholds),
  }))
  const assessed = readings.filter(({ reading }) => getClimateDirection(reading) !== 'unknown')
  const missingCount = points.length - assessed.length
  const harmful = assessed.filter(({ reading }) => getClimateTone(metric, getClimateDirection(reading)) === 'danger')
  const tone: ClimateTone = harmful.length ? 'danger' : assessed.length ? 'ok' : 'muted'
  const details = assessed.filter(({ reading }) => ['high', 'low'].includes(getClimateDirection(reading))).map(({ point, reading }) => {
    const high = getClimateDirection(reading) === 'high'
    return `${point.floorName}: ${reading.value} ${high ? '>' : '<'} ${high ? reading.max : reading.min}${metric === 'temperature' ? '°C' : '%RH'}`
  })
  return {
    value: values.length ? Math.round(values.reduce((sum, value) => sum + value, 0) / values.length * 10) / 10 : null,
    tone,
    label: tone === 'danger' ? 'Có tầng vượt ngưỡng' : tone === 'ok' ? (metric === 'temperature' ? 'Ổn định' : 'Tối ưu') : values.length ? 'Chưa có ngưỡng đánh giá' : 'Chưa đủ thông tin',
    details,
    coverageNote: missingCount ? `${assessed.length}/${points.length} tầng có đủ dữ liệu đánh giá` : '',
    missingCount,
  }
}
