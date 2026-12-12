import { apiClient } from '../../shared/api/client'
import { ensureArray } from '../../shared/api/response-normalizer'
import type { AdminReceiptPayload, Shipment, ShipmentDetails, ShipmentStatusUpdate } from './shipment.types'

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
  async confirmReceived(id: number, payload: AdminReceiptPayload) {
    const verificationNote = payload.verificationNote.trim()
    if (verificationNote.length < 10 || verificationNote.length > 1000) {
      throw new Error('Ghi chú xác minh phải có từ 10 đến 1000 ký tự.')
    }
    return (await apiClient.patch<{ data: Shipment }>(`/api/shipments/${id}/confirm-received`, { verificationNote }, { skipGlobalErrorToast: true })).data.data
  },
}
