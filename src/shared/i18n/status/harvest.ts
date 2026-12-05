/**
 * Từ điển trạng thái — **thu hoạch & bàn giao** (harvest).
 *
 * ⚠ Nguồn sự thật duy nhất cho:
 *   - Trạng thái vụ thu hoạch (`harvests.status`).
 *   - Hình thức nhận hàng (`harvest_method`).
 *   - Trạng thái yêu cầu thu hoạch / bàn giao (`harvest_request_status`).
 */

import type { StatusDictionary, StatusPresentation } from './types'

/** Trạng thái vụ thu hoạch. */
export type HarvestStatusKey = 'PLANNED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED'

/** Hình thức nhận hàng. */
export type HarvestMethodKey = 'PICKUP' | 'DELIVERY'

/**
 * Trạng thái yêu cầu thu hoạch / bàn giao.
 *
 * ⚠ BE có thể trả thêm giá trị mới ⇒ tra cứu luôn qua `presentStatus()`.
 */
export type HarvestRequestStatusKey =
  | 'PENDING'
  | 'SCHEDULED'
  | 'CONFIRMED'
  | 'COMPLETED'
  | 'CANCELLED'

/** Trạng thái thu hoạch. */
export const HARVEST_STATUS_DICTIONARY: Record<
  HarvestStatusKey,
  StatusPresentation
> = {
  PLANNED: { label: 'Đã lên kế hoạch', tone: 'warning' },
  CANCELLED: { label: 'Đã hủy', tone: 'danger' },
  IN_PROGRESS: { label: 'Đang thu hoạch', tone: 'info' },
  COMPLETED: { label: 'Đã hoàn tất thu hoạch', tone: 'success' },
}

/** Hình thức nhận hàng. */
export const HARVEST_METHOD_DICTIONARY: Record<
  HarvestMethodKey,
  StatusPresentation
> = {
  PICKUP: { label: 'Nhận tại trang trại', tone: 'info' },
  DELIVERY: { label: 'Giao tận nơi', tone: 'info' },
}

/**
 * Trạng thái yêu cầu thu hoạch / bàn giao.
 *
 * ⚠ `PENDING` + `SCHEDULED` = phía khách **chưa hoàn tất** bàn giao ⇒
 *   bộ lọc "còn tồn đọng" của trang thu hoạch dựa vào đúng 2 giá trị này.
 */
export const HARVEST_REQUEST_STATUS_DICTIONARY: StatusDictionary = {
  PENDING: { label: 'Chờ xác nhận', tone: 'warning' },
  SCHEDULED: { label: 'Đã lên lịch nhận', tone: 'info' },
  CONFIRMED: { label: 'Đã xác nhận bàn giao', tone: 'ok' },
  COMPLETED: { label: 'Đã bàn giao', tone: 'success' },
  CANCELLED: { label: 'Đã huỷ', tone: 'danger' },
}
