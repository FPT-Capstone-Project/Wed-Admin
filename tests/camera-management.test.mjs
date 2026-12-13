import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'
import { cameraFloorLabel, cameraRoomLabel } from '../src/features/cameras/utils/camera-location.ts'
import { resolveFloorCamera } from '../src/pages/devices/utils/floor-camera.utils.ts'
import { ensureArray, ensureObject } from '../src/shared/api/response-normalizer.ts'

function loadModule(file, dependencies = {}, globals = {}) {
  const source = readFileSync(new URL(file, import.meta.url), 'utf8')
    .replace('import.meta.env.VITE_IMOU_API_DOMAIN', 'undefined')
  const output = ts.transpileModule(source, { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX,
  } }).outputText
  const exports = {}
  runInNewContext(output, {
    exports, require: name => {
      if (Object.hasOwn(dependencies, name)) return dependencies[name]
      if (name.endsWith('.css')) return {}
      throw new Error(`Unexpected dependency: ${name}`)
    }, ...globals,
  })
  return exports
}

const sdk = loadModule('../src/features/cameras/utils/imou-player.sdk.ts')
const camera = { id: 1, cameraCode: 'imou-device', cameraName: 'Camera A', roomId: 2,
  roomName: 'Phòng nuôi A', floorId: 7, floorName: 'Tầng trên', status: 'ONLINE', streamUrl: null }

test('locations use API values and never invent a default floor', () => {
  assert.equal(cameraFloorLabel(camera), 'Tầng trên')
  assert.equal(cameraRoomLabel(camera), 'Phòng nuôi A')
  assert.equal(cameraFloorLabel({ ...camera, floorName: null, floorNumber: 3 }), 'Tầng 3')
  assert.equal(cameraFloorLabel({ ...camera, floorName: null, floorId: null }), 'Chưa gán tầng')
  assert.equal(cameraFloorLabel({ ...camera, floorName: null }), 'Tầng #7')
  assert.equal(cameraRoomLabel({ ...camera, roomName: 'Room 1', roomCode: 'ROOM001' }), 'Phòng nuôi 1')
  assert.equal(cameraRoomLabel({ ...camera, roomName: 'Phòng Nuôi 2', roomCode: 'ROOM002' }), 'Phòng Nuôi 2')
})

function cameraApiWithClient(apiClient) {
  return loadModule('../src/features/cameras/api/camera.api.ts', {
    '../../../shared/api/client': { apiClient },
    '../../../shared/api/response-normalizer': { ensureArray, ensureObject },
    '../../../types/camera.types': { CAMERA_STATUSES: ['ONLINE', 'OFFLINE', 'INACTIVE'] },
  }).cameraApi
}

test('camera health uses the documented GET and default channel, preserving real online/offline results', async () => {
  const requests = []
  let health = { cameraId: 1, cameraName: 'Camera A', channelId: '0', online: true, status: 'ACTIVE', checkedAt: '2026-12-13T13:19:07.783Z' }
  const api = cameraApiWithClient({ get: async (url, config) => {
    requests.push([url, config.params.channelId])
    return { data: { data: health } }
  } })
  assert.equal((await api.checkHealth(1)).online, true)
  health = { ...health, online: false, status: 'OFFLINE' }
  assert.equal((await api.checkHealth(1, { channelId: '2' })).online, false)
  assert.deepEqual(requests, [['/api/cameras/1/health', '0'], ['/api/cameras/1/health', '2']])
})

test('health errors and malformed responses cannot become a false offline result', async () => {
  const unavailable = Object.assign(Error('Imou chưa được cấu hình'), { status: 503 })
  const api = cameraApiWithClient({ get: async () => { throw unavailable } })
  await assert.rejects(api.checkHealth(1), error => error === unavailable)
  for (const result of [null, {}, { cameraId: 1, online: 'false' },
    { cameraId: 9, online: true, status: 'ACTIVE', checkedAt: '2026-12-13T13:19:07.783Z' }]) {
    const invalid = cameraApiWithClient({ get: async () => ({ data: { data: result } }) })
    await assert.rejects(invalid.checkHealth(1), /kết quả kiểm tra kết nối hợp lệ/)
  }
})

test('camera assignments use camelCase floorId and explicitly send null to unassign', async () => {
  const requests = []
  const api = cameraApiWithClient({ put: async (url, payload) => {
    requests.push([url, payload])
    return { data: { data: { camera_id: 1, room_id: 2, floor_id: payload.floorId } } }
  } })
  assert.equal((await api.update(1, { floorId: 7 })).floorId, 7)
  assert.equal((await api.update(1, { floorId: null })).floorId, null)
  assert.deepEqual(requests, [['/api/cameras/1', { floorId: 7 }], ['/api/cameras/1', { floorId: null }]])
})

test('connection state comes from health online and keeps inactive distinct from offline', () => {
  const { cameraConnectionStatus } = loadModule('../src/features/cameras/hooks/useCameraHealthChecks.ts', {
    '@tanstack/react-query': {}, '../api/camera.api': {}, './useCameras': {},
  })
  assert.equal(cameraConnectionStatus(), undefined)
  assert.equal(cameraConnectionStatus({ online: true, status: 'ACTIVE' }), 'ONLINE')
  assert.equal(cameraConnectionStatus({ online: false, status: 'OFFLINE' }), 'OFFLINE')
  assert.equal(cameraConnectionStatus({ online: false, status: 'INACTIVE' }), 'INACTIVE')
})

