import type { paths } from '../../types/api-schema'

// GET projections verified against shipment.model.js (7e3b1f5).
export interface ReceiptConfirmation {
  confirmed: boolean
  confirmedBy: number | null
  confirmedAt: string | null
  confirmationSource: 'ADMIN_OVERRIDE' | 'FARM_OPERATOR' | 'CUSTOMER' | null
}
export interface AdminConfirmation {
  eligible: boolean
  reason: string
  ghnOrderCode: string | null
  ghnDeliveryReportedAt: string | null
}
export interface AdminReceiptPayload { verificationNote: string }
export interface Shipment {
  shipment_id: number
  order_id: number
  order_code?: string | null
  customer_name?: string | null
  address?: string | null
  recipient_name?: string | null
  recipient_phone?: string | null
  shipping_fee?: number | string | null
  estimated_shipping_fee?: number | string | null
  approved_estimated_fee?: number | string | null
  carrier?: string | null
  tracking_code?: string | null
  harvest_request_id?: number | null
  status: string
  shipped_at?: string | null
  delivered_at?: string | null
  updated_at?: string | null
  ghn_order_code?: string | null
  ghn_order_state?: string | null
  ghn_raw_status?: string | null
  ghn_status_at?: string | null
  ghn_delivery_reported_at?: string | null
  delivery_result?: string | null
  confirmed_by?: number | null
  confirmed_by_role_id?: number | null
  confirmed_at?: string | null
  receiptConfirmation?: ReceiptConfirmation | null
  adminConfirmation?: AdminConfirmation | null
}
export type ShipmentDetails = paths['/api/shipments/{id}/details']['patch']['requestBody']['content']['application/json']
export type ShipmentStatusUpdate = Exclude<'PENDING' | 'SHIPPED' | 'IN_TRANSIT' | 'CANCELLED' | 'RETURNED', 'DELIVERED'>
