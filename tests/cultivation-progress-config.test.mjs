import test from 'node:test'
import assert from 'node:assert/strict'
import { createProgressDrafts, getProgressChanges, progressStageOrder } from '../src/features/settings/types/cultivation-progress-config.types.ts'

const record = {
  id: '9007199254740993', mushroom_type_id: 1, mushroom_name: 'Nấm sò',
  stage_code: 'PINNING', progress_percent: 50, is_active: true, updated_at: null,
}

test('all 14 stages follow backend lifecycle order', () => {
  assert.deepEqual(progressStageOrder, [
    'PENDING', 'SPAWN_PENDING', 'SPAWN_RESTING', 'MYCELIAL_DEVELOPMENT',
    'THERMAL_SHOCK', 'READY_FOR_CULTIVATION', 'CULTIVATING', 'FRUITING_INITIATION',
    'PINNING', 'YOUNG_FRUITING', 'MATURATION', 'HARVEST_READY', 'HARVESTING', 'COMPLETED',
  ])
})

test('opening a partially configured mushroom creates no writes', () => {
  const drafts = createProgressDrafts([record])
  assert.equal(Object.keys(drafts).length, 14)
  assert.equal(drafts.PENDING.progressPercent, null)
  assert.deepEqual(getProgressChanges(1, [record], drafts), [])
})

test('only changed stages are sent and BIGINT ids stay intact', () => {
  const drafts = createProgressDrafts([record])
  drafts.PINNING.isActive = false
  drafts.PENDING = { progressPercent: 0, isActive: true }
  const changes = getProgressChanges(1, [record], drafts)
  assert.equal(changes.length, 2)
  assert.equal(changes[0].id, undefined)
  assert.equal(changes[0].payload.progressPercent, 0)
  assert.equal(changes[1].id, record.id)
  assert.equal(changes[1].payload.isActive, false)
})

test('partial save retry excludes successfully created stages', () => {
  const drafts = createProgressDrafts([record])
  drafts.PENDING = { progressPercent: 0, isActive: true }
  drafts.PINNING.progressPercent = 55
  const saved = { ...record, id: '9007199254740994', stage_code: 'PENDING', progress_percent: 0 }
  const retry = getProgressChanges(1, [record, saved], drafts)
  assert.equal(retry.length, 1)
  assert.equal(retry[0].payload.stageCode, 'PINNING')
})
