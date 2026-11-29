import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'

test('global errors use the mounted context instance, honor retry cancellation and clean up safely', () => {
  const code = ts.transpileModule(readFileSync(new URL('../src/shared/api/error-toast.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText
  const exports = {}, timers = new Map(), shown = []
  let id = 0
  runInNewContext(code, { exports, setTimeout: fn => { timers.set(++id, fn); return id }, clearTimeout: id => timers.delete(id), require: name => {
    assert.equal(name, './error-mapper') // No static Ant Design import.
    return { resolveApiErrorMessage: () => 'Không tải được dữ liệu.' }
  } })
  const error = { response: { status: 500 }, config: { method: 'get', url: '/api/example' } }
  const flush = () => { const pending = [...timers.values()]; timers.clear(); pending.forEach(fn => fn()) }
  const toast = exports.installErrorToast()
  toast(error); flush() // Before React mounts: safe and silent.
  const unregister = exports.registerErrorToastHandler(text => shown.push(text))
  toast(error)
  exports.cancelPendingErrorToast(error.config)
  flush()
  assert.equal(shown.length, 0)
  toast(error); flush()
  assert.deepEqual(shown, ['Không tải được dữ liệu.'])
  exports.resetErrorToastCache(); unregister()
  toast(error); flush()
  assert.equal(shown.length, 1)
})
