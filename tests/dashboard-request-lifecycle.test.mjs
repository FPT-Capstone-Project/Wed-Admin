import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'
import axios from 'axios'
import { isRequestCanceled } from '../src/shared/api/request-cancellation.ts'
import * as normalizers from '../src/shared/api/response-normalizer.ts'

test('Axios response cancellation exits before refresh, normalization and global toast', async () => {
  const source = readFileSync(new URL('../src/shared/api/client.ts', import.meta.url), 'utf8').replaceAll('import.meta.env', '{}')
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText
  const exports = {}
  let refreshes = 0, toasts = 0, normalized = 0, cleared = 0
  runInNewContext(code, { exports, require(name) {
    if (name === 'axios') return { __esModule: true, default: axios }
    if (name === './axios-augment') return {}
    if (name === './token-storage') return { tokenStorage: { getAccessToken: () => null } }
    if (name === './request-cancellation') return { isRequestCanceled }
    if (name === './error') return { extractApiError: () => ({ message: 'error' }) }
    if (name === './error-mapper') return { resolveApiErrorMessage: () => { normalized++; return 'error' } }
    if (name === './error-toast') return { installErrorToast: () => () => { toasts++ }, cancelPendingErrorToast: () => { cleared++ } }
    if (name === './response-adapter') return { normalizeResponse: response => response }
    if (name === './api-config') return { resolveApiConfig: () => ({ baseUrl: '', isValid: true }) }
    if (name === './refresh-interceptor') return { attemptRefreshAndRetry: () => { refreshes++; return { kind: 'skipped' } } }
    throw Error(name)
  } })
  const handler = exports.apiClient.interceptors.response.handlers[0].rejected
  for (const error of [new axios.CanceledError(), { code: 'ERR_CANCELED' }, { name: 'AbortError' }, { name: 'CanceledError' }]) {
    await assert.rejects(handler(error), actual => actual === error)
  }
  assert.equal(refreshes, 0); assert.equal(toasts, 0); assert.equal(normalized, 0); assert.equal(cleared, 4)
})

test('history REST preserves AbortSignal and 15-minute buckets with a dedicated cold-start timeout', async () => {
  const source = readFileSync(new URL('../src/features/dashboard/api/environment-history.api.ts', import.meta.url), 'utf8')
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText
  const exports = {}, controller = new AbortController()
  let options
  runInNewContext(code, { exports, require(name) {
    if (name.endsWith('/client')) return { apiClient: { get: async (_url, config) => { options = config; return { data: { data: { floors: [] } } } } } }
    if (name.endsWith('/response-normalizer')) return normalizers
    if (name.endsWith('/environment-history.utils')) return { normalizeEnvironmentHistory: value => value }
    if (name.endsWith('/environment-history-snapshot')) return { isEnvironmentHistory: () => true }
    throw Error(name)
  } })
  await exports.fetchEnvironmentHistory({}, controller.signal)
  assert.equal(options.signal, controller.signal)
  assert.equal(options.params.bucketMinutes, 15)
  assert.equal(options.timeout, 90_000)
})
