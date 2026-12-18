import test from 'node:test'
import assert from 'node:assert/strict'
import {
  normalizeEnvironmentHistory,
  toChartFloors,
  toLatestEnvironment,
  DEFAULT_BUCKET_MS,
  DEFAULT_REFRESH_AFTER_MS,
} from '../src/features/dashboard/utils/environment-history.utils.ts'
import { groupEnvironmentFloorsByRoom, roomMasterIdentifiers } from '../src/features/dashboard/utils/environment-chart-groups.utils.ts'

const base = 1767225600000
const bucket = DEFAULT_BUCKET_MS

test('groups floors with their room names and sorts rooms and floor numbers', () => {
  const floors = [
    { floorId: 31, floorName: 'Tầng 2', floorNumber: 2, roomId: 3, points: [] },
    { floorId: 12, floorName: 'Tầng 1', floorNumber: 1, roomId: 1, points: [] },
    { floorId: 30, floorName: 'Tầng 1', floorNumber: 1, roomId: 3, points: [] },
  ]
  const grouped = groupEnvironmentFloorsByRoom(floors, [
    { roomId: 3, roomName: 'Phòng Nuôi 2', masterIdentifiers: ['master02'] },
    { roomId: 1, roomName: 'Phòng nuôi 1', masterIdentifiers: ['master01'] },
  ])
  assert.deepEqual(grouped.map(group => group.roomName), ['Phòng nuôi 1', 'Phòng Nuôi 2'])
  assert.deepEqual(grouped.map(group => group.floors.map(floor => floor.floorId)), [[12], [30, 31]])
  const unmatched = groupEnvironmentFloorsByRoom(floors, [], [
    { floorId: 31, roomId: 3 }, { floorId: 12, roomId: 1 }, { floorId: 30, roomId: 3 },
  ])
  assert.equal(unmatched.length, 1)
  assert.equal(unmatched[0].roomName, 'Chưa xác định phòng')
})

test('room master labels normalize numeric room IDs and include offline assigned masters without room-code fallback', () => {
  const masters = [
    { masterId: 'master02', cultivationRoomId: '3', reportedStatus: 'offline' },
    { masterId: 'master01', cultivationRoomId: 3, reportedStatus: 'online' },
    { masterId: 'master04', cultivationRoomId: 4, reportedStatus: 'offline' },
  ]
  assert.deepEqual(roomMasterIdentifiers(3, masters), ['master01', 'master02'])
  assert.deepEqual(roomMasterIdentifiers(9, masters), [])
  assert.deepEqual(roomMasterIdentifiers(null, masters), [])
})

test('normalizes a full payload and keeps null for missing metrics', () => {
  const result = normalizeEnvironmentHistory({
    from: base,
    to: base + 24 * 60 * 60_000,
    bucketMs: bucket,
    refreshAfterMs: 300000,
    floors: [{
      floorId: 1, floorName: 'Tầng 1', floorNumber: 1, roomId: 1,
      masterDbId: 3, masterId: '9f2c', nodeId: 1,
      thresholds: { temperature_min: 20, temperature_max: 28, humidity_min: 80, humidity_max: 92 },
      points: [
        { timestamp: base, temperature: 25.3, humidity: 85.1 },
        { timestamp: base + bucket, temperature: null, humidity: 84 },
      ],
    }],
  })
  assert.equal(result.bucketMs, bucket)
  assert.equal(result.refreshAfterMs, 300000)
  assert.equal(result.floors.length, 1)
  assert.equal(result.floors[0].floorName, 'Tầng 1')
  assert.equal(result.floors[0].points[0].temperature, 25.3)
  assert.equal(result.floors[0].points[1].temperature, null)
  assert.equal(result.floors[0].points[1].humidity, 84)
  assert.equal(result.floors[0].thresholds.humidity_max, 92)
})

test('missing floors and window fall back to safe defaults', () => {
  const result = normalizeEnvironmentHistory({})
  assert.deepEqual(result.floors, [])
  assert.equal(result.from, 0)
  assert.equal(result.to, 0)
  assert.equal(result.bucketMs, DEFAULT_BUCKET_MS)
  assert.equal(result.refreshAfterMs, DEFAULT_REFRESH_AFTER_MS)
})

test('numeric strings are accepted; non-finite values become missing data', () => {
  const result = normalizeEnvironmentHistory({
    from: '1767225600000',
    floors: [{ floorId: '2', points: [{ timestamp: base, temperature: '25.5', humidity: 'NaN' }] }],
  })
  assert.equal(result.from, 1767225600000)
  assert.equal(result.floors[0].floorId, 2)
  assert.equal(result.floors[0].points[0].temperature, 25.5)
  assert.equal(result.floors[0].points[0].humidity, null)
})

