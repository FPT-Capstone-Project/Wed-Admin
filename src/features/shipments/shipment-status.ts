import type { Shipment } from './shipment.types'

const labels: Record<string, string> = {
  PENDING: 'Chờ giao hàng', SHIPPED: 'Đang giao hàng', IN_TRANSIT: 'Đang vận chuyển', DELIVERED: 'Đã hoàn tất giao nhận', CANCELLED: 'Đã hủy', RETURNED: 'Đã trả hàng',
  ready_to_pick: 'Chờ lấy hàng', picking: 'Đang lấy hàng', cancel: 'Đã hủy', money_collect_picking: 'Đang thu tiền khi lấy hàng', picked: 'Đã lấy hàng', storing: 'Đang lưu kho', transporting: 'Đang trung chuyển', sorting: 'Đang phân loại', delivering: 'Đang giao hàng', money_collect_delivering: 'Đang thu tiền khi giao', delivered: 'Giao thành công', delivery_fail: 'Giao không thành công', waiting_to_return: 'Chờ trả hàng', return: 'Đang trả hàng', return_transporting: 'Đang vận chuyển trả hàng', return_sorting: 'Đang phân loại trả hàng', returning: 'Đang hoàn hàng', return_fail: 'Hoàn hàng không thành công', returned: 'Đã hoàn hàng', exception: 'Sự cố vận chuyển', damage: 'Hàng hư hỏng', lost: 'Thất lạc hàng',
  NOT_CREATED: 'Chưa tạo vận đơn', CREATING: 'Đang tạo vận đơn', CREATE_UNKNOWN: 'Chờ đối soát tạo vận đơn', CREATE_FAILED: 'Tạo vận đơn thất bại', CREATED: 'Đã tạo vận đơn', CANCELLING: 'Đang hủy vận đơn', CANCEL_UNKNOWN: 'Chờ đối soát hủy vận đơn', SUCCESS: 'Giao thành công', SUCCESSFUL: 'Giao thành công', FAILED: 'Giao thất bại',
}
export const shipmentStatusLabel = (status?: string | null) => status ? labels[status] ?? 'Trạng thái chưa được hỗ trợ' : 'Chưa có dữ liệu'
export const needsReconciliation = (s: Shipment) => !s.confirmed_at && !s.receiptConfirmation?.confirmed && ['PENDING', 'SHIPPED', 'IN_TRANSIT'].includes(s.status) && s.ghn_raw_status === 'delivered'
export const isExternalShipment = (s: Shipment) => !s.ghn_order_code && s.carrier?.trim().toUpperCase() !== 'GHN' && !['CREATING', 'CREATE_UNKNOWN', 'CREATED', 'CANCELLING', 'CANCEL_UNKNOWN'].includes(s.ghn_order_state ?? '')
