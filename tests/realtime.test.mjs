import test from 'node:test'
import assert from 'node:assert/strict'
import { QueryClient, QueryObserver } from '@tanstack/react-query'
import { RoomRegistry } from '../src/shared/realtime/room-registry.ts'
import { TelemetryOrder, createIotRealtime } from '../src/shared/realtime/iot-realtime.ts'
import { normalizeConsultation } from '../src/features/disease-management/api/issues.normalizers.ts'
import { normalizeDailyInspection } from '../src/features/sessions/api/session-inspection-normalizer.ts'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'
import { createSessionRealtime, refreshNotifications, SESSION_GROUPS, sessionQueryMatches } from '../src/shared/realtime/session-realtime.ts'
import * as realtimeState from '../src/shared/realtime/realtime-state.ts'
import { normalizeSessionGrowthStatus } from '../src/features/sessions/api/session-growth-normalizer.ts'
import { resolveSocketUrl } from '../src/shared/realtime/socket-url.ts'
import { normalizeFloorEnvironment } from '../src/features/devices/api/environment-normalizer.ts'
import { displayEnvironment } from '../src/features/devices/api/environment-display.ts'
import { summarizeFarmClimate } from '../src/features/rooms/utils/farm-climate.utils.ts'
import { reconcileConnection } from '../src/shared/realtime/reconcile-connection.ts'

test('provider rotates auth, reconciles reconnect, preserves scoped subscriptions and disposes listeners', () => {
  const client = new QueryClient()
  let state = { isAuthenticated: true, accessToken: 'first', user: { roleId: 1 } }
  let notify, effect, cleanup
  const handlers = new Map()
  const emitted = []
  const socket = {
    connected: false, auth: {}, disconnects: 0, connects: 0,
    connect() { this.connects++; return this },
    disconnect() { this.connected = false; this.disconnects++; return this },
    on(name, fn) { handlers.set(name, fn); return this },
    off(name, fn) { if (handlers.get(name) === fn) handlers.delete(name); return this },
    emit(name, payload) { emitted.push([name, payload]); return this },
  }
  const context = { Provider: 'provider' }
  const source = readFileSync(new URL('../src/shared/realtime/realtime-provider.tsx', import.meta.url), 'utf8')
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText
  const exports = {}
  runInNewContext(code, { exports, require(name) {
    if (name === 'react') return { useState: factory => [factory()], useEffect: fn => { effect = fn } }
    if (name === 'react/jsx-runtime') return { jsx: (_type, props) => props }
    if (name === '@tanstack/react-query') return { useQueryClient: () => client }
    if (name.endsWith('/auth.store')) return { useAuthStore: { getState: () => state, subscribe: fn => { notify = fn; return () => { notify = undefined } } } }
    if (name === './socket-client') return { createSocketClient: () => socket }
    if (name === './room-registry') return { RoomRegistry }
    if (name === './realtime-context') return { RealtimeContext: context }
    if (name === './iot-realtime') return { createIotRealtime }
    if (name === './reconcile-connection') return { reconcileConnection }
    if (name === './session-realtime') return { createSessionRealtime, refreshNotifications }
    if (name === './realtime-state') return realtimeState
    throw Error(name)
  } })
  const rendered = exports.RealtimeProvider({ children: null })
  const release = rendered.value.acquire({ type: 'consultation', id: 9 })
  cleanup = effect()
  assert.equal(socket.auth.token, 'first')
  socket.connected = true; handlers.get('connect')()
  assert.equal(emitted.length, 1)
  handlers.get('user:presence.snapshot')({ userIds: [2, 3] })
  handlers.get('user:presence.updated')({ userId: 2, online: false })
  assert.equal(realtimeState.useRealtimeState.getState().onlineUserIds.has(3), true)
  assert.equal(realtimeState.useRealtimeState.getState().onlineUserIds.has(2), false)
  state.user = { roleId: 2 }
  handlers.get('user:presence.snapshot')({ userIds: [99] })
  assert.equal(realtimeState.useRealtimeState.getState().onlineUserIds.has(99), false)
  client.setQueryData(['notifications', 'unread-count'], {})
  handlers.get('notification:new')({ notification_id: 1 })
  assert.equal(client.getQueryState(['notifications', 'unread-count']).isInvalidated, true)
  client.setQueryData(['issues', 'consultation', 9], { issue_id: 2 })
  client.setQueryData(['issues', 'detail', 2], {})
  client.setQueryData(['issues', 'detail', 3], {})
  handlers.get('consultation:updated')({ consultationId: 9, changeType: 'CLOSED' })
  assert.equal(client.getQueryState(['issues', 'detail', 2]).isInvalidated, true)
  assert.equal(client.getQueryState(['issues', 'detail', 3]).isInvalidated, false)
  for (const key of [['complaints', 'list'], ['complaints', 'detail', 7]]) client.setQueryData(key, {})
  handlers.get('complaint:updated')({})
  assert.equal(client.getQueryState(['complaints', 'detail', 7]).isInvalidated, true)
  client.setQueryData(['admin-orders', 'detail', 11], {})
  handlers.get('order:updated')({ orderId: 11 })
  assert.equal(client.getQueryState(['admin-orders', 'detail', 11]).isInvalidated, true)
  client.setQueryData(['issues', 'consultations', 2], {})
  handlers.get('consultation:created')({ sessionId: 12 })
  assert.equal(client.getQueryState(['issues', 'consultations', 2]).isInvalidated, true)
  client.setQueryData(['iot', 'auto-control-status', 4], {})
  client.setQueryData(['iot', 'auto-control-logs', 4, {}], {})
  client.setQueryData(['iot', 'auto-control-status', 5], {})
  handlers.get('iot:auto.updated')({ floorId: 4, runId: 1, status: 'FAULT', reason: null })
  assert.equal(client.getQueryState(['iot', 'auto-control-status', 4]).isInvalidated, true)
  assert.equal(client.getQueryState(['iot', 'auto-control-logs', 4, {}]).isInvalidated, true)
  assert.equal(client.getQueryState(['iot', 'auto-control-status', 5]).isInvalidated, false)
  state = { isAuthenticated: true, accessToken: 'rotated', user: { roleId: 1 } }; notify()
  assert.equal(socket.auth.token, 'rotated')
  assert.equal(socket.connects, 2)
  socket.connected = true; handlers.get('connect')()
  assert.equal(emitted.length, 2)
  state = { isAuthenticated: false, accessToken: null }; notify()
  assert.equal(Object.keys(socket.auth).length, 0)
  assert.equal(socket.connected, false)
  cleanup(); release()
  assert.equal(handlers.size, 0)
  assert.equal(notify, undefined)
  client.clear()
})

