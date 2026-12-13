import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { runInNewContext } from 'node:vm'
import { ensureArray, ensureObject } from '../src/shared/api/response-normalizer.ts'
import { renamedFloorInput } from '../src/features/rooms/utils/floor-grid.utils.ts'

const require = createRequire(import.meta.url)
const ts = require('typescript')
function loadModule(path, dependencies) {
  const source = readFileSync(new URL(path, import.meta.url), 'utf8')
  const code = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText
  const exports = {}
  runInNewContext(code, { exports, require: id => {
    if (!(id in dependencies)) throw new Error(`Unexpected dependency: ${id}`)
    return dependencies[id]
  } })
  return exports
}

test('editing a room sends documented fields, clears description and deletes only the requested ID', async () => {
  const requests = []
  const { cultivationRoomApi } = loadModule('../src/features/rooms/api/cultivation-room.api.ts', {
    '../../../shared/api/client': { apiClient: {
      put: async (url, body) => requests.push({ method: 'PUT', url, body: JSON.parse(JSON.stringify(body)) }),
      delete: async url => requests.push({ method: 'DELETE', url }),
    } },
    '../../../shared/api/response-normalizer': { ensureArray, ensureObject },
  })
  await cultivationRoomApi.update(17, { room_code: ' ROOM-B ', room_name: ' Phòng B ', description: ' ', status: 'INACTIVE' })
  await cultivationRoomApi.remove(17)
  assert.deepEqual(requests, [
    { method: 'PUT', url: '/api/cultivation-rooms/17', body: {
      roomCode: 'ROOM-B', roomName: 'Phòng B', description: null, status: 'INACTIVE',
    } },
    { method: 'DELETE', url: '/api/cultivation-rooms/17' },
  ])
})

function managementHook(overrides = {}) {
  return loadModule('../src/features/rooms/hooks/useRoomManagement.ts', {
    antd: { App: { useApp: () => ({ message: { success() {} } }) } },
    '@tanstack/react-query': { useMutation: options => options, useQueryClient: () => ({ invalidateQueries: async () => {} }) },
    '../../../shared/api/error': {
      extractApiError: error => ({ status: error.status, message: 'Dữ liệu bị xung đột.' }),
      getApiErrorMessage: () => 'Không thể kết nối máy chủ.',
    },
    '../api/cultivation-room.api': { cultivationRoomApi: {} },
    '../api/floor-grid.api': { floorGridApi: {} },
    '../utils/floor-grid.utils': { renamedFloorInput },
    './useCultivation': { cultivationKeys: { all: ['cultivation'] } },
    '../../devices/hooks/useIoT': { iotKeys: { floors: () => ['iot', 'floors'], masters: () => ['iot', 'masters'] } },
    '../../cameras/hooks/useCameras': { cameraKeys: { all: ['cameras'] } },
    '../../dashboard/hooks/useDashboardMetrics': { dashboardKeys: { all: ['dashboard'] } },
    ...overrides,
  })
}

test('renaming updates the floor ID rather than the room ID and never generates trays', async () => {
  const requests = []
  const { useRoomManagement } = managementHook({
    '../api/floor-grid.api': { floorGridApi: {
      update: async (id, input) => requests.push({ id, input }),
      generate: () => assert.fail('Renaming must not generate trays'),
    } },
  })
  const floor = { floor_id: 23, room_id: 2, floor_number: 4, floor_name: 'Tầng 4', master_id: 8,
    node_address: 11, misting_ssr_channel: 5, status: 'ACTIVE', total_rows: 3, total_columns: 4 }
  const mutation = useRoomManagement(() => {})
  await mutation.mutationFn({ kind: 'rename-floor', floor, name: 'Khu ươm' })
  assert.deepEqual(requests, [{ id: 23, input: { room_id: 2, floor_number: 4, floor_name: 'Khu ươm',
    master_id: 8, node_address: 11, misting_ssr_channel: 5, status: 'ACTIVE', total_rows: 3, total_columns: 4 } }])
})

