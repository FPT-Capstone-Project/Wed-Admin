import type { paths } from '../../types/api-schema'

// GET responses in generated OpenAPI have no content schema. Optional audit/GHN
// fields follow migration 046; current GET projections may omit them entirely.
export interface Shipment {
  shipment_id: number
  order_id: number
  order_code?: string | null
  customer_name?: string | null
  address?: string | null
  recipient_name?: string | null
  recipient_phone?: string | null
  shipping_fee?: number | string | null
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
}
export type ShipmentDetails = paths['/api/shipments/{id}/details']['patch']['requestBody']['content']['application/json']
export type ShipmentStatusUpdate = Exclude<'PENDING' | 'SHIPPED' | 'IN_TRANSIT' | 'CANCELLED' | 'RETURNED', 'DELIVERED'>