for (const [group, changes] of Object.entries(SESSION_GROUPS)) {
  for (const changeType of changes) test(`session event ${changeType} refreshes ${group} and scoped session caches`, () => {
    const event = { sessionId: 7, changeType, occurredAt: '2026-11-29T00:00:00Z' }
    for (const key of [['admin-cultivation-sessions', 'detail', 7], ['farm-session-views', 'detail', 7], ['farm', 'session', 7], ['session-growth-status', 7], ['orders', 2, 'cultivation-audit']]) assert.equal(sessionQueryMatches(key, event), true, String(key))
    assert.equal(sessionQueryMatches(['farm', 'session', 8], event), false)
    assert.equal(sessionQueryMatches(['session-growth-status', 8], event), false)
    assert.equal(sessionQueryMatches(['session-inspections', 'tray', 7, 9], event), group === 'tray')
    assert.equal(sessionQueryMatches(['farm', 'spawn-inspections', 7], event), group === 'spawn')
    assert.equal(sessionQueryMatches(['harvests', 'list', {}], event), group === 'harvest')
    assert.equal(sessionQueryMatches(['harvest-requests', 'admin'], event), group === 'harvest')
    assert.equal(sessionQueryMatches(['cultivation', 'trays'], event), group === 'growth' || group === 'harvest')
    assert.equal(sessionQueryMatches(['iot', 'history', 'm'], event), false)
  })
}

test('session bursts are coalesced and disposed before the next login', async () => {
  let calls = 0
  const bridge = createSessionRealtime({ invalidateQueries() { calls++; return Promise.resolve() } })
  const event = { sessionId: 7, changeType: 'GROWTH_UPDATED' }
  for (let i = 0; i < 10; i++) bridge.updated(event)
  await new Promise(resolve => setTimeout(resolve, 400))
  assert.equal(calls, 1)
  bridge.updated(event); bridge.dispose()
  await new Promise(resolve => setTimeout(resolve, 400))
  assert.equal(calls, 1)
})