test('floor resolution uses real assignments and never assigns a room camera to the first floor', () => {
  assert.equal(resolveFloorCamera({ floor_id: 7, room_id: 2, floor_number: 3 }, [camera]).camera, camera)
  assert.equal(resolveFloorCamera({ floor_id: 7, room_id: 9, floor_number: 3 }, [camera]).camera, null)
  assert.equal(resolveFloorCamera({ floor_id: 8, room_id: 2, floor_number: 1 }, [{ ...camera, floorId: null }]).camera, null)
})

test('SDK offline messages become a Vietnamese connection error', () => {
  assert.equal(sdk.isImouDeviceOffline('Device is offline.'), true)
  assert.equal(sdk.isImouDeviceOffline('DEVICE IS OFFLINE'), true)
  assert.equal(sdk.isImouDeviceOffline('Connecting...'), false)
  assert.match(sdk.describeImouPlayerError({ errMsg: 'Device is offline.' }), /Camera mất kết nối/)
})

async function mountPlayer() {
  const states = []
  const refs = []
  let stateIndex = 0
  let refIndex = 0
  let effect
  let cleanup
  const intervals = new Map()
  const timeouts = new Map()
  let timerId = 0
  let player
  const host = { clientWidth: 640, replaceChildren() {}, appendChild() {} }
  const node = (type, props) => ({ type, props })
  const react = {
    useState: initial => {
      const index = stateIndex++
      if (!(index in states)) states[index] = initial
      return [states[index], next => { states[index] = typeof next === 'function' ? next(states[index]) : next }]
    },
    useRef: initial => {
      const index = refIndex++
      refs[index] ??= { current: index === 0 ? host : initial }
      return refs[index]
    },
    useCallback: fn => fn,
    useEffect: fn => { effect = fn },
  }
  class Player {
    status = { message: '' }
    constructor(options) { this.options = options; player = this }
    stop() { this.stopped = true }
    destroy() { this.destroyed = true }
  }
  const module = loadModule('../src/features/cameras/components/CameraStreamModal.tsx', {
    react, 'react/jsx-runtime': { jsx: node, jsxs: node },
    antd: { Alert: 'Alert', Button: 'Button', Modal: 'Modal', Radio: { Group: 'RadioGroup', Button: 'RadioButton' },
      Space: 'Space', Spin: 'Spin', Typography: { Text: 'Text', Paragraph: 'Paragraph' } },
    '@ant-design/icons': { ReloadOutlined: 'Reload' },
    '../hooks/useCameras': { useImouPlayerToken: () => ({ data: { kitToken: 'kit-token', deviceId: 'imou-device', channelId: '0' }, refetch() {} }) },
    '../../../shared/api/error-mapper': { resolveApiErrorMessage: error => String(error) },
    '../../../shared/ui': { ActionButton: 'ActionButton', EmptyState: 'EmptyState' },
    '../utils/camera-location': { cameraFloorLabel, cameraRoomLabel },
    '../utils/imou-player.sdk': { ...sdk, loadImouPlayerSdk: async () => Player },
  }, {
    window: {
      requestAnimationFrame: fn => fn(), devicePixelRatio: 1,
      setTimeout: fn => { timeouts.set(++timerId, fn); return timerId },
      clearTimeout: id => timeouts.delete(id),
      setInterval: fn => { intervals.set(++timerId, fn); return timerId },
      clearInterval: id => intervals.delete(id),
    },
    document: { createElement: () => ({}) }, performance: { now: () => 1000 },
  })
  const render = () => {
    stateIndex = 0
    refIndex = 0
    return module.CameraStreamModal({ open: true, camera, onClose() {} })
  }
  render()
  cleanup = effect()
  await new Promise(resolve => setImmediate(resolve))
  return { render, get player() { return player }, intervals, timeouts, cleanup }
}

function contains(tree, type) {
  if (Array.isArray(tree)) return tree.some(child => contains(child, type))
  if (!tree || typeof tree !== 'object') return false
  return tree.type === type || contains(tree.props?.children, type)
}

test('status.message offline removes loading immediately without an SDK error callback', async () => {
  const fixture = await mountPlayer()
  assert.equal(contains(fixture.render(), 'Spin'), true)
  fixture.player.status.message = 'Device is offline.'
  for (const tick of fixture.intervals.values()) tick()
  const tree = fixture.render()
  assert.equal(contains(tree, 'Spin'), false)
  assert.equal(contains(tree, 'Alert'), true)
  assert.equal(fixture.timeouts.size, 0)
  assert.match(JSON.stringify(tree.props.title), /Tầng trên/)
  fixture.cleanup()
  assert.equal(fixture.intervals.size, 0)
  assert.equal(fixture.player.destroyed, true)
})

test('SDK errors and offline callbacks both remove loading and cancel the boot timeout', async () => {
  for (const event of ['error', 'offline']) {
    const fixture = await mountPlayer()
    if (event === 'error') fixture.player.options.handleError({ errMsg: 'Device is offline.' })
    else fixture.player.options.handleCallBack({ type: 'offline' })
    assert.equal(contains(fixture.render(), 'Spin'), false)
    assert.equal(fixture.timeouts.size, 0)
    fixture.cleanup()
  }
})
