import { issuesApi, type Consultation, type Issue, type IssueQuery, type PageResponse } from './issues.api'

export type ConsultationFilter = 'all' | 'none' | 'active' | 'completed'
export interface IssueOverviewRow extends Issue {
  latestConsultation?: Consultation
  consultationKnown: boolean
}

export function mergeIssueConsultations(issues: Issue[], consultations: Consultation[], complete: boolean): IssueOverviewRow[] {
  const byId = new Map(consultations.map(c => [c.consultation_id, c]))
  const byIssue = new Map<number, Consultation>()
  for (const c of consultations) {
    const previous = byIssue.get(c.issue_id)
    if (!previous || c.consultation_id > previous.consultation_id) byIssue.set(c.issue_id, c)
  }
  return issues.map(issue => {
    // An explicit link takes priority over older consultations of the same issue.
    const candidate = issue.latest_consultation_id != null ? byId.get(issue.latest_consultation_id) : byIssue.get(issue.issue_id)
    const latestConsultation = candidate?.issue_id === issue.issue_id ? candidate : undefined
    return { ...issue, latestConsultation, consultationKnown: !!latestConsultation || complete && issue.latest_consultation_id == null }
  })
}

export function matchesConsultation(row: IssueOverviewRow, filter: ConsultationFilter): boolean {
  if (filter === 'all') return true
  if (!row.consultationKnown) return false
  if (filter === 'none') return !row.latestConsultation
  if (!row.latestConsultation) return false
  return filter === 'completed' ? ['CLOSED', 'ANSWERED'].includes(row.latestConsultation.status) : ['PENDING', 'IN_PROGRESS', 'NEED_MORE_INFO'].includes(row.latestConsultation.status)
}

async function collectPages<T>(fetchPage: (page: number) => Promise<PageResponse<T>>, signal: AbortSignal) {
  const items: T[] = []
  // Both APIs lack a join/filter endpoint. Bound each collection to 20 pages.
  for (let page = 1; page <= 20; page++) {
    signal.throwIfAborted()
    const result = await fetchPage(page)
    items.push(...result.data)
    if (page >= result.pagination.totalPages || result.data.length < 20) return { items, complete: true }
  }
  return { items, complete: false }
}

export async function loadIssueOverview(filters: Pick<IssueQuery, 'status' | 'severity'>, signal: AbortSignal) {
  const [issues, consultations] = await Promise.all([
    collectPages(page => issuesApi.list({ ...filters, page, pageSize: 20 }, signal), signal),
    collectPages(page => issuesApi.listConsultations({ page, pageSize: 20 }, signal), signal),
  ])
  return { rows: mergeIssueConsultations(issues.items, consultations.items, consultations.complete), truncated: !issues.complete || !consultations.complete }
}