test('delete conflicts explain linked data and floor conflicts explain stopping AUTO', () => {
  const { roomManagementError } = managementHook()
  const message = roomManagementError({ status: 409 }, 'delete-room')
  assert.match(message, /Không thể xóa phòng/)
  assert.equal(message, 'Không thể xóa phòng vì vẫn còn dữ liệu liên kết (tầng hoặc camera). Vui lòng gỡ bỏ trước khi xóa.')
  assert.match(roomManagementError({ status: 409 }, 'delete-floor'), /khay đang được thuê, lịch sử phiên trồng hoặc cấu hình ràng buộc/)
  assert.match(roomManagementError({ status: 409 }, 'rename-floor'), /AUTO phun sương\/quạt/)
  assert.match(roomManagementError({ status: 409 }, 'edit-room'), /mã phòng/)
  assert.equal(roomManagementError({ status: 500 }, 'delete-room'), 'Không thể kết nối máy chủ.')
})

test('deleting a populated floor removes trays before the floor; an empty floor skips the tray request', async () => {
  const calls = []
  const { useRoomManagement } = managementHook({
    '../api/floor-grid.api': { floorGridApi: {
      deleteFloorTrays: async id => calls.push(['trays', id]),
      deleteFloor: async id => calls.push(['floor', id]),
    } },
  })
  const mutation = useRoomManagement(() => {})
  await mutation.mutationFn({ kind: 'delete-floor', floorId: 23, hasTrays: true })
  await mutation.mutationFn({ kind: 'delete-floor', floorId: 24, hasTrays: false })
  assert.deepEqual(calls, [['trays', 23], ['floor', 23], ['floor', 24]])
  assert.equal(mutation.retry, false)
})

test('a tray deletion conflict stops before deleting the floor', async () => {
  const calls = []
  const conflict = { status: 409 }
  const { useRoomManagement } = managementHook({
    '../api/floor-grid.api': { floorGridApi: {
      deleteFloorTrays: async id => { calls.push(['trays', id]); throw conflict },
      deleteFloor: async () => assert.fail('Floor deletion must stop after tray conflict'),
    } },
  })
  await assert.rejects(useRoomManagement(() => {}).mutationFn({ kind: 'delete-floor', floorId: 23, hasTrays: true }), error => error === conflict)
  assert.deepEqual(calls, [['trays', 23]])
})

test('a floor conflict after deleting trays reports the partial result and refreshes all linked lists', async () => {
  const refreshed = []
  const { useRoomManagement, roomManagementError } = managementHook({
    '@tanstack/react-query': { useMutation: options => options, useQueryClient: () => ({
      invalidateQueries: async options => refreshed.push(JSON.parse(JSON.stringify(options))),
    }) },
    '../api/floor-grid.api': { floorGridApi: {
      deleteFloorTrays: async () => {},
      deleteFloor: async () => { throw { status: 409 } },
    } },
  })
  const mutation = useRoomManagement(() => assert.fail('A partial failure must not close the modal as success'))
  const input = { kind: 'delete-floor', floorId: 23, hasTrays: true }
  let failure
  try { await mutation.mutationFn(input) } catch (error) { failure = error }
  assert.ok(failure)
  const message = roomManagementError(failure, 'delete-floor')
  assert.match(message, /Đã xóa khay trống nhưng chưa xóa được tầng/)
  assert.match(message, /lịch sử phiên trồng/)
  await mutation.onError(failure, input)
  assert.ok(refreshed.some(options => options.queryKey[0] === 'cultivation'))
  assert.ok(refreshed.some(options => options.queryKey[1] === 'floors'))
  assert.ok(refreshed.some(options => options.queryKey[1] === 'masters'))
  assert.ok(refreshed.some(options => options.queryKey[0] === 'floor-grid-configuration'))
})

test('room deletion uses the IoT API and refreshes masters and creation dropdowns on success', async () => {
  const calls = []
  const { useRoomManagement } = managementHook({
    '@tanstack/react-query': { useMutation: options => options, useQueryClient: () => ({
      invalidateQueries: async options => calls.push(['refresh', JSON.parse(JSON.stringify(options))]),
    }) },
    '../api/cultivation-room.api': { cultivationRoomApi: { remove: () => assert.fail('Use IoT room deletion') } },
    '../api/floor-grid.api': { floorGridApi: { deleteRoom: async id => calls.push(['delete', id]) } },
  })
  let closed = false
  const mutation = useRoomManagement(() => { closed = true })
  const input = { kind: 'delete-room', roomId: 17 }
  await mutation.mutationFn(input)
  await mutation.onSuccess(undefined, input)
  assert.deepEqual(calls[0], ['delete', 17])
  assert.ok(calls.some(call => call[0] === 'refresh' && call[1].queryKey[1] === 'masters' && call[1].refetchType === 'all'))
  assert.ok(calls.some(call => call[0] === 'refresh' && call[1].queryKey[0] === 'floor-grid-configuration'))
  assert.equal(closed, true)
})

