import type { Shipment } from './shipment.types'

export function receiptConfirmation(shipment: Shipment) {
  return {
    confirmed: Boolean(shipment.receiptConfirmation?.confirmed || shipment.confirmed_at || shipment.status === 'DELIVERED'),
    confirmedAt: shipment.receiptConfirmation?.confirmedAt ?? shipment.confirmed_at ?? null,
    confirmedBy: shipment.receiptConfirmation?.confirmedBy ?? shipment.confirmed_by ?? null,
    source: shipment.receiptConfirmation?.confirmationSource ?? ({ 1: 'ADMIN_OVERRIDE', 2: 'FARM_OPERATOR', 3: 'CUSTOMER' } as Record<number, string>)[shipment.confirmed_by_role_id ?? 0] ?? null,
  }
}

/** Eligibility comes from the server; carrier delivery alone does not prove harvest eligibility. */
export function adminConfirmationState(shipment: Shipment): { eligible: boolean; reason: string } {
  const blocked = (reason: string) => ({ eligible: false, reason })
  if (receiptConfirmation(shipment).confirmed) return blocked('Vận đơn đã được xác nhận hoàn tất.')
  if (['CANCELLED', 'RETURNED'].includes(shipment.status)) return blocked('Vận đơn đã đóng, không thể xác nhận.')
  const admin = shipment.adminConfirmation
  if (admin?.reason === 'GHN_ORDER_UNVERIFIED') return blocked('Chờ xác minh vận đơn GHN hiện tại.')
  if (!(shipment.ghn_order_code ?? admin?.ghnOrderCode)) return blocked('Chờ liên kết vận đơn GHN.')
  if (shipment.ghn_raw_status !== 'delivered') return blocked('Chờ đơn vị vận chuyển báo giao thành công.')
  const timestamp = shipment.ghn_delivery_reported_at ?? admin?.ghnDeliveryReportedAt
  const reportedAt = timestamp ? new Date(timestamp) : null
  if (!reportedAt || !Number.isFinite(reportedAt.getTime()) || reportedAt.getUTCFullYear() <= 1970) {
    return blocked('Chờ xác minh thời điểm GHN báo giao thành công.')
  }
  if (!['PENDING', 'SHIPPED', 'IN_TRANSIT'].includes(shipment.status)) return blocked('Trạng thái vận đơn chưa cho phép xác nhận.')
  if (admin?.eligible !== true) return blocked(admin ? 'Chưa đủ điều kiện xác nhận. Cần kiểm tra thu hoạch giao hàng đã hoàn tất và bằng chứng GHN.' : 'Chưa có thông tin điều kiện xác nhận. Vui lòng tải lại vận đơn.')
  return { eligible: true, reason: 'GHN đã báo giao thành công và vận đơn đủ điều kiện xác nhận.' }
}

export function deliveryResultLabel(shipment: Shipment): string | null {
  // Current list endpoints omit delivery_result. A recorded receipt is explicit success evidence.
  return shipment.delivery_result ?? (receiptConfirmation(shipment).confirmed ? 'SUCCESSFUL' : null)
}
