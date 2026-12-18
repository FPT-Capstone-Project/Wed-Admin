import type { Shipment } from './shipment.types'

/** Older GET projections expose the approved estimate under an SQL alias. */
export function estimatedShippingFee(shipment: Pick<Shipment, 'estimated_shipping_fee' | 'approved_estimated_fee'>): number | null {
  const value = shipment.estimated_shipping_fee ?? shipment.approved_estimated_fee
  if (value == null || String(value).trim() === '') return null
  const fee = Number(value)
  return Number.isFinite(fee) && fee >= 0 ? fee : null
}
