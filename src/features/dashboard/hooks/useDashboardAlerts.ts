import { useMemo } from 'react'
import { useNotifications, notificationKeys } from '../../notifications/hooks/useNotifications'
import { useFloorList } from '../../devices/hooks/useIoT'
import { buildOperationalAlerts } from '../../alerts/api/alert.api'

/** Device logs are loaded only by their dedicated views. */
export function useDashboardAlerts() {
  // Dùng cùng cache với chuông/thông báo; event Socket.IO invalidate prefix này.
  const notifications = useNotifications({ page: 1, pageSize: 20 }, { queryKey: notificationKeys.list({ page: 1, pageSize: 20 }) })
  const floors = useFloorList({ staleTime: 60_000 })
  const data = useMemo(() => buildOperationalAlerts({ logs: [], floors: floors.data ?? [], notifications: notifications.data?.items ?? [] }), [floors.data, notifications.data])
  return { data, pendingCount: notifications.data?.unreadCount ?? 0, totalCount: notifications.data?.pagination?.total ?? 0, isLoading: notifications.isLoading, isFetching: notifications.isFetching }
}
