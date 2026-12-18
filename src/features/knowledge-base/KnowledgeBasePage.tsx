import { useState } from 'react'
import { Alert, Button, Card, Flex, Form, Input, Popconfirm, Select, Space, Typography } from 'antd'
import { EditOutlined } from '@ant-design/icons'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { DataTable, PageHeader, StatusBadge } from '../../shared/ui'
import { QueryFeedback } from '../../shared/ui/QueryFeedback'
import { useAuthStore } from '../auth/store/auth.store'
import { resolveUserRole } from '../../routes/access-policy'
import { knowledgeApi, type Knowledge, type KnowledgeFilters, type MatchInput, type KnowledgeInput } from './knowledge.api'
import { KnowledgeForm } from './KnowledgeForm'
import { OverviewError } from '../disease-management/components/IssueDetailDrawer'
import { presentStatus } from '../../shared/i18n/status/registry'
import { ISSUE_SEVERITY_DICTIONARY } from '../../shared/i18n/status/issue'
import './knowledge-base.css'

const approvalLabels = { PENDING_REVIEW: 'Chờ duyệt', APPROVED: 'Đã duyệt', REJECTED: 'Từ chối' }
export function KnowledgeBasePage() {
  const [filters, setFilters] = useState<KnowledgeFilters>({ page: 1, pageSize: 20 })
  const [editing, setEditing] = useState<number | 'new' | null>(null)
  const [inlineEditing, setInlineEditing] = useState<number | null>(null)
  const [inlineSolution, setInlineSolution] = useState('')
  const user = useAuthStore(s => s.user)
  const admin = resolveUserRole(user) === 'ADMIN'
  const client = useQueryClient()
  const query = useQuery({ queryKey: ['knowledge', filters], queryFn: ({ signal }) => knowledgeApi.list(filters, signal), placeholderData: keepPreviousData })
  const action = useMutation({ mutationFn: ({ id, operation }: { id: number; operation: 'approve' | 'inactive' }) => knowledgeApi.action(id, operation), onSuccess: () => client.invalidateQueries({ queryKey: ['knowledge'] }) })
  const inlineSave = useMutation({
    mutationFn: ({ item, solution }: { item: Knowledge; solution: string }) => {
      const input: KnowledgeInput = { issueType: item.issue_type, problemTitle: item.problem_title, problemDescription: item.problem_description ?? undefined, keywords: item.keywords ?? [], diagnosis: item.diagnosis ?? undefined, solution: solution.trim(), severity: item.severity ?? undefined }
      return knowledgeApi.save(input, item.knowledge_id)
    },
    onSuccess: () => { setInlineEditing(null); void client.invalidateQueries({ queryKey: ['knowledge'] }) },
  })
  const match = useMutation({ mutationFn: (input: MatchInput) => knowledgeApi.match(input) })
  const filter = (patch: Partial<KnowledgeFilters>) => setFilters(f => ({ ...f, ...patch, page: 1 }))
  return <div><PageHeader title="Cẩm nang bệnh & xử lý" description="Quản lý cẩm nang bệnh và hướng dẫn xử lý từ chuyên gia." actions={<Button type="primary" onClick={() => setEditing('new')}>Thêm cẩm nang xử lý</Button>} />
    <Flex gap={12} wrap style={{ marginBottom: 16 }}>
      <Input.Search aria-label="Tìm kiếm cẩm nang" placeholder="Tìm kiếm cẩm nang" allowClear style={{ width: 240 }} onSearch={query => filter({ query: query.trim() || undefined })} />
      <Input.Search aria-label="Lọc loại vấn đề" placeholder="Loại vấn đề" allowClear style={{ width: 200 }} onSearch={issueType => filter({ issueType: issueType.trim() || undefined })} />
      <Select aria-label="Trạng thái duyệt" placeholder="Trạng thái duyệt" allowClear style={{ width: 180 }} onChange={approvalStatus => filter({ approvalStatus })} options={Object.entries(approvalLabels).map(([value, label]) => ({ value, label }))} />
      <Select aria-label="Trạng thái sử dụng" placeholder="Trạng thái sử dụng" allowClear style={{ width: 180 }} onChange={isActive => filter({ isActive })} options={[{ value: true, label: 'Đang sử dụng' }, { value: false, label: 'Ngừng sử dụng' }]} />
    </Flex>
    <QueryFeedback query={query} />
    {action.isError && <OverviewError error={action.error} retry={() => action.variables && action.mutate(action.variables)} />}
    <DataTable<Knowledge> className="knowledge-base-table" rowKey="knowledge_id" size="small" scrollX={null} tableLayout="fixed" loading={query.isFetching} dataSource={query.data?.data} pagination={{ current: filters.page, pageSize: filters.pageSize, total: query.data?.pagination.total, showSizeChanger: true, pageSizeOptions: [10, 20, 50, 100], onChange: (page, pageSize) => setFilters(f => ({ ...f, page, pageSize: Math.min(pageSize, 100) })) }} columns={[
      { title: 'Mã', dataIndex: 'knowledge_id', width: 48 }, { title: 'Loại vấn đề', dataIndex: 'issue_type', width: 105 }, { title: 'Tiêu đề', dataIndex: 'problem_title', width: 135 },
      { title: 'Giải pháp', dataIndex: 'solution', width: 250, render: (solution: string, item: Knowledge) => inlineEditing === item.knowledge_id ? <Space.Compact direction="vertical" style={{ width: '100%' }}><Input.TextArea autoFocus rows={3} value={inlineSolution} onChange={e => setInlineSolution(e.target.value)} /><Space><Button size="small" type="primary" loading={inlineSave.isPending} onClick={() => inlineSave.mutate({ item, solution: inlineSolution })}>Lưu</Button><Button size="small" onClick={() => setInlineEditing(null)}>Hủy</Button></Space></Space.Compact> : <Space align="start" size={4}><Typography.Paragraph ellipsis={{ rows: 3, tooltip: solution }} style={{ margin: 0, maxWidth: 220 }}>{solution}</Typography.Paragraph><Button type="text" size="small" icon={<EditOutlined />} aria-label="Sửa giải pháp" onClick={() => { setInlineEditing(item.knowledge_id); setInlineSolution(solution) }} /></Space> },
      { title: 'Mức độ', dataIndex: 'severity', width: 94, render: value => <StatusBadge {...presentStatus(ISSUE_SEVERITY_DICTIONARY, value)} style={{ fontSize: 12, padding: '2px 8px', whiteSpace: 'nowrap' }} /> },
      { title: 'Duyệt', dataIndex: 'approval_status', width: 88, render: (value: Knowledge['approval_status']) => <StatusBadge label={approvalLabels[value] ?? 'Chưa ghi nhận'} tone={value === 'APPROVED' ? 'success' : 'warning'} style={{ fontSize: 12, padding: '2px 8px', whiteSpace: 'nowrap' }} /> },
      { title: 'Sử dụng', dataIndex: 'is_active', width: 106, render: value => <StatusBadge label={value ? 'Đang sử dụng' : 'Ngừng sử dụng'} tone={value ? 'success' : 'neutral'} style={{ fontSize: 12, padding: '2px 8px', whiteSpace: 'nowrap' }} /> },
      { title: 'Hành động', width: 140, render: (_, item) => <Space size={0} wrap={false} style={{ whiteSpace: 'nowrap' }}><Button type="link" style={{ color: '#1677ff', paddingInline: 4, fontSize: 12.5 }} onClick={() => setEditing(item.knowledge_id)}>Sửa</Button>{admin && <>
        {item.approval_status !== 'APPROVED' && <Popconfirm title="Duyệt cẩm nang xử lý này?" okText="Duyệt" cancelText="Hủy" onConfirm={() => action.mutateAsync({ id: item.knowledge_id, operation: 'approve' })}><Button type="link" disabled={action.isPending}>Duyệt</Button></Popconfirm>}
        {item.is_active && <Popconfirm title="Ngừng sử dụng cẩm nang xử lý này?" okText="Xác nhận" cancelText="Hủy" onConfirm={() => action.mutateAsync({ id: item.knowledge_id, operation: 'inactive' })}><Button type="link" danger disabled={action.isPending}>Ngừng sử dụng</Button></Popconfirm>}
      </>}</Space> },
    ]} />
    <Card title="Kiểm tra khớp nhanh" style={{ marginTop: 16 }}>
      <Form<Pick<MatchInput, 'problemText'>> layout="vertical" onFinish={input => match.mutate({ problemText: input.problemText.trim() })}>
        <Form.Item name="problemText" label="Mô tả vấn đề" rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập mô tả vấn đề' }]}><Input.TextArea rows={2} placeholder="Nhập triệu chứng hoặc từ khóa (VD: mốc xanh, bề mặt phôi khô...)" /></Form.Item>
        <Button htmlType="submit" loading={match.isPending}>Kiểm tra khớp</Button>
      </Form>
      {match.isError && <OverviewError error={match.error} retry={() => match.variables && match.mutate(match.variables)} />}
      {match.isSuccess && !match.data.length && <Alert type="info" title="Không có cẩm nang xử lý phù hợp." />}
      {match.isSuccess && match.data.map((item, index) => <Card key={item.knowledge_id ?? index} size="small" style={{ marginTop: 12 }} title={`${item.problem_title ?? 'Cẩm nang xử lý phù hợp'}${item.knowledge_id == null ? '' : ` (#${item.knowledge_id})`}`} extra={`Điểm khớp: ${item.match_score == null ? 'Chưa ghi nhận' : item.match_score.toFixed(2)}`}><Typography.Paragraph style={{ whiteSpace: 'pre-wrap' }}>{item.solution ?? 'Chưa ghi nhận giải pháp'}</Typography.Paragraph></Card>)}
    </Card>
    {editing != null && <KnowledgeForm key={editing} id={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); void client.invalidateQueries({ queryKey: ['knowledge'] }); void client.invalidateQueries({ queryKey: ['knowledge-detail'] }) }} />}
  </div>
}
