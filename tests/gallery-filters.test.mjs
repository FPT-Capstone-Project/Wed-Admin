import test from 'node:test'
import assert from 'node:assert/strict'
import { buildGalleryFilters, galleryGroup } from '../src/shared/utils/gallery-filters.ts'

test('gallery groups missing trays as spawn and trims tray codes', () => {
  assert.equal(galleryGroup(null), 'spawn')
  assert.equal(galleryGroup('  '), 'spawn')
  assert.equal(galleryGroup(' ROOM1-F1-R2-C1 '), 'tray:ROOM1-F1-R2-C1')
})

test('gallery filters count each group and sort trays naturally without changing photo order', () => {
  const groups = ['tray:ROOM1-C10', 'spawn', 'tray:ROOM1-C2', 'tray:ROOM1-C2']
  const original = [...groups]
  assert.deepEqual(buildGalleryFilters(groups), [
    { value: 'all', label: 'Tất cả (4)' },
    { value: 'spawn', label: 'Kiểm tra phôi (1)' },
    { value: 'tray:ROOM1-C2', label: 'Khay ROOM1-C2 (2)' },
    { value: 'tray:ROOM1-C10', label: 'Khay ROOM1-C10 (1)' },
  ])
  assert.deepEqual(groups, original)
})

test('gallery omits absent spawn groups and supports empty sessions', () => {
  assert.deepEqual(buildGalleryFilters([]), [{ value: 'all', label: 'Tất cả (0)' }])
  assert.equal(buildGalleryFilters(['tray:A']).some(option => option.value === 'spawn'), false)
})
