import test from 'node:test'
import assert from 'node:assert/strict'
import { readOverviewEnvironmentCache, saveOverviewEnvironmentCache } from '../src/features/dashboard/utils/overview-environment-cache.ts'

test('overview cache restores summaries and charts, rejects expired/corrupt storage, tolerates blocked storage', () => {
  let stored = null
  globalThis.localStorage = { getItem: () => stored, setItem: (_, value) => { stored = value } }
  const now = Date.now()
  const cache = { cachedAt: now, lastUpdated: now, avgTemp: 25, avgHumidity: 85, tempRange: '20-30', humidityRange: '80-90', history: { from: now - 86400000, to: now, bucketMs: 900000, refreshAfterMs: 300000, floors: [] } }
  saveOverviewEnvironmentCache(cache)
  assert.deepEqual(readOverviewEnvironmentCache(now), cache)
  assert.equal(readOverviewEnvironmentCache(now + 86400000), undefined)
  stored = '{broken'
  assert.equal(readOverviewEnvironmentCache(now), undefined)
  stored = JSON.stringify({ ...cache, history: { ...cache.history, floors: [null] } })
  assert.equal(readOverviewEnvironmentCache(now), undefined)
  globalThis.localStorage = { getItem: () => { throw Error('blocked') }, setItem: () => { throw Error('quota') } }
  assert.equal(readOverviewEnvironmentCache(now), undefined)
  assert.doesNotThrow(() => saveOverviewEnvironmentCache(cache))
})