test('notification:new marks list, aggregated notifications and unread count stale', async () => {
  const client = new QueryClient()
  const keys = [['notifications', 'list', {}], ['notifications', 'every'], ['notifications', 'unread-count']]
  keys.forEach(key => client.setQueryData(key, {}))
  client.setQueryData(['users', 'list'], {})
  await refreshNotifications(client)
  for (const key of keys) assert.equal(client.getQueryState(key).isInvalidated, true)
  assert.equal(client.getQueryState(['users', 'list']).isInvalidated, false)
  client.clear()
})

test('presence snapshot replaces previous users; updates handle tabs and reset unknown on disconnect', () => {
  realtimeState.applyPresenceSnapshot({ userIds: [1, 2, 2, -1] })
  assert.deepEqual([...realtimeState.useRealtimeState.getState().onlineUserIds], [1, 2])
  realtimeState.applyPresenceUpdate({ userId: 2, online: false })
  realtimeState.applyPresenceUpdate({ userId: 3, online: true })
  assert.deepEqual([...realtimeState.useRealtimeState.getState().onlineUserIds], [1, 3])
  realtimeState.applyPresenceSnapshot({ userIds: [4] })
  assert.deepEqual([...realtimeState.useRealtimeState.getState().onlineUserIds], [4])
  realtimeState.resetRealtimeState()
  assert.equal(realtimeState.useRealtimeState.getState().presenceReady, false)
  assert.equal(realtimeState.useRealtimeState.getState().onlineUserIds.size, 0)
})

test('growth status preserves false, zero, unknown and server synchronization without inference', () => {
  const data = normalizeSessionGrowthStatus({ data: { session_id: 7, session_stage: 'PINNING', synchronization: { is_synchronized: false, total_trays: 2, updated_trays: 0, matching_trays: 0 }, trays: [{ tray_id: 9, tray_code: 'K9', growth_status: null, updated: false, last_inspection_at: null }] } })
  assert.equal(data.synchronization.isSynchronized, false)
  assert.equal(data.synchronization.updatedTrays, 0)
  assert.equal(data.trays[0].updated, false)
  assert.equal(data.trays[0].growthStatus, null)
  assert.equal(normalizeSessionGrowthStatus({}).synchronization.isSynchronized, null)
  assert.deepEqual(normalizeSessionGrowthStatus({ trays: [null, {}, { tray_id: 'invalid' }] }).trays, [])
})

test('socket URL supports dev proxy and production origins with optional /api suffix', () => {
  assert.equal(resolveSocketUrl({ DEV: true, VITE_API_BASE_URL: 'https://api.example.com/api' }), undefined)
  for (const value of ['https://api.example.com', 'https://api.example.com/api', ' https://api.example.com/api/ ']) assert.equal(resolveSocketUrl({ VITE_API_BASE_URL: value }), 'https://api.example.com')
  assert.equal(resolveSocketUrl({ VITE_API_BASE_URL: 'http://localhost:3000/api' }), 'http://localhost:3000')
  assert.equal(resolveSocketUrl({}), undefined)
  assert.throws(() => resolveSocketUrl({ VITE_API_BASE_URL: '/api' }))
  assert.throws(() => resolveSocketUrl({ VITE_API_BASE_URL: 'https://user:pass@example.com' }))
})

