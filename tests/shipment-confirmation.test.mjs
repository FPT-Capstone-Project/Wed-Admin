import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'
import { QueryClient } from '@tanstack/react-query'
import { adminConfirmationState, receiptConfirmation, deliveryResultLabel } from '../src/features/shipments/shipment-confirmation.ts'
import { shipmentStatusLabel } from '../src/features/shipments/shipment-status.ts'

const shipment = {
  shipment_id: 17, order_id: 3, status: 'IN_TRANSIT',
  ghn_order_code: 'GHN17', ghn_raw_status: 'delivered',
  ghn_delivery_reported_at: '2026-12-11T13:00:00Z',
  adminConfirmation: { eligible: true, reason: 'GHN_DELIVERED', ghnOrderCode: 'GHN17', ghnDeliveryReportedAt: '2026-12-11T13:00:00Z' },
}

test('server-eligible delivery permits Admin confirmation immediately, including PENDING shipments', () => {
  for (const status of ['PENDING', 'SHIPPED', 'IN_TRANSIT']) {
    assert.equal(adminConfirmationState({ ...shipment, status }).eligible, true)
  }
})

test('delivery without server eligibility, evidence or an open shipment stays locked', () => {
  for (const patch of [
    { adminConfirmation: undefined },
    { adminConfirmation: { ...shipment.adminConfirmation, eligible: false } },
    { ghn_raw_status: 'delivering' },
    { ghn_order_code: null, adminConfirmation: null },
    { ghn_delivery_reported_at: 'invalid' },
    { ghn_delivery_reported_at: '1970-01-01T00:00:00Z' },
    { status: 'CANCELLED' }, { status: 'RETURNED' },
    { confirmed_at: '2026-12-11T13:01:00Z' },
    { receiptConfirmation: { confirmed: true } },
  ]) assert.equal(adminConfirmationState({ ...shipment, ...patch }).eligible, false, JSON.stringify(patch))
})

test('nested delivery evidence supports the current GET payload', () => {
  assert.equal(adminConfirmationState({ ...shipment, ghn_order_code: undefined, ghn_delivery_reported_at: undefined }).eligible, true)
})

test('carrier delivery stays separate from confirmed receipt and successful delivery result', () => {
  assert.equal(deliveryResultLabel(shipment), null)
  const confirmed = { ...shipment, status: 'DELIVERED', receiptConfirmation: {
    confirmed: true, confirmedBy: 8, confirmedAt: '2026-12-11T13:01:00Z', confirmationSource: 'ADMIN_OVERRIDE',
  } }
  assert.deepEqual(receiptConfirmation(confirmed), {
    confirmed: true, confirmedBy: 8, confirmedAt: '2026-12-11T13:01:00Z', source: 'ADMIN_OVERRIDE',
  })
  assert.equal(deliveryResultLabel(confirmed), 'SUCCESSFUL')
  assert.equal(shipmentStatusLabel(deliveryResultLabel(confirmed)), 'Giao thành công')
  assert.equal(deliveryResultLabel({ ...confirmed, delivery_result: 'FAILED' }), 'FAILED')
})

function loadApi(client) {
  const source = readFileSync(new URL('../src/features/shipments/shipment.api.ts', import.meta.url), 'utf8')
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText
  const exports = {}
  runInNewContext(code, { exports, require(name) {
    if (name.endsWith('/client')) return { apiClient: client }
    if (name.endsWith('/response-normalizer')) return {}
    throw Error(name)
  } })
  return exports.shipmentApi
}

test('Admin confirmation sends shipment ID and trimmed verification note, retaining response audit fields', async () => {
  const calls = []
  const response = { ...shipment, status: 'DELIVERED', confirmed_at: '2026-12-11T13:01:00Z' }
  const api = loadApi({ patch: async (...args) => { calls.push(args); return { data: { data: response } } } })
  assert.equal(await api.confirmReceived(17, { verificationNote: '  Đã kiểm tra bằng chứng giao hàng GHN.  ' }), response)
  assert.equal(calls[0][0], '/api/shipments/17/confirm-received')
  assert.deepEqual(JSON.parse(JSON.stringify(calls[0][1])), { verificationNote: 'Đã kiểm tra bằng chứng giao hàng GHN.' })
  assert.equal(calls[0][2].skipGlobalErrorToast, true)
  for (const verificationNote of ['', 'short', '          ', 'a'.repeat(1001)]) {
    await assert.rejects(api.confirmReceived(17, { verificationNote }))
  }
  assert.equal(calls.length, 1)
})

test('successful confirmation updates list and drawer caches immediately and refreshes related queries', async () => {
  const client = new QueryClient()
  const keys = [['shipments', 'admin'], ['shipments', 'order', 3]]
  for (const key of keys) client.setQueryData(key, [shipment, { ...shipment, shipment_id: 18 }])
  for (const key of ['orders', 'admin-orders', 'customer-orders', 'harvest-requests', 'notifications']) client.setQueryData([key], {})
  const source = readFileSync(new URL('../src/features/shipments/useShipments.ts', import.meta.url), 'utf8')
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText
  const exports = {}
  runInNewContext(code, { exports, require(name) {
    if (name === '@tanstack/react-query') return { useQueryClient: () => client, useMutation: options => options }
    if (name.endsWith('/use-fallback-interval') || name.endsWith('/retry-policy')) return {}
    if (name === './shipment.api') return { shipmentApi: {} }
    throw Error(name)
  } })
  await exports.useShipmentActions(17).confirm.onSuccess({
    shipment_id: 17, order_id: 3, status: 'DELIVERED', delivery_result: 'SUCCESSFUL',
    confirmed_by: 8, confirmed_by_role_id: 1, confirmed_at: '2026-12-11T13:01:00Z',
  })
  for (const key of keys) {
    const [confirmed, untouched] = client.getQueryData(key)
    assert.equal(receiptConfirmation(confirmed).source, 'ADMIN_OVERRIDE')
    assert.equal(confirmed.adminConfirmation.eligible, false)
    assert.equal(confirmed.delivery_result, 'SUCCESSFUL')
    assert.equal(untouched.status, 'IN_TRANSIT')
    assert.equal(client.getQueryState(key).isInvalidated, true)
  }
  for (const key of ['orders', 'admin-orders', 'customer-orders', 'harvest-requests', 'notifications']) assert.equal(client.getQueryState([key]).isInvalidated, true)
  client.clear()
})
