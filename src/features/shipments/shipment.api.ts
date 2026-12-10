import { apiClient } from '../../shared/api/client'
import { ensureArray } from '../../shared/api/response-normalizer'
import type { Shipment, ShipmentDetails, ShipmentStatusUpdate } from './shipment.types'

export const shipmentApi = {
  async list() {
    return ensureArray<Shipment>((await apiClient.get<unknown>('/api/shipments/admin')).data)
  },
  async forOrder(orderId: number) {
    return ensureArray<Shipment>((await apiClient.get<unknown>(`/api/shipments/orders/${orderId}`)).data)
  },
  async details(id: number, payload: ShipmentDetails) {
    await apiClient.patch(`/api/shipments/${id}/details`, payload)
  },
  async status(id: number, status: ShipmentStatusUpdate) {
    await apiClient.patch(`/api/shipments/${id}/status`, { status })
  },
  async confirmReceived(id: number) {
    await apiClient.patch(`/api/shipments/${id}/confirm-received`, { deliveryVerified: true }, { skipGlobalErrorToast: true })
  },
}