test('QR blob view aborts requests and releases object URLs; 404/409 have business messages', async () => {
  const source = readFileSync(new URL('../src/features/rooms/components/TrayQrPanel.tsx', import.meta.url), 'utf8') + '\nexport { QrImage }'
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText
  for (const status of [200, 404, 409]) {
    let effect, options, created = 0, revoked = 0
    const values = []
    const exports = {}
    runInNewContext(code, { exports, AbortController, URL: {
      createObjectURL() { created++; return 'blob:qr' }, revokeObjectURL() { revoked++ },
    }, require(name) {
      if (name === 'react') return { useState: () => [undefined, value => values.push(value)], useEffect: fn => { effect = fn } }
      if (name === 'react/jsx-runtime') return { jsx: (_type, props) => props }
      if (name === 'axios') return { isAxiosError: () => true }
      if (name === 'antd') return { App: { useApp: () => ({ message: { error() {} } }) }, Alert: 'alert', Flex: 'flex', Image: 'image', Spin: 'spin' }
      if (name === '@tanstack/react-query') return {}
      if (name === '../hooks/useCultivation') return {}
      if (name === '../api/cultivation-tray.api') return { cultivationTrayApi: { getTrayQrImage(_id, signal) {
        options = { responseType: 'blob', signal }
        return status === 200 ? Promise.resolve({ type: 'image/png' }) : Promise.reject({ response: { status } })
      } } }
      if (name === '@ant-design/icons') return { DownloadOutlined: 'download' }
      if (name.endsWith('/theme/tokens')) return { tokens: { space: { '4': 16 }, color: { surface: '#fff', borderSoft: '#eee' } } }
      if (name === './TrayInfoCard') return { TrayInfoCard: 'card' }
      if (name.endsWith('/ui')) return { ActionButton: 'button' }
      if (name.endsWith('/client')) return { apiClient: { get(_url, config) {
        options = config
        return status === 200 ? Promise.resolve({ data: { type: 'image/png' } }) : Promise.reject({ response: { status } })
      } } }
      throw Error(name)
    } })
    exports.QrImage({ trayId: 7, trayCode: 'K7' })
    const cleanup = effect()
    await new Promise(resolve => setImmediate(resolve))
    assert.equal(options.responseType, 'blob')
    if (status === 200) { assert.equal(created, 1); assert.equal(values[0], 'blob:qr') }
    else assert.equal(values[0], status === 409 ? 'Khay chưa có mã QR. Hãy tạo lại mã QR.' : 'Không tìm thấy khay hoặc chức năng QR chưa khả dụng.')
    cleanup()
    assert.equal(options.signal.aborted, true)
    assert.equal(revoked, status === 200 ? 1 : 0)
  }
})

test('shared room survives StrictMode replay and overlapping consumers; reconnect joins once', async () => {
  const joins = [], leaves = []
  const rooms = new RoomRegistry(r => joins.push(r), r => leaves.push(r))
  const room = { type: 'consultation', id: 9 }
  const first = rooms.acquire(room)
  first()
  const replay = rooms.acquire(room)
  const second = rooms.acquire(room)
  replay()
  await new Promise(resolve => setTimeout(resolve, 10))
  assert.equal(leaves.length, 0)
  assert.equal(joins.length, 1)
  rooms.rejoin()
  assert.equal(joins.length, 2)
  second(); second()
  await new Promise(resolve => setTimeout(resolve, 10))
  assert.equal(leaves.length, 1)
  rooms.clear()
})

test('telemetry rejects retained, invalid and older arrivals independently per sensor', () => {
  const order = new TelemetryOrder()
  const event = { masterId: 'm', receivedAt: '2026-11-29T01:00:02Z', retained: false }
  assert.equal(order.accept('sensor1', event), true)
  assert.equal(order.accept('sensor1', { ...event, retained: true, receivedAt: '2026-11-29T02:00:00Z' }), false)
  assert.equal(order.accept('sensor1', { ...event, receivedAt: '2026-11-29T01:00:01Z' }), false)
  assert.equal(order.accept('sensor1', { ...event, receivedAt: 'invalid' }), false)
  assert.equal(order.accept('sensor2', event), true)
})

