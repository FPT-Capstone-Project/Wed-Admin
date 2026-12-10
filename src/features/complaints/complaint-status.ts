import type { SemanticTone } from '../../app/theme/tokens'
import type { ComplaintStatus } from './complaint.types'

export const COMPLAINT_STATUSES = {
  PENDING: { label: 'Khiếu nại mới tạo', tone: 'danger' },
  UNDER_REVIEW: { label: 'Đang xem xét', tone: 'info' },
  NEED_MORE_INFO: { label: 'Chờ khách hàng bổ sung thông tin', tone: 'warning' },
  RESOLVING: { label: 'Đang xử lý', tone: 'info' },
  RESOLVED: { label: 'Đã giải quyết', tone: 'ok' },
  REJECTED: { label: 'Từ chối khiếu nại', tone: 'muted' },
  CLOSED: { label: 'Đã đóng', tone: 'muted' },
} satisfies Record<ComplaintStatus, { label: string; tone: SemanticTone }>
export const STATUS_OPTIONS = (Object.keys(COMPLAINT_STATUSES) as ComplaintStatus[]).map(value => ({ value, label: COMPLAINT_STATUSES[value].label }))
export const isFinalComplaint = (status: ComplaintStatus) => status === 'RESOLVED' || status === 'REJECTED' || status === 'CLOSED'

export function complaintTypeLabel(value: string): string {
  const labels: Record<string, string> = {
    QUALITY: 'Chất lượng nấm', PRODUCT_QUALITY: 'Chất lượng sản phẩm', POOR_QUALITY: 'Chất lượng không đạt',
    DAMAGED: 'Sản phẩm hư hỏng', DAMAGED_PRODUCT: 'Sản phẩm hư hỏng', DELIVERY: 'Giao hàng', LATE_DELIVERY: 'Giao hàng chậm',
    MISSING: 'Thiếu sản phẩm', MISSING_ITEMS: 'Thiếu sản phẩm', MISSING_QUANTITY: 'Thiếu số lượng', QUANTITY: 'Số lượng sản phẩm',
    WRONG_ITEM: 'Giao sai sản phẩm', WRONG_PRODUCT: 'Giao sai sản phẩm', OTHER: 'Khác', HARVEST: 'Thu hoạch',
  }
  return labels[value.trim().toUpperCase()] ?? (/[À-ỹĐđ]/u.test(value) ? value : 'Khiếu nại đơn hàng')
}

const dateTime = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
})
export function complaintDate(value: string | null): string {
  const date = value ? new Date(value) : null
  return date && Number.isFinite(date.getTime()) && date.getUTCFullYear() > 1970 ? dateTime.format(date) : '—'
}
