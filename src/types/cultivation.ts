/**
 * Cultivation (Rooms + Trays) — DTOs khớp Swagger.
 * Endpoints: /api/cultivation-rooms, /api/cultivation-trays
 *
 * Chiến lược mapping với UI hiện tại (dùng `Tier[]` với Tray embedded):
 *   - UI `Tier` có: tierId, name, nodeId, trays[], telemetry
 *   - UI `Tray` có: id, code, tierId, status, customerId, batchId, rental
 *   - BE trả: flat CultivationRoom[] + flat CultivationTray[]
 *   - → mapper `toUiTiers()` gắn trays vào từng tầng,
 *     telemetry dùng default (sau này replace bằng WS real-time)
 */

import type {
  Tier,
  TierId,
  TierTelemetry,
  Tray,
  TrayStatus,
} from './room.types'
import type { BeTrayStatus } from './cultivation-status'

export type RoomStatus = 'ACTIVE' | 'INACTIVE' | 'MAINTENANCE'

// ─── Room ──────────────────────────────────────────────────────────────────
export interface CultivationRoom {
  room_id: number
  room_code: string
  room_name: string
  description: string | null
  capacity: number
  status: RoomStatus
  created_at: string
  updated_at: string
}

export interface CultivationRoomListQuery {
  status?: RoomStatus
}

export type CultivationRoomEditInput = Pick<CultivationRoom, 'room_code' | 'room_name' | 'description' | 'status'>

// ─── Tray (BE schema) ────────────────────────────────────────────────────
export interface CultivationTray {
  qr_token?: string | null
  last_cleaned_at?: string | null
  tray_id: number
  room_id: number
  /** ID tầng (floor) — BE join `cultivation_floors`. Có thể `null` nếu khay chưa gán tầng. */
  floor_id?: number | null
  /** Số tầng (vd: 2) — từ `cultivation_floors.floor_number`. */
  floor_number?: number | null
  /** Tên tầng (vd: "Tầng 2") — từ `cultivation_floors.floor_name`. */
  floor_name?: string | null
  position_id?: number | null
  row_number?: number | null
  column_number?: number | null
  tray_code: string
  tray_name: string | null
  status: BeTrayStatus
  created_at: string
  updated_at: string
}

export interface CultivationTrayListQuery {
  roomId?: number
  status?: BeTrayStatus
}

// ─── UI mapper: BE → Tier[] + Tray[] ───────────────────────────────────────

const VALID_NODE_IDS = ['node-stm32-01', 'node-stm32-02', 'node-stm32-03', 'node-stm32-04'] as const

function safeNodeId(roomId: number): typeof VALID_NODE_IDS[number] {
  return (
    (VALID_NODE_IDS[roomId - 1] as typeof VALID_NODE_IDS[number]) ??
    (`node-stm32-0${roomId}` as typeof VALID_NODE_IDS[number])
  )
}

/** Mapper: CultivationRoom[] + CultivationTray[] → Tier[] (gắn trays vào từng tầng) */
export function toUiTiers(
  rooms: CultivationRoom[],
  trays: CultivationTray[],
  defaultTelemetry: TierTelemetry,
): Tier[] {
  return rooms.map((room) => {
    const roomTrays = trays
      .filter((t) => t.room_id === room.room_id)
      .map((t) => toUiTray(t))

    return {
      tierId: room.room_id as TierId,
      name: room.room_name,
      roomCode: room.room_code,
      nodeId: safeNodeId(room.room_id),
      trays: roomTrays,
      telemetry: defaultTelemetry,
    }
  })
}

/** Mapper: CultivationTray → Tray (khớp `room.types.ts`) */
export function toUiTray(be: CultivationTray): Tray {
  // Map BE BeTrayStatus → UI TrayStatus
  let uiStatus: TrayStatus
  switch (be.status) {
    case 'AVAILABLE':
      uiStatus = 'empty'
      break
    case 'OCCUPIED':
      uiStatus = 'rented'
      break
    case 'MAINTENANCE':
      uiStatus = 'maintenance'
      break
    default:
      uiStatus = 'empty'
  }

  return {
    id: String(be.tray_id),
    code: be.tray_code as Tray['code'],
    name: be.tray_name ?? null,
    tierId: be.room_id as TierId,
    floorId: be.floor_id ?? null,
    floorNumber: be.floor_number ?? null,
    floorName: be.floor_name ?? null,
    positionId: be.position_id,
    rowNumber: be.row_number ?? null,
    columnNumber: be.column_number ?? null,
    status: uiStatus,
    lastCleanedAt: be.last_cleaned_at ?? null,
    customerId: null,
    batchId: null,
    rental: null,
  }
}

/** Map UI TrayStatus → BE BeTrayStatus */
export function uiTrayStatusToBe(uiStatus: TrayStatus): BeTrayStatus {
  switch (uiStatus) {
    case 'empty':
      return 'AVAILABLE'
    case 'rented':
    case 'harvesting':
      return 'OCCUPIED'
    case 'maintenance':
      return 'MAINTENANCE'
    default:
      return 'AVAILABLE'
  }
}

/** Lọc trays trống (AVAILABLE) — dùng cho TrayAssignmentModal */
export function filterAvailableTrays(trays: CultivationTray[]): CultivationTray[] {
  return trays.filter((t) => t.status === 'AVAILABLE')
}