test('IoT packets update active environment cache directly without REST refetch; null samples stay safe', async () => {
  const client = new QueryClient()
  const now = Date.now()
  const seed = { masterId: 'm', nodeId: 1, avgHumidity: 80, avgTemperature: 20, thresholds: null,
    sensors: [1, 2, 3].map(sensorId => ({ sensorId, valid: true, ok: true, retained: false, humidity: 80, temperature: 20, ageMs: 1000, lastReceivedAt: new Date(now - 1000).toISOString() })) }
  const key = ['iot', 'floors', 3, 'environment']
  client.setQueryData(key, seed)
  client.setQueryData(['iot', 'masters'], [{ id: 1, masterId: 'm', reportedStatus: 'offline', lastSeenAt: null }])
  client.setQueryData(['iot', 'sensors', 'm'], { masterId: 'm', sensors: [] })
  client.setQueryData(['iot', 'floors', 4, 'environment'], { ...seed, nodeId: 2 })
  client.setQueryData(['dashboard', 'environment-history'], { historical: true })
  let requests = 0
  const observer = new QueryObserver(client, { queryKey: key, queryFn: async () => { requests++; return seed }, staleTime: Infinity })
  const stop = observer.subscribe(() => {})
  const bridge = createIotRealtime(client)
  const event = { masterId: 'm', nodeId: 1, sensorId: 1, ok: true, temperature: 30, humidity: 90, retained: false, receivedAt: new Date(now).toISOString() }
  bridge.sensor(event)
  await new Promise(resolve => setTimeout(resolve, 150))
  assert.equal(requests, 0)
  assert.equal(client.getQueryData(key).avgTemperature, 70 / 3)
  assert.equal(client.getQueryData(key).receivedAt, event.receivedAt)
  assert.equal(client.getQueryData(['iot', 'masters'])[0].reportedStatus, 'online')
  assert.equal(client.getQueryData(['iot', 'sensors', 'm']).sensors[0].lastReceivedAt, event.receivedAt)
  assert.equal(client.getQueryData(['iot', 'floors', 4, 'environment']).avgTemperature, 20)
  bridge.sensor({ ...event, retained: true, temperature: 50, receivedAt: new Date(now + 50).toISOString() })
  bridge.sensor({ ...event, temperature: 50, receivedAt: new Date(now - 50).toISOString() })
  bridge.sensor({ ...event, ok: false, temperature: null, humidity: null, receivedAt: new Date(now + 1).toISOString() })
  await new Promise(resolve => setTimeout(resolve, 150))
  assert.equal(client.getQueryData(key).avgTemperature, 20)
  assert.equal(client.getQueryData(key).sensors.find(s => s.sensorId === 1).humidity, null)
  assert.equal(client.getQueryState(key).isInvalidated, false)
  assert.equal(client.getQueryState(['dashboard', 'environment-history']).isInvalidated, false)
  assert.equal(requests, 0)
  stop(); bridge.dispose(); client.clear()
})

test('late REST snapshots cannot overwrite newer socket readings or seed partial environment data', async () => {
  const client = new QueryClient()
  const key = ['iot', 'floors', 3, 'environment']
  const bridge = createIotRealtime(client)
  const now = Date.now()
  const event = { masterId: 'm', nodeId: 1, sensorId: 1, ok: true, temperature: 29, humidity: 88, retained: false, receivedAt: new Date(now).toISOString() }
  bridge.sensor(event)
  await new Promise(resolve => setTimeout(resolve, 150))
  assert.equal(client.getQueryData(key), undefined)
  const seed = { masterId: 'm', nodeId: 1, thresholds: null, avgTemperature: 10, sensors: [{ sensorId: 1, temperature: 10, humidity: 80, valid: true, retained: false, lastReceivedAt: new Date(now - 1000).toISOString() }] }
  await client.fetchQuery({ queryKey: key, queryFn: async () => seed })
  assert.equal(client.getQueryData(key).avgTemperature, 29)
  assert.equal(client.getQueryData(key).receivedAt, event.receivedAt)
  await client.fetchQuery({ queryKey: key, queryFn: async () => ({ ...seed, sensors: [{ ...seed.sensors[0], temperature: 31, lastReceivedAt: new Date(now + 1000).toISOString() }], avgTemperature: 31 }), staleTime: 0 })
  assert.equal(client.getQueryData(key).avgTemperature, 31)
  bridge.dispose(); client.clear()
})

test('direct closure and Auto metadata survive parsing while legacy records stay optional', () => {
  const c = normalizeConsultation({ reported_by_name: 'Người hỏi', completion_review: { review_result: 'RESOLVED', reviewed_by_name: 'Chuyên gia', reviewed_at: '2026-11-29', review_comment: 'Đã kiểm tra' } })
  assert.equal(c.reported_by_name, 'Người hỏi')
  assert.equal(c.completion_review.reviewed_by_name, 'Chuyên gia')
  assert.equal(c.completion_review.review_comment, 'Đã kiểm tra')
  assert.equal(normalizeConsultation({}).completion_review, null)
  const auto = normalizeDailyInspection({ source: 'AUTO', capture_log_id: 8, captured_at: '2026-11-29' })
  assert.equal(auto.source, 'AUTO'); assert.equal(auto.captureLogId, 8)
  assert.equal(normalizeDailyInspection({}).source, null)
})

