import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'
import { mastersForRoom, newFloorDefaults } from '../src/features/rooms/utils/floor-grid.utils.ts'

const source = readFileSync(new URL('../src/features/rooms/hooks/useFloorGridConfiguration.ts', import.meta.url), 'utf8')
const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText

function harness() {
  const slots = []
  let index = 0
  const calls = []
  const invalidations = []
  const room = { room_id: 15, room_code: 'master02', room_name: 'Phòng B', masterId: 'master02' }
  const master = { id: 2, masterId: 'master02', cultivationRoomId: 15 }
  let data = { rooms: [], masters: [], floors: [] }
  let reloadFails = false
  let generateFails = false
  let resetFails = false
  let updateFails = false
  let completed = 0
  const state = initial => {
    const key = index++
    if (!(key in slots)) slots[key] = initial
    return [slots[key], value => { slots[key] = value }]
  }
  const dependencies = {
    react: { useState: state, useRef: value => state({ current: value })[0] },
    antd: { App: { useApp: () => ({ message: { success: text => calls.push(['success', text]) } }) } },
    '@tanstack/react-query': {
      useQuery: () => ({ data }),
      useQueryClient: () => ({
        setQueryData: (key, value) => {
          if (key[0] === 'floor-grid-configuration') data = typeof value === 'function' ? value(data) : value
        },
        invalidateQueries: async options => { invalidations.push(options) },
      }),
    },
    '../../devices/api/iot.api': {
      iotApi: { listMasters: async () => { calls.push(['masters']); return [master] } },
      autoMistingApi: { listFloors: async () => [] },
    },
    '../../devices/hooks/useIoT': { iotKeys: { floors: () => ['iot', 'floors'], masters: () => ['iot', 'masters'] } },
    '../../../shared/api/error': { extractApiError: error => ({ status: error.status }), getApiErrorMessage: error => error.message },
    '../api/cultivation-room.api': { cultivationRoomApi: { list: async () => {
      calls.push(['rooms'])
      if (reloadFails) throw Error('Chưa tải được danh sách phòng.')
      return [room]
    } } },
    '../api/floor-grid.api': { floorGridApi: {
      createRoom: async input => { calls.push(['create-room', input]); return room },
      create: async input => { calls.push(['create-floor', input]); return 21 },
      resetFloorTrays: async id => {
        calls.push(['reset', id])
        if (resetFails) throw Object.assign(Error('Không thể reset tầng.'), { status: 409 })
      },
      update: async (id, input) => {
        calls.push(['update-floor', id, input])
        if (updateFails) throw Error('Chưa cập nhật được tầng.')
      },
      generate: async id => {
        calls.push(['generate', id])
        if (generateFails) throw Error('Chưa sinh được khay.')
        return { created_count: 12, total: 12 }
      },
    } },
    './useCultivation': { cultivationKeys: { all: ['cultivation'] } },
    '../../dashboard/utils/environment-history-snapshot': { ENVIRONMENT_HISTORY_KEY: ['dashboard', 'environment-history'] },
    '../utils/floor-grid.utils': { mastersForRoom, newFloorDefaults },
  }
  const exports = {}
  runInNewContext(code, { exports, require: id => {
    if (!(id in dependencies)) throw Error(id)
    return dependencies[id]
  } })
  return {
    render: () => { index = 0; return exports.useFloorGridConfiguration(() => { completed++ }) },
    calls, invalidations, data: () => data, completed: () => completed,
    failReload: value => { reloadFails = value }, failGenerate: value => { generateFails = value },
    failReset: value => { resetFails = value }, failUpdate: value => { updateFails = value },
  }
}

test('creating an IoT room reloads both dropdown sources and selects its assigned numeric master', async () => {
  const h = harness()
  const result = await h.render().createRoom({ masterId: 'master02', room_name: 'Phòng B' })
  assert.equal(result.room.room_id, 15)
  assert.deepEqual(result.defaults, { room_id: 15, floor_number: 1, floor_name: 'Tầng 1', master_id: 2, node_address: 1, misting_ssr_channel: 1 })
  assert.deepEqual(h.calls.slice(0, 3).map(call => call[0]), ['create-room', 'rooms', 'masters'])
  assert.equal(h.data().masters[0].cultivationRoomId, 15)
  assert.equal(h.data().rooms[0].room_id, 15)
  assert.equal(h.completed(), 0)
})

