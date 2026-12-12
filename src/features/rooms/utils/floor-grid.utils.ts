import type { CultivationFloorMapping } from '../../../types/iot'
import type { FloorGridInput, FloorGridMaster, FloorGridUpdateRequest } from '../types/floor-grid.types'

export function masterRoomId(master: FloorGridMaster) {
  return master.cultivation_room_id !== undefined ? master.cultivation_room_id : master.cultivationRoomId
}

export function mastersForRoom(masters: readonly FloorGridMaster[], roomId?: number) {
  return roomId == null ? [] : masters.filter(master =>
    masterRoomId(master) === roomId)
}

export function unassignedMasters(masters: readonly FloorGridMaster[]) {
  return masters.filter(master => masterRoomId(master) === null)
}

export function usedMasterResources(floors: readonly CultivationFloorMapping[], master?: FloorGridMaster) {
  const siblings = master ? floors.filter(floor => floor.master_id === master.id) : []
  const nodes = [...new Set(siblings.map(floor => floor.node_address))].sort((a, b) => a - b)
  const channels = new Set(siblings.flatMap(floor =>
    [floor.misting_ssr_channel, floor.fan_ssr_channel, floor.light_ssr_channel]))
  channels.add(master?.light_ssr_channel ?? master?.lightSsrChannel)
  return { nodes, channels }
}

export function suggestMasterResources(floors: readonly CultivationFloorMapping[], master?: FloorGridMaster) {
  if (!master) return { node_address: undefined, misting_ssr_channel: undefined }
  const { nodes, channels } = usedMasterResources(floors, master)
  return {
    node_address: Array.from({ length: 247 }, (_, index) => index + 1).find(node => !nodes.includes(node)),
    misting_ssr_channel: Array.from({ length: 8 }, (_, index) => index + 1).find(channel => !channels.has(channel)),
  }
}

export function newFloorDefaults(floors: readonly CultivationFloorMapping[], masters: readonly FloorGridMaster[], roomId: number, preferredMasterId?: number) {
  const matching = mastersForRoom(masters, roomId)
  const master = matching.find(item => item.id === preferredMasterId) ?? (matching.length === 1 ? matching[0] : undefined)
  const number = Math.max(0, ...floors.filter(floor => floor.room_id === roomId).map(floor => floor.floor_number)) + 1
  return {
    room_id: roomId, floor_number: number, floor_name: `Tầng ${number}`, master_id: master?.id,
    ...suggestMasterResources(floors, master),
  }
}

export function expandedFloorInput(floor: CultivationFloorMapping, rows: number, columns: number): FloorGridInput {
  if (!Number.isSafeInteger(rows) || !Number.isSafeInteger(columns) ||
    rows < Math.max(1, floor.total_rows ?? 1) || columns < Math.max(1, floor.total_columns ?? 1) || rows * columns > 10000) {
    throw new Error('Kích thước phải là số nguyên dương, không được thu nhỏ lưới và không vượt quá 10.000 khay.')
  }
  if (floor.status !== 'ACTIVE' && floor.status !== 'INACTIVE') {
    throw new Error('Tầng thiếu trạng thái hợp lệ. Vui lòng tải lại danh sách trước khi cập nhật.')
  }
  return {
    room_id: floor.room_id,
    floor_number: floor.floor_number,
    floor_name: floor.floor_name,
    master_id: floor.master_id,
    node_address: floor.node_address,
    misting_ssr_channel: floor.misting_ssr_channel,
    status: floor.status,
    total_rows: rows,
    total_columns: columns,
  }
}

export function renamedFloorInput(floor: CultivationFloorMapping, name: string): FloorGridUpdateRequest {
  const floorName = name.trim()
  if (!floorName || floorName.length > 200) {
    throw new Error('Tên tầng phải có từ 1 đến 200 ký tự.')
  }
  if (floor.status !== 'ACTIVE' && floor.status !== 'INACTIVE') {
    throw new Error('Tầng thiếu trạng thái hợp lệ. Vui lòng tải lại dữ liệu trước khi đổi tên.')
  }
  return {
    room_id: floor.room_id,
    floor_number: floor.floor_number,
    floor_name: floorName,
    master_id: floor.master_id,
    node_address: floor.node_address,
    misting_ssr_channel: floor.misting_ssr_channel,
    status: floor.status,
    ...(floor.total_rows !== undefined ? { total_rows: floor.total_rows } : {}),
    ...(floor.total_columns !== undefined ? { total_columns: floor.total_columns } : {}),
  }
}
