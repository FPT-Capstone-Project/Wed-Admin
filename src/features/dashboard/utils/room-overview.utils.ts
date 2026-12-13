import type { CultivationTray } from '../../../types/cultivation'

export function roomFloorIds(
  roomId: number,
  chartFloors: readonly { floorId: number; roomId: number | null }[],
  floors: readonly { floor_id: number; room_id: number }[],
): Set<number> {
  const roomByFloor = new Map(floors.map(floor => [floor.floor_id, floor.room_id]))
  return new Set([
    ...floors.filter(floor => Number(floor.room_id) === roomId).map(floor => floor.floor_id),
    ...chartFloors.filter(floor => Number(floor.roomId ?? roomByFloor.get(floor.floorId)) === roomId).map(floor => floor.floorId),
  ])
}

export function roomTrayOccupancy(trays: readonly CultivationTray[], roomId: number, floorIds: ReadonlySet<number>) {
  const scoped = trays.filter(tray => Number(tray.room_id) === roomId || tray.floor_id != null && floorIds.has(tray.floor_id))
  const occupied = scoped.filter(tray => tray.status === 'OCCUPIED').length
  return { total: scoped.length, occupied, occupancyRate: scoped.length ? Math.round(occupied / scoped.length * 1000) / 10 : 0 }
}
