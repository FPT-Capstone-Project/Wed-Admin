import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { runInNewContext } from 'node:vm'
import { COMPLAINT_STATUSES, isFinalComplaint } from '../src/features/complaints/complaint-status.ts'
const require = createRequire(import.meta.url)
const ts = require('typescript')

function nodes(element) {
  if (!element || typeof element !== 'object') return []
  return [element, ...[element.props?.children].flat(Infinity).flatMap(nodes)]
}

test('decision form renders all statuses, closes RESOLVED and reopens without assignment', async () => {
  const source = readFileSync(new URL('../src/features/complaints/components/ComplaintDetailDrawer.tsx', import.meta.url), 'utf8') + '\nexport { AdminDecisionForm }'
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText
  const exports = {}
  const Form = Object.assign('Form', { useForm: () => [{}], Item: 'Form.Item' })
  runInNewContext(code, { exports, require: id => {
    if (id === 'react/jsx-runtime') return require(id)
    if (id === 'antd') return new Proxy({ Form }, { get: (target, name) => target[name] ?? name })
    if (id.endsWith('complaint-status')) return { COMPLAINT_STATUSES, isFinalComplaint }
    return {}
  } })
  for (const status of [...Object.keys(COMPLAINT_STATUSES), 'OPEN', 'NEW', 'WAITING_CUSTOMER', 'IN_PROGRESS']) {
    assert.doesNotThrow(() => exports.AdminDecisionForm({ complaint: { status, resolution: null }, pending: false, onSubmit: async () => {} }))
  }
  const calls = []
  const tree = exports.AdminDecisionForm({ complaint: { status: 'RESOLVED', resolution: 'Done', assigned_to: null }, pending: false, onSubmit: async payload => calls.push(payload) })
  const controls = nodes(tree)
  const select = controls.find(node => node.type === 'Select')
  assert.equal(select.props.options[0].value, 'CLOSED')
  const form = controls.find(node => node.type === Form)
  assert.equal(form.props.initialValues.resolution, 'Done')
  form.props.onFinish({ status: 'CLOSED', resolution: 'Done' })
  await controls.find(node => node.type === 'Popconfirm').props.onConfirm()
  assert.deepEqual(calls.map(call => call.status), ['CLOSED', 'UNDER_REVIEW'])
})
