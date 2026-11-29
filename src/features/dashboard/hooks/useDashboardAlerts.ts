import { useMemo } from 'react'
import { useAllNotifications } from '../../notifications/hooks/useNotifications'
import { useFloorList } from '../../devices/hooks/useIoT'
import { buildOperationalAlerts } from '../../alerts/api/alert.api'

/** Device logs are loaded only by their dedicated views. */
export function useDashboardAlerts() {
  const notifications = useAllNotifications()
  const floors = useFloorList({ staleTime: 60_000 })
  const data = useMemo(() => buildOperationalAlerts({ logs: [], floors: floors.data ?? [], notifications: notifications.data?.items ?? [] }), [floors.data, notifications.data])
  return { data, isLoading: notifications.isLoading }
}
