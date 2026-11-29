import { useQueries } from '@tanstack/react-query'
import { autoMistingApi } from '../../devices/api/iot.api'
import { iotKeys, TELEMETRY_POLL_INTERVAL_MS } from '../../devices/hooks/useIoT'
import { useDocumentVisibility } from '../../../shared/hooks/use-document-visibility'
import { useRealtimeState } from '../../../shared/realtime/realtime-state'
import { toLatestEnvironment, type EnvironmentChartFloor } from '../utils/environment-history.utils'
import { displayEnvironment } from '../../devices/api/environment-display'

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
  return toLatestEnvironment(floors).map((fallback, index) => {
    const latest = queries[index]?.data
    return latest ? { ...fallback, ...displayEnvironment(latest),
      receivedAt: latest.receivedAt ?? latest.sensors.map(s => s.lastReceivedAt).filter((t): t is string => !!t).sort().at(-1) ?? null } : { ...fallback, receivedAt: null }
  })
}
