import test from 'node:test'
import assert from 'node:assert/strict'
import { estimatedShippingFee } from '../src/features/shipments/shipment-fee.ts'

test('uses estimated fee and supports the existing approved estimate SQL alias', () => {
  assert.equal(estimatedShippingFee({ estimated_shipping_fee: '20900.00', approved_estimated_fee: '15000' }), 20900)
  assert.equal(estimatedShippingFee({ approved_estimated_fee: '20900.00' }), 20900)
  assert.equal(estimatedShippingFee({ estimated_shipping_fee: 0, approved_estimated_fee: 20900 }), 0)
})

test('missing or invalid estimates remain unavailable rather than becoming free shipping', () => {
  for (const value of [null, undefined, '', ' ', 'invalid', Infinity, -1]) {
    assert.equal(estimatedShippingFee({ estimated_shipping_fee: value }), null)
  }
  assert.equal(estimatedShippingFee({ shipping_fee: 0 }), null)
})