// Shape from autoMisting.service.env + autoMisting.algorithm.aggregate:
// DB row is spread into sensors; valid is automation eligibility, not whether a value exists.
function backendEnvironment(retained, now = Date.now()) {
  return { data: { masterId: 'master01', nodeId: 1,
    thresholds: { sensor_max_age_ms: 20000, required_valid_sensors: 3, max_sensor_spread_percent: 100 },
    sensors: [1, 2, 3].map(sensorId => ({ sensorId, master_id: 1, node_address: 1, sensor_address: sensorId,
      temperature: 24 + sensorId, humidity: 80 + sensorId, is_valid: true,
      ...(retained === undefined ? {} : { retained }), last_received_at: new Date(now - 60000).toISOString(),
      valid: false, ageMs: 60000 })),
    averageTemperature: null, averageHumidity: null, spread: null, temperatureSpread: null,
    healthy: false, spreadBlocked: false, reason: 'Dữ liệu cảm biến bị thiếu, không hợp lệ, là bản tin lưu giữ hoặc đã quá cũ',
  } }
}

for (const retained of [true, false, undefined]) test(`REST environment displays last known values with retained=${retained} despite null automation averages`, () => {
  const environment = normalizeFloorEnvironment(backendEnvironment(retained))
  assert.equal(environment.avgTemperature, 26)
  assert.equal(environment.avgHumidity, 82)
  assert.equal(environment.healthy, false)
  assert.equal(environment.sensors[0].valid, false)
  const point = { floorName: 'Tầng 1', ...displayEnvironment(environment), thresholds: null }
  assert.equal(summarizeFarmClimate([point], 'temperature').value, 26)
  assert.equal(summarizeFarmClimate([point], 'humidity').value, 82)
})

test('PostgreSQL numeric strings, missing flags, zero and explicit failed samples normalize safely', () => {
  const raw = backendEnvironment(undefined)
  raw.data.sensors[0].temperature = '0'
  raw.data.sensors[0].humidity = '0'
  raw.data.sensors[1].is_valid = false
  raw.data.sensors[2].temperature = '28.5'
  raw.data.sensors[2].humidity = '88.5'
  const environment = normalizeFloorEnvironment(raw)
  assert.equal(environment.avgTemperature, 14.25)
  assert.equal(environment.avgHumidity, 44.25)
  assert.equal(normalizeFloorEnvironment({ data: { sensors: [{ sensorId: 1, humidity: null, temperature: null, is_valid: false }] } }).avgHumidity, null)
})

test('real-shaped retained REST bootstrap survives socket patches without losing sibling values or refetching', async () => {
  const client = new QueryClient()
  const key = ['iot', 'floors', 1, 'environment']
  const now = Date.now()
  client.setQueryData(key, normalizeFloorEnvironment(backendEnvironment(true, now)))
  let requests = 0
  const observer = new QueryObserver(client, { queryKey: key, staleTime: Infinity, queryFn: async () => { requests++; return null } })
  const stop = observer.subscribe(() => {})
  const bridge = createIotRealtime(client)
  const event = { masterId: 'master01', nodeId: 1, sensorId: 1, ok: true, temperature: 30, humidity: 90, retained: false, receivedAt: new Date(now).toISOString() }
  bridge.sensor(event)
  await new Promise(resolve => setTimeout(resolve, 150))
  assert.equal(client.getQueryData(key).avgTemperature, (30 + 26 + 27) / 3)
  assert.equal(client.getQueryData(key).avgHumidity, (90 + 82 + 83) / 3)
  bridge.sensor({ ...event, retained: true, temperature: 50, receivedAt: new Date(now + 1000).toISOString() })
  bridge.sensor({ ...event, temperature: 10, receivedAt: new Date(now - 1).toISOString() })
  await new Promise(resolve => setTimeout(resolve, 150))
  assert.equal(client.getQueryData(key).sensors[0].temperature, 30)
  assert.equal(requests, 0)
  stop(); bridge.dispose(); client.clear()
})

