import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'
import { QueryClient, QueryObserver } from '@tanstack/react-query'
import { floorMasterState, floorOperationStatus } from '../src/pages/devices/utils/floor-operation-status.ts'
import { createIotRealtime } from '../src/shared/realtime/iot-realtime.ts'

test('floor activity requires an active floor, the same online master state and RUNNING AUTO', () => {
  for (const floorStatus of ['ACTIVE', 'INACTIVE', undefined]) {
    for (const masterStatus of ['online', 'offline', null, undefined]) {
      for (const autoStatus of ['RUNNING', 'STOPPED', 'PAUSED', 'FAULT', null, undefined]) {
        const connection = floorMasterState(masterStatus === undefined ? undefined : { reportedStatus: masterStatus })
        const badge = floorOperationStatus(floorStatus, connection.isOnline, autoStatus)
        assert.equal(badge.tone === 'ok', floorStatus === 'ACTIVE' && masterStatus === 'online' && autoStatus === 'RUNNING')
        if (floorStatus !== 'ACTIVE') assert.deepEqual(badge, { tone: 'muted', label: 'Ngừng hoạt động' })
        else if (!connection.isOnline) assert.deepEqual(badge, { tone: 'danger', label: 'Mất kết nối' })
        else if (autoStatus !== 'RUNNING') assert.deepEqual(badge, { tone: 'muted', label: 'Đang tắt' })
      }
    }
  }
})

function statusListHook({ results = [], connected = false, visible = true } = {}) {
  let options
  const source = readFileSync(new URL('../src/features/devices/hooks/useIoT.ts', import.meta.url), 'utf8')
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText
  const exports = {}
  const dependencies = {
    react: { useMemo: fn => fn() },
    '@tanstack/react-query': { useQueries: input => { options = input; return results } },
    '../../../shared/realtime/realtime-state': { useRealtimeState: selector => selector({ connected }) },
    '../../../shared/hooks/use-document-visibility': { useDocumentVisibility: () => visible },
    '../api/iot.api': { autoMistingApi: { getAutoControlStatus: async id => ({ mode: 'AUTO', autoStatus: 'RUNNING', floorId: id }) } },
    '../../../shared/api/retry-policy': { retryApiErrors: () => false },
    '../utils/iot-node-scope': {},
  }
  runInNewContext(code, { exports, require: id => {
    if (!(id in dependencies)) throw Error(id)
    return dependencies[id]
  } })
  const result = exports.useAutoControlStatusList([7, 9, 7, -1, NaN])
  return { result, options, iotKeys: exports.iotKeys }
}

test('runtime list shares the modal cache, fetches each requested floor once and hides failed stale snapshots', async () => {
  const { result, options, iotKeys } = statusListHook({ results: [
    { data: { autoStatus: 'RUNNING' }, isError: true },
    { data: { autoStatus: 'STOPPED' }, isError: false },
  ] })
  assert.equal(options.queries.length, 2)
  assert.equal(JSON.stringify(options.queries[0].queryKey), JSON.stringify(iotKeys.autoControlStatus(7)))
  assert.equal(JSON.stringify(options.queries[1].queryKey), JSON.stringify(iotKeys.autoControlStatus(9)))
  assert.equal((await options.queries[1].queryFn()).floorId, 9)
  assert.equal(result.statusByFloorId.has(7), false)
  assert.equal(result.statusByFloorId.get(9).autoStatus, 'STOPPED')
  assert.equal(options.queries[0].refetchInterval, 15000)
  assert.equal(statusListHook({ connected: true }).options.queries[0].refetchInterval, 30000)
  assert.equal(statusListHook({ visible: false }).options.queries[0].refetchInterval, false)
})

test('master disconnection refreshes only its floors and AUTO changes update the shared runtime cache', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const key = ['iot', 'auto-control-status', 7]
  client.setQueryData(['iot', 'masters'], [{ id: 1, masterId: 'master01', reportedStatus: 'online', lastSeenAt: null, statusReceivedAt: null }])
  client.setQueryData(['iot', 'floors'], [{ floor_id: 7, master_id: 1 }, { floor_id: 9, master_id: 2 }])
  client.setQueryData(key, { mode: 'AUTO', autoStatus: 'RUNNING' })
  client.setQueryData(['iot', 'auto-control-status', 9], { mode: 'AUTO', autoStatus: 'RUNNING' })
  let requests = 0
  let current = { mode: 'AUTO', autoStatus: 'PAUSED' }
  const observer = new QueryObserver(client, { queryKey: key, staleTime: Infinity, queryFn: async () => { requests++; return current } })
  const stop = observer.subscribe(() => {})
  const bridge = createIotRealtime(client)
  try {
    bridge.status({ masterId: 'master01', status: 'offline', retained: false, receivedAt: new Date().toISOString() })
    await new Promise(resolve => setTimeout(resolve, 150))
    assert.equal(requests, 1)
    const connection = floorMasterState(client.getQueryData(['iot', 'masters'])[0])
    assert.equal(connection.isOnline, false)
    assert.equal(floorOperationStatus('ACTIVE', connection.isOnline, 'RUNNING').label, 'Mất kết nối')
    assert.equal(client.getQueryData(key).autoStatus, 'PAUSED')
    assert.equal(client.getQueryState(['iot', 'auto-control-status', 9]).isInvalidated, false)
    current = { mode: 'MANUAL', autoStatus: 'STOPPED' }
    bridge.auto({ floorId: 7, runId: 1, status: 'STOPPED' })
    await new Promise(resolve => setTimeout(resolve, 0))
    assert.equal(requests, 2)
    assert.equal(client.getQueryData(key).autoStatus, 'STOPPED')
  } finally {
    stop(); bridge.dispose(); client.clear()
  }
})
