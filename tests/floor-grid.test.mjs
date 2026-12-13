import test from 'node:test'
import assert from 'node:assert/strict'
import { expandedFloorInput, mastersForRoom, masterRoomId, newFloorDefaults, renamedFloorInput, suggestMasterResources, unassignedMasters, usedMasterResources } from '../src/features/rooms/utils/floor-grid.utils.ts'

const floor = {
  floor_id: 7, room_id: 2, floor_number: 3, floor_name: 'Tầng 3',
  master_id: 11, node_address: 12, misting_ssr_channel: 1,
  fan_ssr_channel: 2, status: 'INACTIVE', total_rows: 3, total_columns: 3,
}

test('master filtering supports both room DTO formats and never returns unassigned masters', () => {
  const masters = [{ id: 11, cultivationRoomId: 2 }, { id: 12, cultivation_room_id: 2 },
    { id: 13, cultivationRoomId: 3 }, { id: 14, cultivationRoomId: null }]
  assert.deepEqual(mastersForRoom(masters, 2).map(master => master.id), [11, 12])
  assert.deepEqual(mastersForRoom(masters), [])
  assert.deepEqual(mastersForRoom(masters, 99), [])
})

test('unassigned master suggestions exclude missing or occupied assignments', () => {
  const masters = [{ id: 1, cultivationRoomId: null }, { id: 2, cultivation_room_id: null },
    { id: 3, cultivationRoomId: 4 }, { id: 4 }, { id: 5, cultivationRoomId: 4, cultivation_room_id: null }]
  assert.deepEqual(unassignedMasters(masters).map(master => master.id), [1, 2, 5])
  assert.equal(masterRoomId(masters[4]), null)
})

test('floor suggestions select the room master, next floor and free node and SSR channel', () => {
  const masters = [{ id: 11, cultivationRoomId: 2, light_ssr_channel: 3 }]
  const floors = [{ ...floor, node_address: 1 }]
  assert.deepEqual(newFloorDefaults(floors, masters, 2), {
    room_id: 2, floor_number: 4, floor_name: 'Tầng 4', master_id: 11, node_address: 2, misting_ssr_channel: 4,
  })
  const ambiguous = [...masters, { id: 12, cultivationRoomId: 2 }]
  assert.equal(newFloorDefaults(floors, ambiguous, 2).master_id, undefined)
  assert.equal(newFloorDefaults(floors, ambiguous, 2, 12).master_id, 12)
  assert.equal(newFloorDefaults(floors, ambiguous, 99).master_id, undefined)
})

test('resource suggestions never reuse exhausted node addresses or channels', () => {
  const floors = Array.from({ length: 247 }, (_, index) => ({ ...floor, node_address: index + 1, misting_ssr_channel: index % 8 + 1 }))
  assert.deepEqual(suggestMasterResources(floors, { id: 11 }), { node_address: undefined, misting_ssr_channel: undefined })
  assert.deepEqual(suggestMasterResources(floors), { node_address: undefined, misting_ssr_channel: undefined })
})

test('SSR reservations include misting, fans and room lights only on the selected master', () => {
  const resources = usedMasterResources([
    floor, { ...floor, floor_id: 8, node_address: 15, misting_ssr_channel: 4, light_ssr_channel: 5 },
    { ...floor, master_id: 99, node_address: 99, misting_ssr_channel: 8 },
  ], { id: 11, light_ssr_channel: 3 })
  assert.deepEqual(resources.nodes, [12, 15])
  assert.ok([1, 2, 3, 4, 5].every(channel => resources.channels.has(channel)))
  assert.equal(resources.channels.has(8), false)
  assert.deepEqual(usedMasterResources([floor]).nodes, [])
})

test('expansion preserves required mapping and status while excluding read-only fields', () => {
  const input = expandedFloorInput(floor, 3, 4)
  assert.deepEqual(input, {
    room_id: 2, floor_number: 3, floor_name: 'Tầng 3', master_id: 11,
    node_address: 12, misting_ssr_channel: 1, status: 'INACTIVE', total_rows: 3, total_columns: 4,
  })
  assert.equal(floor.total_columns, 3)
  assert.doesNotThrow(() => expandedFloorInput(floor, 3, 3))
})

test('resizing accepts a reduction of either axis, including mixed shrink and expansion', () => {
  for (const [rows, columns] of [[2, 3], [3, 2], [2, 4], [4, 2]]) {
    const input = expandedFloorInput(floor, rows, columns)
    assert.equal(input.total_rows, rows)
    assert.equal(input.total_columns, columns)
    assert.equal(input.master_id, floor.master_id)
    assert.equal(input.node_address, floor.node_address)
    assert.equal(input.misting_ssr_channel, floor.misting_ssr_channel)
  }
})

test('resizing rejects fractions, nonpositive values, excessive totals and missing status', () => {
  for (const [rows, columns] of [[3.5, 4], [0, 4], [4, -1], [NaN, 3], [3, Infinity], [101, 100]]) {
    assert.throws(() => expandedFloorInput(floor, rows, columns))
  }
  assert.throws(() => expandedFloorInput({ ...floor, status: undefined }, 3, 4))
})

test('renaming preserves mapping, inactive status and dimensions without copying read-only fields', () => {
  assert.deepEqual(renamedFloorInput(floor, '  Tầng nấm bào ngư  '), {
    room_id: 2, floor_number: 3, floor_name: 'Tầng nấm bào ngư', master_id: 11,
    node_address: 12, misting_ssr_channel: 1, status: 'INACTIVE', total_rows: 3, total_columns: 3,
  })
  assert.equal(floor.floor_name, 'Tầng 3')
  const legacy = { ...floor }
  delete legacy.total_rows
  delete legacy.total_columns
  const input = renamedFloorInput(legacy, 'Tầng mới')
  assert.equal(Object.hasOwn(input, 'total_rows'), false)
  assert.equal(Object.hasOwn(input, 'total_columns'), false)
  assert.equal(renamedFloorInput({ ...floor, total_rows: null }, 'Tầng mới').total_rows, null)
})

test('renaming rejects blank or excessive names and unknown status', () => {
  for (const name of ['', '  ', 'A'.repeat(201)]) assert.throws(() => renamedFloorInput(floor, name))
  assert.doesNotThrow(() => renamedFloorInput(floor, 'A'.repeat(200)))
  assert.throws(() => renamedFloorInput({ ...floor, status: undefined }, 'Tên hợp lệ'))
})
