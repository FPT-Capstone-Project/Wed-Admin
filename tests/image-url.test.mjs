import test from 'node:test'
import assert from 'node:assert/strict'
import { browserImageUrl } from '../src/shared/utils/image-url.ts'

test('Cloudinary HEIC and HEIF delivery requests JPEG while preserving the source and query', () => {
  for (const extension of ['heic', 'HEIC', 'heif']) {
    const src = `https://res.cloudinary.com/demo/image/upload/v123/inspections/photo.${extension}?foo=bar`
    assert.equal(browserImageUrl(src), src.replace('/upload/', '/upload/f_jpg/'))
  }
})

test('ordinary images, other hosts, raw assets and signed URLs remain unchanged', () => {
  for (const src of [
    '', '/photo.heic', 'invalid',
    'https://res.cloudinary.com/demo/image/upload/v123/photo.jpg',
    'https://example.com/image/upload/photo.heic',
    'https://res.cloudinary.com/demo/raw/upload/photo.heic',
    'https://res.cloudinary.com/demo/image/upload/s--signature--/photo.heic',
    'https://res.cloudinary.com/demo/image/upload/f_jpg,q_auto/v123/photo.heic',
  ]) assert.equal(browserImageUrl(src), src)
})
