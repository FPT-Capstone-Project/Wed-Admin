import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { runInNewContext } from 'node:vm'
import { ensureObject } from '../src/shared/api/response-normalizer.ts'

const require = createRequire(import.meta.url)
const ts = require('typescript')
const source = readFileSync(new URL('../src/features/rooms/api/floor-grid.api.ts', import.meta.url), 'utf8')
const code = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText

function apiWithPost(post, put = async () => {}, deleteRequest = async () => {}) {
  const exports = {}
  runInNewContext(code, {
    exports,
    require: id => id.endsWith('/client') ? { apiClient: { post, put, delete: deleteRequest } } : { ensureObject },
  })
  return exports.floorGridApi
}

test('room creation maps form fields to the documented API payload and unwraps the room', async () => {
  const room = { room_id: 15, room_code: 'master02', room_name: 'Phòng nuôi B', masterId: 'master02' }
  const requests = []
  const api = apiWithPost(async (url, body) => {
    requests.push({ url, body: JSON.parse(JSON.stringify(body)) })
    return { data: { data: room } }
  })
  const result = await api.createRoom({
    masterId: ' master02 ', room_name: ' Phòng nuôi B ', description: ' Khu B ', status: 'ACTIVE',
  })
  assert.equal(result, room)
  assert.deepEqual(requests, [{ url: '/api/iot/rooms', body: {
    masterId: 'master02', room_name: 'Phòng nuôi B',
  } }])
})

test('IoT deletion requests use exact floor and room endpoints with no body', async () => {
  const requests = []
  const api = apiWithPost(async () => {}, async () => {}, async (...args) => requests.push(args))
  await api.deleteFloorTrays(21)
  await api.resetFloorTrays(21)
  await api.deleteFloor(21)
  await api.deleteRoom(15)
  assert.deepEqual(requests, [
    ['/api/iot/floors/21/trays'], ['/api/iot/floors/21/trays/reset'], ['/api/iot/floors/21'], ['/api/iot/rooms/15'],
  ])
})

test('room creation sends only the two fields accepted by the IoT room schema', async () => {
  const api = apiWithPost(async (_, body) => {
    assert.equal(Object.hasOwn(body, 'description'), false)
    assert.equal(Object.hasOwn(body, 'status'), false)
    assert.equal(Object.hasOwn(body, 'room_code'), false)
    assert.equal(Object.keys(body).length, 2)
    return { data: { room_id: 16 } }
  })
  assert.equal((await api.createRoom({
    masterId: 'master03', room_code: 'ROOM-C', room_name: 'Phòng C', description: '  ', status: 'MAINTENANCE',
  })).room_id, 16)
})

test('room creation propagates conflicts and rejects responses without a valid room ID', async () => {
  const conflict = { response: { status: 409 } }
  const api = apiWithPost(async () => { throw conflict })
  const input = { masterId: 'master02', room_name: 'Phòng B' }
  await assert.rejects(api.createRoom(input), error => error === conflict)
  for (const room_id of [undefined, 0, -1, '15']) {
    const invalidApi = apiWithPost(async () => ({ data: { data: { room_id } } }))
    await assert.rejects(invalidApi.createRoom(input), /chưa trả về mã định danh phòng/)
  }
})

test('floor creation and expansion allow only schema fields; tray generation has no body', async () => {
  const requests = []
  const api = apiWithPost(async (url, body) => {
    requests.push({ url, body: body && JSON.parse(JSON.stringify(body)) })
    return url.endsWith('/generate')
      ? { data: { data: { floor_id: 21, created_count: 3, total: 12 } } }
      : { data: { data: { floor_id: 21 } } }
  }, async (url, body) => requests.push({ url, body: JSON.parse(JSON.stringify(body)) }))
  const input = { room_id: 15, floor_number: 1, floor_name: ' Tầng 1 ', master_id: 2,
    node_address: 1, misting_ssr_channel: 1, status: 'ACTIVE', total_rows: 3, total_columns: 4,
    floor_id: 21, fan_ssr_channel: 8 }
  const expected = { room_id: 15, floor_number: 1, floor_name: 'Tầng 1', master_id: 2,
    node_address: 1, misting_ssr_channel: 1, status: 'ACTIVE', total_rows: 3, total_columns: 4 }
  assert.equal(await api.create(input), 21)
  await api.update(21, input)
  assert.equal((await api.generate(21)).created_count, 3)
  assert.deepEqual(requests, [
    { url: '/api/iot/floors', body: expected },
    { url: '/api/iot/floors/21', body: expected },
    { url: '/api/iot/floors/21/trays/generate', body: undefined },
  ])
})
