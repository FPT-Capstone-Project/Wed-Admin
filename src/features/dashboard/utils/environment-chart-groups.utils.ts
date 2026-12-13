import type { EnvironmentChartFloor } from './environment-history.utils'

export interface EnvironmentRoom {
  roomId: number | string
  roomName: string
  masterIdentifiers?: string[]
}

export interface EnvironmentFloorRoom {
  floorId: number
  roomId: number | string
}

export interface EnvironmentRoomFloorGroup {
  roomId: number | null
  roomName: string
  masterIdentifiers: string[]
  floors: EnvironmentChartFloor[]
}

export function groupEnvironmentFloorsByRoom(
  data: EnvironmentChartFloor[],
  rooms: EnvironmentRoom[] = [],
  floorRooms: EnvironmentFloorRoom[] = [],
): EnvironmentRoomFloorGroup[] {
  const roomById = new Map(rooms.map(room => [Number(room.roomId), room]))
  const roomByFloorId = new Map(floorRooms.map(floor => [Number(floor.floorId), Number(floor.roomId)]))
  const groups = new Map<number | null, EnvironmentRoomFloorGroup>()
  for (const floor of data) {
    const roomId = floor.roomId ?? roomByFloorId.get(floor.floorId) ?? null
    const room = roomId == null ? undefined : roomById.get(Number(roomId))
    const key = room && roomId != null ? roomId : null
    const group = groups.get(key) ?? {
      roomId: key,
      roomName: room?.roomName ?? (key == null ? 'Chưa xác định phòng' : `Phòng #${key}`),
      masterIdentifiers: room?.masterIdentifiers ?? [],
      floors: [],
    }
    group.floors.push(floor)
    groups.set(key, group)
  }
  return [...groups.values()]
    .map(group => ({ ...group, floors: [...group.floors].sort((a, b) =>
      (a.floorNumber ?? Number.MAX_SAFE_INTEGER) - (b.floorNumber ?? Number.MAX_SAFE_INTEGER) || a.floorId - b.floorId) }))
    .sort((a, b) => Number(a.roomId ?? Number.MAX_SAFE_INTEGER) - Number(b.roomId ?? Number.MAX_SAFE_INTEGER))
}

export function roomMasterIdentifiers(
  roomId: number | null,
  masters: readonly { cultivationRoomId?: number | string | null; cultivation_room_id?: number | string | null; masterId?: string | null }[],
): string[] {
  if (roomId == null) return []
  return masters.filter(master => Number(master.cultivationRoomId ?? master.cultivation_room_id) === Number(roomId))
    .map(master => master.masterId?.trim() ?? '')
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
}
