import { DataTable } from '../../../shared/ui/DataTable'
import {
  ISSUE_SEVERITY_DICTIONARY,
  ISSUE_STATUS_DICTIONARY,
} from '../../../shared/i18n/status/issue'
import { presentStatus, statusLabel } from '../../../shared/i18n/status/registry'
import { Suspense, useState } from 'react'
import { Alert, Button, Flex, Select } from 'antd'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { PageHeader, StatusBadge } from '../../../shared/ui'
import { QueryFeedback } from '../../../shared/ui/QueryFeedback'
import { auditDate } from '../../../shared/ui/audit-format'
import { ISSUE_STATUSES, type IssueQuery, type Issue } from '../api/issues.api'
import { loadIssueOverview, matchesConsultation, type ConsultationFilter, type IssueOverviewRow } from '../api/issue-overview'
import { IssueDetailDrawer } from '../../../app/router/lazy-modals'
import { IssueConsultationCell } from '../components/IssueConsultationCell'
import { issueTypeLabel } from '../components/issue-type-label'
import { timestamp } from '../api/issues.normalizers'
export function IssueManagementPage() {
  const [filters, setFilters] = useState<IssueQuery>({ page: 1, pageSize: 10 })
  const [selected, setSelected] = useState<number | null>(null)
  const [consultationFilter, setConsultationFilter] = useState<ConsultationFilter>('all')
  const { status, severity } = filters
  const query = useQuery({ queryKey: ['issues', 'overview-list', status, severity], queryFn: ({ signal }) => loadIssueOverview({ status, severity }, signal), placeholderData: keepPreviousData })
  const rows = query.data?.rows.filter(row => matchesConsultation(row, consultationFilter)) ?? []
  const pageRows = rows.slice((filters.page - 1) * filters.pageSize, filters.page * filters.pageSize)
  const hasReportDate = query.data?.rows.some(row => timestamp(row.reported_at) > 0 && new Date(row.reported_at!).getUTCFullYear() > 1970) ?? false
  return <div><PageHeader title="Sự cố & Bệnh hại" description="Giám sát sự cố, theo dõi tư vấn chuyên gia và lịch sử xử lý." actions={<Button onClick={() => void query.refetch()} loading={query.isFetching}>Tải lại</Button>} />
    <Flex gap={12} wrap style={{ marginBottom: 16 }}>
      <Select aria-label="Trạng thái ca bệnh" placeholder="Trạng thái" allowClear style={{ width: 200 }} options={ISSUE_STATUSES.map(value => ({ value, label: statusLabel(ISSUE_STATUS_DICTIONARY, value) }))} onChange={status => setFilters({ ...filters, status, page: 1 })} />
      <Select aria-label="Mức độ nghiêm trọng" placeholder="Mức độ nghiêm trọng" allowClear style={{ width: 200 }} options={['HIGH', 'MEDIUM', 'LOW'].map(value => ({ value, label: statusLabel(ISSUE_SEVERITY_DICTIONARY, value) }))} onChange={severity => setFilters({ ...filters, severity, page: 1 })} />
      <Select<ConsultationFilter> aria-label="Trạng thái tư vấn" placeholder="Trạng thái tư vấn" allowClear value={consultationFilter === 'all' ? undefined : consultationFilter} style={{ width: 200 }} options={[{ value: 'all', label: 'Tất cả' }, { value: 'none', label: 'Chưa có tư vấn' }, { value: 'active', label: 'Đang tư vấn' }, { value: 'completed', label: 'Đã hoàn tất' }]} onChange={value => { setConsultationFilter(value ?? 'all'); setFilters(f => ({ ...f, page: 1 })) }} />
    </Flex>
    <QueryFeedback query={query} />
    {query.data?.truncated && <Alert type="warning" showIcon title="Danh sách có thể chưa đầy đủ do giới hạn tải dữ liệu. Bộ lọc áp dụng trên các bản ghi đã tải; hãy thu hẹp bộ lọc sự cố." style={{ marginBottom: 12 }} />}
    {!query.isError && <DataTable<IssueOverviewRow> size="small" rowKey="issue_id" loading={query.isFetching} dataSource={pageRows} emptyTitle="Không có sự cố phù hợp bộ lọc" emptyDescription="Thử thay đổi bộ lọc để xem các sự cố khác." pagination={{ hideOnSinglePage: false, current: filters.page, pageSize: filters.pageSize, total: rows.length, showSizeChanger: false, onChange: page => setFilters({ ...filters, page, pageSize: 10 }) }} columns={[
      { title: 'Mã ca', dataIndex: 'issue_id', render: value => <code>{value}</code> },
      { title: 'Tên sự cố', dataIndex: 'title' },
      { title: 'Mức độ', dataIndex: 'severity', render: (value: Issue['severity']) => <StatusBadge {...presentStatus(ISSUE_SEVERITY_DICTIONARY, value)} /> },
      { title: 'Trạng thái', dataIndex: 'status', render: value => <StatusBadge {...presentStatus(ISSUE_STATUS_DICTIONARY, value)} /> },
      { title: 'Chuyên gia tư vấn', render: (_, issue) => <IssueConsultationCell issue={issue} /> },
      hasReportDate ? { title: 'Thời gian tạo', dataIndex: 'reported_at', render: auditDate } : { title: 'Loại sự cố', dataIndex: 'issue_type', render: issueTypeLabel },
      { title: 'Chi tiết', render: (_, issue) => <Button type="link" onClick={() => setSelected(issue.issue_id)}>Xem tổng quan</Button> },
    ]} />}
    {selected !== null && (
      <Suspense fallback={null}>
        <IssueDetailDrawer
          key={selected}
          id={selected}
          onClose={() => setSelected(null)}
        />
      </Suspense>
    )}
  </div>
}
