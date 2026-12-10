import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { runInNewContext } from 'node:vm'
import { COMPLAINT_STATUSES, complaintDate, complaintTypeLabel, isFinalComplaint } from '../src/features/complaints/complaint-status.ts'
import { complaintReplyImages } from '../src/features/complaints/complaint-reply-images.ts'
const require = createRequire(import.meta.url)
const ts = require('typescript')

test('complaint types hide raw enums and keep Vietnamese descriptions', () => {
  assert.equal(complaintTypeLabel('DAMAGED'), 'Sản phẩm hư hỏng')
  assert.equal(complaintTypeLabel('UNKNOWN_CODE'), 'Khiếu nại đơn hàng')
  assert.equal(complaintTypeLabel('Nấm bị hỏng'), 'Nấm bị hỏng')
})

test('every terminal decision requires a nonblank resolution before sending', async () => {
  let sent = false
  const { complaintApi } = api({ patch: async () => { sent = true } })
  for (const status of ['RESOLVED', 'REJECTED', 'CLOSED']) {
    await assert.rejects(complaintApi.status(7, { status, resolution: '  ' }))
  }
  assert.equal(sent, false)
})

test('reply attachments support API variants and ignore invalid or duplicate items', () => {
  assert.deepEqual(complaintReplyImages({
    image_urls: ['https://example.test/a.jpg'],
    imageUrls: ['https://example.test/a.jpg', ' https://example.test/b.jpg '],
    images: [null, { url: 'https://example.test/c.jpg' }, { image_url: 'https://example.test/d.jpg' }],
    attachments: [{ secure_url: 'https://example.test/e.jpg' }, {}, 42],
    media_url: 'https://example.test/f.jpg',
  }), ['a', 'b', 'c', 'd', 'e', 'f'].map(name => `https://example.test/${name}.jpg`))
  assert.deepEqual(complaintReplyImages({ images: null, attachments: undefined }), [])
})

function api(client) {
  const source = readFileSync(new URL('../src/features/complaints/complaint.api.ts', import.meta.url), 'utf8')
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
  const exports = {}
  runInNewContext(code, { exports, FormData, require: id => {
    if (id.endsWith('/client')) return { apiClient: client }
    if (id.endsWith('/response-normalizer')) return { ensureObject: body => body?.data ?? body }
    if (id === './complaint-status') return { STATUS_OPTIONS: Object.keys(COMPLAINT_STATUSES).map(value => ({ value })) }
    throw new Error(`Unexpected dependency: ${id}`)
  } })
  return exports
}

test('complaints expose seven schema states in Vietnamese and Vietnam timestamps', () => {
  assert.equal(Object.keys(COMPLAINT_STATUSES).length, 7)
  assert.equal(COMPLAINT_STATUSES.NEED_MORE_INFO.label, 'Chờ khách hàng bổ sung thông tin')
  assert.equal(isFinalComplaint('RESOLVED'), true)
  assert.equal(isFinalComplaint('CLOSED'), true)
  assert.equal(isFinalComplaint('NEED_MORE_INFO'), false)
  assert.equal(complaintDate(null), '—')
  assert.equal(complaintDate('1970-01-01T00:00:00Z'), '—')
  assert.ok(complaintDate('2026-11-02T18:00:00Z').includes('03/11/2026'))
})

test('list keeps the verified flat pagination wrapper; detail unwraps data', async () => {
  const calls = []
  const list = { data: [], page: 2, pageSize: 20, total: 41 }
  const detail = { complaint_id: 7, replies: [] }
  const { complaintApi } = api({ get: async (url, config) => { calls.push([url, config]); return { data: url.endsWith('/7') ? { data: detail } : list } } })
  assert.equal(await complaintApi.list({ page: 2, pageSize: 20, status: 'PENDING' }), list)
  assert.equal((await complaintApi.detail(7)).complaint_id, detail.complaint_id)
  assert.equal(calls[0][0], '/api/complaints')
  assert.equal(calls[0][1].params.page, 2)
  assert.equal(calls[1][0], '/api/complaints/7')
})

test('KPI totals come from server counts, not the visible page', async () => {
  const values = { PENDING: 11, UNDER_REVIEW: 3, NEED_MORE_INFO: 3, RESOLVING: 2, RESOLVED: 5, REJECTED: 2, CLOSED: 3 }
  const { fetchComplaintSummary } = api({ get: async (_url, { params }) => ({ data: { data: [], total: values[params.status], page: 1, pageSize: 1 } }) })
  const result = await fetchComplaintSummary()
  assert.equal(result.total, 29)
  assert.equal(result.open, 11)
  assert.equal(result.processing, 8)
  assert.equal(result.closed, 10)
})

test('search pagination has a hard cap and reports incomplete results', async () => {
  const calls = []
  const { fetchComplaintSearch } = api({ get: async (_url, { params }) => { calls.push(params.page); return { data: { data: Array(100).fill({ complaint_id: params.page }), total: 2500, page: params.page, pageSize: 100 } } } })
  const result = await fetchComplaintSearch(undefined)
  assert.equal(calls.length, 20)
  assert.equal(result.data.length, 2000)
  assert.equal(result.incomplete, true)
})

test('HTTP 409 is preserved for admin status decisions', async () => {
  const conflict = Object.assign(new Error('Complaint changed'), { response: { status: 409 } })
  const { complaintApi } = api({ patch: async () => { throw conflict } })
  await assert.rejects(complaintApi.status(7, { status: 'CLOSED', resolution: 'done' }), error => error === conflict)
})


for (const initialStatus of ['PENDING', 'OPEN', 'NEW', 'UNDER_REVIEW']) {
  test(`reply leaves status orchestration to backend from ${initialStatus}`, async () => {
    const calls = []
    const { complaintApi } = api({
      post: async (url, body) => { calls.push(url); assert.deepEqual(Object.keys(body), ['message']); assert.equal(body.message, 'Hello') },
      patch: async (url, body) => { calls.push(url); assert.equal(body.status, 'UNDER_REVIEW'); throw new Error('Rejected transition') },
    })
    await complaintApi.reply(7, { message: ' Hello ', initialStatus })
    assert.deepEqual(calls, ['/api/complaints/7/replies'])
  })
}

test('reply failure prevents a status update', async () => {
  let patched = false
  const { complaintApi } = api({ post: async () => { throw new Error('Send failed') }, patch: async () => { patched = true } })
  await assert.rejects(complaintApi.reply(7, { message: 'Hello', initialStatus: 'PENDING' }))
  assert.equal(patched, false)
})

test('missing replies and images are normalized into empty arrays', async () => {
  const { complaintApi } = api({ get: async () => ({ data: { complaint_id: 7, replies: null, image_urls: null } }) })
  const detail = await complaintApi.detail(7)
  assert.equal(detail.replies.length, 0)
  assert.equal(detail.image_urls.length, 0)
})