test('retained socket sample can bootstrap an empty sensor, but never replaces live data', async () => {
  const client = new QueryClient(), key = ['iot', 'floors', 1, 'environment']
  client.setQueryData(key, normalizeFloorEnvironment({ masterId: 'master01', nodeId: 1, sensors: [] }))
  const bridge = createIotRealtime(client), now = Date.now()
  const event = { masterId: 'master01', nodeId: 1, sensorId: 1, ok: true, temperature: 27, humidity: 85, retained: true, receivedAt: new Date(now).toISOString() }
  bridge.sensor(event)
  await new Promise(resolve => setTimeout(resolve, 150))
  assert.equal(client.getQueryData(key).avgTemperature, 27)
  assert.equal(client.getQueryData(key).sensors[0].retained, true)
  assert.equal(client.getQueryData(key).healthy, false)
  bridge.sensor({ ...event, retained: false, temperature: 28, receivedAt: new Date(now + 1).toISOString() })
  await new Promise(resolve => setTimeout(resolve, 150))
  assert.equal(client.getQueryData(key).avgTemperature, 28)
  bridge.dispose(); client.clear()
})

test('Dashboard notification preview loads only page one even when the server has more pages', () => {
  const source = readFileSync(new URL('../src/features/dashboard/hooks/useDashboardAlerts.ts', import.meta.url), 'utf8')
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText
  const calls = [], exports = {}
  runInNewContext(code, { exports, require(name) {
    if (name === 'react') return { useMemo: fn => fn() }
    if (name.endsWith('/useNotifications')) return { useNotifications(query) {
      calls.push(query)
      return { data: { items: Array(20).fill({}), unreadCount: 31, pagination: { total: 206, totalPages: 11 } }, isLoading: false }
    } }
    if (name.endsWith('/useIoT')) return { useFloorList: () => ({ data: [] }) }
    if (name.endsWith('/alert.api')) return { buildOperationalAlerts: input => input }
    throw Error(name)
  } })
  const result = exports.useDashboardAlerts()
  assert.equal(result.pendingCount, 31)
  assert.equal(result.totalCount, 206)
  assert.equal(calls.length, 1)
  assert.equal(calls[0].page, 1)
  assert.equal(calls[0].pageSize, 20)
})

test('socket connect no longer aborts an in-flight history request restored from a cached snapshot', async () => {
  for (const fixed of [false, true]) {
    const client = new QueryClient()
    const key = ['dashboard', 'environment-history']
    client.setQueryData(key, { snapshot: true }, { updatedAt: 1 })
    let calls = 0, aborts = 0
    const resolvers = []
    const observer = new QueryObserver(client, { queryKey: key, staleTime: 0, retry: false, queryFn: ({ signal }) => {
      calls++
      return new Promise((resolve, reject) => {
        resolvers.push(resolve)
        signal.addEventListener('abort', () => { aborts++; reject(new Error('aborted')) }, { once: true })
      })
    } })
    const stop = observer.subscribe(() => {})
    await new Promise(resolve => setImmediate(resolve))
    assert.equal(calls, 1)
    const reconcile = fixed ? reconcileConnection(client) : client.invalidateQueries({ refetchType: 'active' })
    await new Promise(resolve => setImmediate(resolve))
    assert.equal(aborts, fixed ? 0 : 1)
    assert.equal(calls, fixed ? 1 : 2)
    for (const resolve of resolvers) resolve({ complete: true })
    await reconcile
    stop(); client.clear()
  }
})

test('reconnect preserves other in-flight REST requests too while marking their cache stale', async () => {
  const client = new QueryClient(), key = ['iot', 'floors', 1, 'environment']
  client.setQueryData(key, { snapshot: true }, { updatedAt: 1 })
  let calls = 0, aborts = 0, finish
  const observer = new QueryObserver(client, { queryKey: key, staleTime: 0, queryFn: ({ signal }) => {
    calls++; signal.addEventListener('abort', () => aborts++)
    return new Promise(resolve => { finish = resolve })
  } })
  const stop = observer.subscribe(() => {})
  const reconcile = reconcileConnection(client)
  assert.equal(calls, 1); assert.equal(aborts, 0)
  finish({ complete: true }); await reconcile
  stop(); client.clear()
})
