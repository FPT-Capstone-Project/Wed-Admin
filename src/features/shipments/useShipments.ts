import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useFallbackInterval } from '../../shared/realtime/use-fallback-interval'
import { retryApiErrors } from '../../shared/api/retry-policy'
import { shipmentApi } from './shipment.api'
import type { ShipmentDetails, ShipmentStatusUpdate } from './shipment.types'

export const shipmentKeys = { all: ['shipments'] as const }
export function useShipments(enabled = true) {
  const refetchInterval = useFallbackInterval()
  return useQuery({ queryKey: [...shipmentKeys.all, 'admin'], queryFn: shipmentApi.list, enabled, refetchInterval, retry: retryApiErrors })
}
export function useOrderShipments(orderId?: number) {
  const refetchInterval = useFallbackInterval()
  return useQuery({ queryKey: [...shipmentKeys.all, 'order', orderId], queryFn: () => shipmentApi.forOrder(orderId!), enabled: !!orderId, refetchInterval, retry: retryApiErrors })
}
export function useShipmentActions(id: number) {
  const client = useQueryClient()
  const onSuccess = async () => {
    await Promise.all(['shipments', 'orders', 'admin-orders', 'harvest-requests'].map(key => client.invalidateQueries({ queryKey: [key] })))
  }
  return {
    details: useMutation({ mutationFn: (payload: ShipmentDetails) => shipmentApi.details(id, payload), onSuccess }),
    status: useMutation({ mutationFn: (status: ShipmentStatusUpdate) => shipmentApi.status(id, status), onSuccess }),
    confirm: useMutation({ mutationFn: () => shipmentApi.confirmReceived(id), onSuccess }),
  }
}
