import { useQueries } from '@tanstack/react-query'
import { autoMistingApi } from '../../devices/api/iot.api'
import { iotKeys, TELEMETRY_POLL_INTERVAL_MS } from '../../devices/hooks/useIoT'
import { useDocumentVisibility } from '../../../shared/hooks/use-document-visibility'
import { useRealtimeState } from '../../../shared/realtime/realtime-state'
import { toLatestEnvironment, type EnvironmentChartFloor } from '../utils/environment-history.utils'
import { displayEnvironment, sensorMeasurementUsable } from '../../devices/api/environment-display'
import { formatDecimal } from '../../../shared/utils/number-format'
import type { FloorEnvironmentSensor } from '../../../types/iot'

function measurementRange(sensors: readonly FloorEnvironmentSensor[], metric: 'temperature' | 'humidity') {
  const values = sensors.filter(sensorMeasurementUsable).map(sensor => sensor[metric])
    .filter((value): value is number => value != null && Number.isFinite(value)
      && (metric === 'humidity' ? value >= 0 && value <= 100 : value >= -40 && value <= 125))
  if (values.length < 2) return 'Trung bình toàn trang trại'
  const unit = metric === 'temperature' ? '°C' : '%'
  return `Biên độ: ${formatDecimal(Math.min(...values))}${unit} – ${formatDecimal(Math.max(...values))}${unit}`
}

/** Current cards use latest state; historical charts keep their existing refresh cadence. */
export function useLiveFloorSummary(floors: readonly EnvironmentChartFloor[]) {
  const visible = useDocumentVisibility()
  const connected = useRealtimeState(state => state.connected)
  const queries = useQueries({ queries: floors.map(floor => ({
    queryKey: [...iotKeys.floor(floor.floorId), 'environment'],
    queryFn: () => autoMistingApi.getEnvironment(floor.floorId),
    enabled: visible && floor.floorId > 0,
    staleTime: connected ? Infinity : TELEMETRY_POLL_INTERVAL_MS,
    refetchInterval: visible && !connected ? TELEMETRY_POLL_INTERVAL_MS : false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  })) })
  const sensors = queries.flatMap(query => query.data?.sensors ?? [])
  const temperatureRange = measurementRange(sensors, 'temperature')
  const humidityRange = measurementRange(sensors, 'humidity')
  return toLatestEnvironment(floors).map((fallback, index) => {
    const latest = queries[index]?.data
    return latest ? { ...fallback, floorId: floors[index].floorId, temperatureRange, humidityRange, ...displayEnvironment(latest),
      receivedAt: latest.receivedAt ?? latest.sensors.map(s => s.lastReceivedAt).filter((t): t is string => !!t).sort().at(-1) ?? null } : { ...fallback, floorId: floors[index].floorId, temperatureRange, humidityRange, receivedAt: null }
  })
}