test('a room reload retry never creates the already-saved room twice', async () => {
  const h = harness()
  h.failReload(true)
  assert.equal(await h.render().createRoom({ masterId: 'master02', room_name: 'Phòng B' }), null)
  const pending = h.render()
  assert.equal(pending.pendingRoom.room_id, 15)
  assert.match(pending.saveError, /Phòng và Master đã được lưu/)
  h.failReload(false)
  assert.equal((await pending.createRoom()).defaults.master_id, 2)
  assert.equal(h.calls.filter(call => call[0] === 'create-room').length, 1)
  assert.equal(h.render().pendingRoom, null)
})

test('floor generation follows saving and retries only generation after partial success', async () => {
  const h = harness()
  h.failGenerate(true)
  await h.render().save({ room_id: 15, total_rows: 3, total_columns: 4 })
  assert.equal(h.render().pendingFloorId, 21)
  h.failGenerate(false)
  await h.render().save()
  assert.deepEqual(h.calls.filter(call => ['create-floor', 'generate'].includes(call[0])).map(call => call[0]), ['create-floor', 'generate', 'generate'])
  assert.equal(h.completed(), 1)
  assert.ok(h.invalidations.some(options => options.queryKey.join('/') === 'dashboard/environment-history'))
})

test('grid expansion updates the selected floor before generating additional trays', async () => {
  const h = harness()
  await h.render().save({ room_id: 15, total_rows: 4, total_columns: 4 }, 22)
  assert.deepEqual(h.calls.slice(0, 2).map(call => call[0]), ['update-floor', 'generate'])
  assert.equal(h.calls[0][1], 22)
  assert.equal(h.calls[1][1], 22)
  assert.equal(h.calls.some(call => call[0] === 'reset'), false)
})

test('confirmed shrinking resets positions before updating the floor and generating trays', async () => {
  const h = harness()
  const input = { room_id: 15, total_rows: 2, total_columns: 3 }
  await h.render().save(input, 22, true)
  assert.deepEqual(h.calls.slice(0, 3).map(call => call[0]), ['reset', 'update-floor', 'generate'])
  assert.equal(h.calls[0][1], 22)
  assert.equal(h.calls[1][2], input)
  assert.equal(h.completed(), 1)
})

test('a reset conflict stops the resize without updating dimensions or generating trays', async () => {
  const h = harness()
  h.failReset(true)
  await h.render().save({ total_rows: 2, total_columns: 3 }, 22, true)
  assert.deepEqual(h.calls.map(call => call[0]), ['reset'])
  assert.equal(h.render().pendingFloorUpdate, null)
  assert.equal(h.render().pendingFloorId, null)
  assert.match(h.render().saveError, /lịch sử trồng/)
  assert.match(h.render().saveError, /OFF/)
})

test('after a successful reset, retrying an update failure never repeats the reset', async () => {
  const h = harness()
  const input = { room_id: 15, total_rows: 2, total_columns: 3 }
  h.failUpdate(true)
  await h.render().save(input, 22, true)
  assert.equal(h.render().pendingFloorUpdate.input, input)
  assert.equal(h.render().pendingFloorId, null)
  h.failUpdate(false)
  await h.render().save()
  assert.deepEqual(h.calls.slice(0, 4).map(call => call[0]), ['reset', 'update-floor', 'update-floor', 'generate'])
  assert.equal(h.completed(), 1)
})

test('after shrinking, retrying generation never repeats reset or update', async () => {
  const h = harness()
  h.failGenerate(true)
  await h.render().save({ total_rows: 2, total_columns: 3 }, 22, true)
  assert.equal(h.render().pendingFloorId, 22)
  assert.equal(h.render().pendingFloorUpdate, null)
  h.failGenerate(false)
  await h.render().save()
  assert.deepEqual(h.calls.slice(0, 4).map(call => call[0]), ['reset', 'update-floor', 'generate', 'generate'])
  assert.equal(h.completed(), 1)
})