test('successful room edits invalidate room, floor, dashboard and camera caches', async () => {
  const refreshed = []
  const { useRoomManagement } = managementHook({
    '@tanstack/react-query': { useMutation: options => options, useQueryClient: () => ({
      invalidateQueries: async options => refreshed.push(options),
    }) },
  })
  const mutation = useRoomManagement(() => {})
  const input = { kind: 'edit-room', roomId: 7, input: { room_code: 'R7', room_name: 'Phòng nuôi 7', description: null, status: 'ACTIVE' } }
  await mutation.onSuccess(undefined, input)
  assert.ok(refreshed.some(query => query.queryKey[0] === 'cultivation'))
  assert.ok(refreshed.some(query => query.queryKey[0] === 'iot' && query.queryKey[1] === 'floors'))
  assert.ok(refreshed.some(query => query.queryKey[0] === 'dashboard'))
  assert.ok(refreshed.some(query => query.queryKey[0] === 'cameras'))
})

function deletionModal(target, floors, trays = [], fetching = false) {
  const submitted = []
  const jsx = (type, props) => ({ type, props })
  const { RoomManagementModal } = loadModule('../src/features/rooms/components/RoomManagementModal.tsx', {
    'react/jsx-runtime': { jsx, jsxs: jsx },
    antd: { Alert: 'Alert', Button: 'Button', Form: 'Form', Input: 'Input', Modal: 'Modal', Select: 'Select', Spin: 'Spin', Typography: { Paragraph: 'Paragraph' } },
    '@tanstack/react-query': { useQuery: () => ({ data: floors, isFetching: fetching, error: null }) },
    '../../../shared/api/error': { getApiErrorMessage: () => 'Không tải được dữ liệu.' },
    '../../devices/api/iot.api': { autoMistingApi: { listFloors() {} } },
    '../../devices/hooks/useIoT': { iotKeys: { floors: () => ['iot', 'floors'] } },
    '../hooks/useCultivation': {
      useCultivationRoom: () => ({}),
      useCultivationTrays: () => ({ data: trays, isSuccess: true, isFetching: false, error: null }),
    },
    '../hooks/useRoomManagement': {
      useRoomManagement: () => ({ mutate: input => submitted.push(JSON.parse(JSON.stringify(input))), isPending: false }),
      roomManagementError: () => '',
    },
  })
  return { rendered: RoomManagementModal({ target, onClose() {} }), submitted }
}

test('room confirmation blocks deletion when fresh data still contains floors', () => {
  const { rendered, submitted } = deletionModal({ kind: 'delete-room', roomId: 17, label: 'Phòng B' }, [{ floor_id: 23, room_id: 17 }])
  const button = rendered.props.footer[1]
  assert.equal(button.props.disabled, true)
  button.props.onClick()
  assert.deepEqual(submitted, [])
  const allowed = deletionModal({ kind: 'delete-room', roomId: 17, label: 'Phòng B' }, [{ floor_id: 24, room_id: 18 }])
  allowed.rendered.props.footer[1].props.onClick()
  assert.deepEqual(allowed.submitted, [{ kind: 'delete-room', roomId: 17 }])
})

test('floor confirmation counts every tray on the selected floor and waits for current data', () => {
  const target = { kind: 'delete-floor', floorId: 23, label: 'Tầng 3' }
  const floors = [{ floor_id: 23, room_id: 17 }]
  const trays = [{ floor_id: 23 }, { floor_id: 24 }, { floor_id: null }]
  const populated = deletionModal(target, floors, trays)
  populated.rendered.props.footer[1].props.onClick()
  assert.deepEqual(populated.submitted, [{ kind: 'delete-floor', floorId: 23, hasTrays: true }])
  const empty = deletionModal(target, floors)
  empty.rendered.props.footer[1].props.onClick()
  assert.deepEqual(empty.submitted, [{ kind: 'delete-floor', floorId: 23, hasTrays: false }])
  const loading = deletionModal(target, floors, trays, true)
  assert.equal(loading.rendered.props.footer[1].props.disabled, true)
  loading.rendered.props.footer[1].props.onClick()
  assert.deepEqual(loading.submitted, [])
})
