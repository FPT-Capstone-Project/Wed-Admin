import test from 'node:test'
import assert from 'node:assert/strict'
import { roomFloorIds, roomTrayOccupancy } from '../src/features/dashboard/utils/room-overview.utils.ts'
import { summarizeFarmClimate } from '../src/features/rooms/utils/farm-climate.utils.ts'

test('room overview scopes climate and occupied trays to the selected room', () => {
  const ids = roomFloorIds(1, [{ floorId: 10, roomId: null }, { floorId: 11, roomId: 1 }, { floorId: 20, roomId: 2 }], [{ floor_id: 10, room_id: 1 }, { floor_id: 20, room_id: 2 }])
  assert.deepEqual([...ids].sort(), [10, 11])
  const readings = [
    { floorId: 10, floorName: 'Tầng 1', temperature: 24, humidity: 80, thresholds: null },
    { floorId: 11, floorName: 'Tầng 2', temperature: 28, humidity: 90, thresholds: null },
    { floorId: 20, floorName: 'Tầng 3', temperature: 40, humidity: 50, thresholds: null },
  ].filter(floor => ids.has(floor.floorId))
  assert.equal(summarizeFarmClimate(readings, 'temperature').value, 26)
  assert.equal(summarizeFarmClimate(readings, 'humidity').value, 85)
  assert.deepEqual(roomTrayOccupancy([
    { room_id: 1, floor_id: 10, status: 'OCCUPIED' },
    { room_id: 1, floor_id: 11, status: 'AVAILABLE' },
    { room_id: 2, floor_id: 20, status: 'OCCUPIED' },
  ], 1, ids), { total: 2, occupied: 1, occupancyRate: 50 })
})

test('empty room does not inherit farm readings or tray occupancy', () => {
  const ids = roomFloorIds(9, [{ floorId: 10, roomId: 1 }], [])
  assert.equal(ids.size, 0)
  assert.equal(summarizeFarmClimate([], 'temperature').value, null)
  assert.deepEqual(roomTrayOccupancy([], 9, ids), { total: 0, occupied: 0, occupancyRate: 0 })
})
