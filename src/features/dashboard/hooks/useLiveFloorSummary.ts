import { useQueries } from '@tanstack/react-query'
import { autoMistingApi } from '../../devices/api/iot.api'
import { iotKeys, TELEMETRY_POLL_INTERVAL_MS } from '../../devices/hooks/useIoT'
import { useDocumentVisibility } from '../../../shared/hooks/use-document-visibility'
import { toLatestEnvironment, type EnvironmentChartFloor } from '../utils/environment-history.utils'

/** Current cards use latest state; historical charts keep their existing refresh cadence. */
export function useLiveFloorSummary(floors: readonly EnvironmentChartFloor[]) {
  const visible = useDocumentVisibility()
  const queries = useQueries({ queries: floors.map(floor => ({
    queryKey: [...iotKeys.floor(floor.floorId), 'environment'],
    queryFn: () => autoMistingApi.getEnvironment(floor.floorId),
    enabled: visible && floor.floorId > 0,
    staleTime: TELEMETRY_POLL_INTERVAL_MS,
    refetchInterval: visible ? TELEMETRY_POLL_INTERVAL_MS : false,
  })) })
  return toLatestEnvironment(floors).map((fallback, index) => {
    const latest = queries[index]?.data
    return latest ? { ...fallback, temperature: latest.avgTemperature, humidity: latest.avgHumidity } : fallback
  })
}
