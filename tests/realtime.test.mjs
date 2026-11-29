import test from 'node:test'
import assert from 'node:assert/strict'
import { QueryClient } from '@tanstack/react-query'
import { RoomRegistry } from '../src/shared/realtime/room-registry.ts'
import { TelemetryOrder, createIotRealtime } from '../src/shared/realtime/iot-realtime.ts'
import { normalizeConsultation } from '../src/features/disease-management/api/issues.normalizers.ts'
import { normalizeDailyInspection } from '../src/features/sessions/api/session-inspection-normalizer.ts'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'

test('provider rotates auth, reconciles reconnect, preserves scoped subscriptions and disposes listeners', () => {
  const client = new QueryClient()
  let state = { isAuthenticated: true, accessToken: 'first' }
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
    throw Error(name)
  } })
  const rendered = exports.RealtimeProvider({ children: null })
  const release = rendered.value.acquire({ type: 'consultation', id: 9 })
  cleanup = effect()
  assert.equal(socket.auth.token, 'first')
  socket.connected = true; handlers.get('connect')()
  assert.equal(emitted.length, 1)
  client.setQueryData(['issues', 'consultation', 9], { issue_id: 2 })
  client.setQueryData(['issues', 'detail', 2], {})
  client.setQueryData(['issues', 'detail', 3], {})
  handlers.get('consultation:updated')({ consultationId: 9, changeType: 'CLOSED' })
  assert.equal(client.getQueryState(['issues', 'detail', 2]).isInvalidated, true)
  assert.equal(client.getQueryState(['issues', 'detail', 3]).isInvalidated, false)
  state = { isAuthenticated: true, accessToken: 'rotated' }; notify()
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

test('IoT burst refreshes only latest scoped queries, never history; failed samples stay safe', async () => {
  const client = new QueryClient()
  client.setQueryData(['iot', 'masters'], [{ id: 1, masterId: 'm', cultivationRoomId: 4 }])
  client.setQueryData(['iot', 'floors'], [{ floor_id: 3, master_id: 1, room_id: 4 }])
  const keys = [ ['iot', 'sensors', 'm'], ['iot', 'sensors', 'other'], ['iot', 'floors', 3, 'environment'], ['iot', 'floors', 5, 'environment'], ['iot', 'history', 'm'], ['iot', 'auto-control-logs', 3], ['dashboard', 'environment-history'] ]
  keys.forEach(key => client.setQueryData(key, {}))
  const bridge = createIotRealtime(client)
  const event = { masterId: 'm', nodeId: 1, sensorId: 1, ok: false, temperature: null, humidity: null, retained: false, receivedAt: '2026-11-29T01:00:00Z' }
  bridge.sensor(event)
  bridge.sensor({ ...event, sensorId: 2 })
  await new Promise(resolve => setTimeout(resolve, 1100))
  assert.equal(client.getQueryState(keys[0]).isInvalidated, true)
  assert.equal(client.getQueryState(keys[2]).isInvalidated, true)
  for (const key of [keys[1], ...keys.slice(3)]) assert.equal(client.getQueryState(key).isInvalidated, false)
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