test('absent thresholds become null rather than an all-null object', () => {
  const absent = normalizeEnvironmentHistory({ floors: [{ floorId: 1, thresholds: {} }] })
  assert.equal(absent.floors[0].thresholds, null)
  const allNull = normalizeEnvironmentHistory({
    floors: [{ floorId: 1, thresholds: { temperature_min: null, humidity_max: null } }],
  })
  assert.equal(allNull.floors[0].thresholds, null)
  const partial = normalizeEnvironmentHistory({
    floors: [{ floorId: 1, thresholds: { temperature_max: 28 } }],
  })
  assert.deepEqual(partial.floors[0].thresholds, {
    temperature_min: null, temperature_max: 28, humidity_min: null, humidity_max: null,
  })
})

test('chart floors keep empty floors and map thresholds to domain shape', () => {
  const data = normalizeEnvironmentHistory({
    floors: [
      { floorId: 1, floorName: 'Tầng 1', thresholds: { temperature_min: 20, temperature_max: 28 },
        points: [{ timestamp: base, temperature: 25, humidity: 85 }] },
      { floorId: 2, floorName: 'Tầng 2', points: [] },
    ],
  })
  const floors = toChartFloors(data)
  assert.equal(floors.length, 2)
  assert.equal(floors[0].floorName, 'Tầng 1')
  assert.deepEqual(floors[0].thresholds, {
    tempMin: 20, tempMax: 28, humidityMin: null, humidityMax: null,
  })
})

test('new third floor appears in room 1 even when cached history only contains two floors', () => {
  const history = normalizeEnvironmentHistory({ floors: [
    { floorId: 11, floorName: 'Tầng 1', roomId: 1, floorNumber: 1,
      points: [{ timestamp: base, temperature: 29, humidity: 58 }] },
    { floorId: 12, floorName: 'Tầng 2', roomId: 1, floorNumber: 2, points: [] },
    { floorId: 21, floorName: 'Tầng 1', roomId: 2, floorNumber: 1, points: [] },
  ] })
  const currentFloors = [
    { floor_id: 11, room_id: 1, floor_number: 1, floor_name: 'Tầng 1' },
    { floor_id: 12, room_id: 1, floor_number: 2, floor_name: 'Tầng 2' },
    { floor_id: 13, room_id: 1, floor_number: 3, floor_name: 'Tầng 3' },
    { floor_id: 21, room_id: 2, floor_number: 1, floor_name: 'Tầng 1' },
  ].map(floor => ({ ...floor, master_id: floor.room_id, node_address: floor.floor_number, status: 'ACTIVE' }))
  const floors = toChartFloors(history, undefined, currentFloors)
  const groups = groupEnvironmentFloorsByRoom(floors, [
    { roomId: 1, roomName: 'Phòng 1' }, { roomId: 2, roomName: 'Phòng 2' },
  ])
  assert.deepEqual(groups[0].floors.map(floor => floor.floorId), [11, 12, 13])
  assert.deepEqual(groups[1].floors.map(floor => floor.floorId), [21])
  assert.equal(floors.find(floor => floor.floorId === 11).points[0].temperature, 29)
  assert.deepEqual(floors.find(floor => floor.floorId === 13).points, [])
  assert.equal(toChartFloors(undefined, undefined, currentFloors).length, 4)
  assert.equal(toChartFloors(history, undefined, currentFloors.map(floor => ({ ...floor, status: 'INACTIVE' }))).length, 0)
})

test('latest environment uses the newest non-null reading, not the last bucket', () => {
  const data = normalizeEnvironmentHistory({
    floors: [{
      floorId: 1, floorName: 'Tầng 1',
      points: [
        { timestamp: base, temperature: 25, humidity: 85 },
        { timestamp: base + bucket, temperature: 26, humidity: 86 },
        { timestamp: base + 2 * bucket, temperature: null, humidity: null },
      ],
    }],
  })
  const latest = toLatestEnvironment(toChartFloors(data))
  assert.equal(latest[0].temperature, 26)
  assert.equal(latest[0].humidity, 86)
})

test('latest environment reports missing data when every reading is empty', () => {
  const data = normalizeEnvironmentHistory({
    floors: [{ floorId: 1, floorName: 'Tầng 1', points: [{ timestamp: base, temperature: null, humidity: null }] }],
  })
  const latest = toLatestEnvironment(toChartFloors(data))
  assert.equal(latest[0].temperature, null)
  assert.equal(latest[0].humidity, null)
})
