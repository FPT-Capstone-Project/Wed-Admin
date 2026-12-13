/**
 * Types cho module Camera (Imou).
 *
 * Nguồn: OpenAPI spec sống của BE (`swagger-ui-init.js`, tag `Cameras`).
 * Mọi endpoint đều yêu cầu `bearerAuth`.
 *
 * Admin đăng ký, cập nhật, xóa camera và quản lý phiên live stream.
 */

import type { paths } from './api-schema'

export const CAMERA_STATUSES = ['ONLINE', 'INACTIVE', 'OFFLINE'] as const
export type CameraStatus = (typeof CAMERA_STATUSES)[number]
export type CameraActivationStatus = 'ACTIVE' | 'INACTIVE'

/** Một camera đã đăng ký trong hệ thống. */
export interface Camera {
  id: number
  /** Imou cloud device ID — dùng cho endpoint live-stream. */
  cameraCode: string
  cameraName: string
  roomId: number | null
  roomName?: string | null
  roomCode?: string | null
  configuredStatus?: CameraActivationStatus
  statusCheckedAt?: string | null
  /**
   * Tầng mà camera được gắn qua `cameras.floor_id`.
   *
   * Nullable: camera toàn cảnh có thể chỉ gắn với phòng.
   */
  floorId?: number | null
  floorName?: string | null
  /**
   * Số thứ tự tầng trong phòng (`cultivation_floors.floor_number`).
   *
   * Đọc từ tầng liên kết với camera.
   */
  floorNumber?: number | null
  /** HLS/RTSP tùy chọn do admin tự nhập; null nếu chưa cấu hình. */
  streamUrl: string | null
  status: CameraStatus
  createdAt?: string
  updatedAt?: string
}

/** Query của `GET /api/cameras`. */
export interface CameraListQuery {
  roomId?: number
  status?: CameraStatus
}

/** Body của `POST /api/cameras`. */
export interface CreateCameraRequest {
  roomId: number
  floorId?: number | null
  cameraCode: string
  cameraName: string
  streamUrl?: string | null
  status?: CameraActivationStatus
}

/** Body của `PUT /api/cameras/{cameraId}` — mọi field đều tuỳ chọn. */
export type UpdateCameraRequest = Omit<paths['/api/cameras/{cameraId}']['put']['requestBody']['content']['application/json'], 'status'> & {
  status?: CameraActivationStatus
}

export type CameraHealthQuery = NonNullable<paths['/api/cameras/{cameraId}/health']['get']['parameters']['query']>

// The health response is documented in camera-floor-and-tray-reset.md, but has no Swagger response schema.
export interface CameraHealth {
  cameraId: number
  cameraName: string
  channelId: string
  online: boolean
  status: 'ACTIVE' | 'OFFLINE' | 'INACTIVE'
  checkedAt: string
  reason?: string | null
}

/**
 * Thông tin phiên live của một kênh camera.
 *
 * Spec không công bố schema response chi tiết (chỉ ghi "Current live
 * sessions"), nên các field dưới đây suy ra từ mô tả:
 * "HLS URLs are temporary and live tokens are never returned".
 */
export interface LiveSession {
  cameraId: number
  /** Imou device channel; mặc định "0". */
  channelId: string
  /** URL HLS tạm thời — hết hạn sau thời gian ngắn, không cache lâu. */
  hlsUrl?: string | null
  liveStatus?: string | null
}

/** Query của `GET /api/cameras/live-streams`. */
export interface LiveSessionListQuery {
  cameraId?: number
  /** Mô tả "Page size, from 1 to 50" trong spec. */
  roomId?: number
  /** Chuỗi channel IDs phân tách bởi dấu phẩy, vd "0,1". Mặc định "0". */
  channelIds?: string
}

/** Query của `GET|POST /api/cameras/{cameraId}/live-stream`. */
export interface LiveStreamQuery {
  /** Imou device channel; mặc định "0". */
  channelId?: string
}

/** Query của `GET /api/cameras/{cameraId}/imou-player-token`. */
export interface ImouPlayerTokenQuery {
  /** Imou device channel; mặc định `"0"`. */
  channelId?: string
  /** `0` = HD, `1` = SD. Mặc định `0`. */
  streamId?: number
}

/**
 * Payload KitToken cho ImouPlayer (sau khi unwrap lớp `data`).
 *
 * `GET /api/cameras/{cameraId}/imou-player-token?channelId=0&streamId=0`
 *
 * KitToken hết hạn ~2 giờ theo Imou Open Platform → không cache lâu.
 */
export interface ImouPlayerToken {
  /** KitToken Imou — bắt buộc để khởi tạo player. */
  kitToken: string
  /** Imou device SN. Nếu BE không trả, UI dùng `camera.cameraCode`. */
  deviceId?: string | null
  channelId?: string | null
  /** `0` = HD, `1` = SD. */
  streamId?: number | null
  /** Thời hạn còn lại của token (giây), nếu BE có trả. */
  expireTime?: number | null
}

/**
 * Response thực tế của `GET /api/cameras/{cameraId}/live-stream`.
 *
 * BE trả về (sau khi bọc 1 lớp `data`):
 * ```json
 * {
 *   "data": {
 *     "cameraId": 12,
 *     "cameraName": "Camera hành lang tầng 1",
 *     "channelId": "0",
 *     "stream": { "url": "https://.../live.m3u8" }
 *   }
 * }
 * ```
 *
 * Lưu ý: `stream.url` là URL HLS **tạm thời** do Imou cloud cấp — hết hạn
 * sau thời gian ngắn, không được cache lâu.
 */
export interface LiveStreamResponse {
  cameraId: number
  cameraName: string
  /** Imou device channel; mặc định "0". */
  channelId: string
  /** Thông tin luồng phát — hiện BE chỉ trả `url` (HLS). */
  stream: {
    url: string
  }
}

/**
 * @deprecated Dùng `LiveStreamResponse` — cấu trúc response thực tế đã được
 * xác nhận từ BE.
 */
export type LiveStreamInfo = LiveStreamResponse
