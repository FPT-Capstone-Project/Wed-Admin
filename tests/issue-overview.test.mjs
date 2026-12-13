import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'

function overview(api = {}) {
  const source = readFileSync(new URL('../src/features/disease-management/api/issue-overview.ts', import.meta.url), 'utf8')
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2023 } }).outputText
  const exports = {}
  runInNewContext(code, { exports, require: () => ({ issuesApi: api }) })
  return exports
}

test('overview joins explicit links first and selects newest consultation per issue otherwise', () => {
  const { mergeIssueConsultations, matchesConsultation } = overview()
  const rows = mergeIssueConsultations([
    { issue_id: 1, latest_consultation_id: 10 }, { issue_id: 2, latest_consultation_id: null },
    { issue_id: 3, latest_consultation_id: null }, { issue_id: 4, latest_consultation_id: 99 },
  ], [
    { issue_id: 1, consultation_id: 10, status: 'CLOSED' }, { issue_id: 1, consultation_id: 11, status: 'PENDING' },
    { issue_id: 2, consultation_id: 20, status: 'CLOSED' }, { issue_id: 2, consultation_id: 21, status: 'ANSWERED' },
  ], true)
  assert.equal(rows[0].latestConsultation.consultation_id, 10)
  assert.equal(rows[1].latestConsultation.consultation_id, 21)
  assert.equal(matchesConsultation(rows[0], 'completed'), true)
  assert.equal(matchesConsultation(rows[1], 'active'), false)
  assert.equal(matchesConsultation(rows[1], 'completed'), true)
  assert.equal(matchesConsultation(rows[2], 'none'), true)
  assert.equal(matchesConsultation(rows[3], 'none'), false)
  assert.equal(mergeIssueConsultations([{ issue_id: 3 }], [], false)[0].consultationKnown, false)
})

test('overview collects pages before filtering and stops at the hard cap', async () => {
  let calls = 0
  const { loadIssueOverview } = overview({
    list: async () => ({ data: [{ issue_id: 1 }], pagination: { totalPages: 1 } }),
    listConsultations: async ({ page }) => {
      calls++
      return { data: Array.from({ length: 20 }, (_, i) => ({ consultation_id: page * 20 + i, issue_id: i + 2 })), pagination: { totalPages: 100 } }
    },
  })
  const result = await loadIssueOverview({}, new AbortController().signal)
  assert.equal(calls, 20)
  assert.equal(result.truncated, true)
  assert.equal(result.rows[0].consultationKnown, false)
})
