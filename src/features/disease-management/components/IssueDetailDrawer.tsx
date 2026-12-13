import { Alert, Button, Card, Col, Descriptions, Drawer, Row, Skeleton, Tag, Typography } from 'antd'
import { useQuery } from '@tanstack/react-query'
import { isAxiosError } from 'axios'
import { issuesApi } from '../api/issues.api'
import { EvidenceGallery } from './IssueShared'
import { dateText } from './issue-display'
import { StatusBadge } from '../../../shared/ui'
import { ISSUE_STATUS_DICTIONARY, ISSUE_SEVERITY_DICTIONARY, CONSULTATION_STATUS_DICTIONARY } from '../../../shared/i18n/status/issue'
import { presentStatus } from '../../../shared/i18n/status/registry'

export function OverviewError({ error, retry, consultation = false }: { error: unknown; retry: () => unknown; consultation?: boolean }) {
  const status = isAxiosError(error) ? error.response?.status : undefined
  const title = status === 401 ? 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.' : status === 403 ? 'Bạn không có quyền truy cập.' : status === 404 ? consultation ? 'Không tìm thấy tư vấn liên quan.' : 'Không tìm thấy vấn đề hoặc vấn đề đã bị xóa.' : 'Không tải được dữ liệu. Vui lòng thử lại.'
  return <Alert type="error" showIcon title={title} action={<Button onClick={() => void retry()}>Thử lại</Button>} />
}

export function IssueDetailDrawer({ id, consultationId, onClose }: { id: number; consultationId?: number; onClose: () => void }) {
  const query = useQuery({ queryKey: ['issues', 'overview', id], queryFn: ({ signal }) => issuesApi.detail(id, signal), retry: false })
  const issue = query.data
  const linkedId = issue?.latest_consultation_id != null ? consultationId ?? issue.latest_consultation_id : undefined
  const result = useQuery({ queryKey: ['issues', 'overview-consultation', linkedId], queryFn: ({ signal }) => issuesApi.consultation(linkedId!, signal), enabled: query.isSuccess && linkedId != null, retry: false })
  const c = result.data
  const rows = issue ? [
    ['Mã vấn đề', issue.issue_id], ['Loại vấn đề', issue.issue_type], ['Tiêu đề', issue.title], ['Mô tả', issue.description],
    ['Mức độ', <StatusBadge {...presentStatus(ISSUE_SEVERITY_DICTIONARY, issue.severity)} />], ['Trạng thái', <StatusBadge {...presentStatus(ISSUE_STATUS_DICTIONARY, issue.status)} />],
    ['Ngày báo cáo', dateText(issue.reported_at)], ['Người báo cáo', issue.reported_by_name], ['Phiên trồng', issue.session_id], ['Khay phiên', issue.session_tray_id], ['Mã khay', issue.tray_code], ['Tầng', issue.floor_id], ['Loại nấm', issue.mushroom_name],
  ] as const : []
  const final = c && ['CLOSED', 'ANSWERED'].includes(c.status) && c.diagnosis != null && c.solution != null
  const more = c && (c.status === 'NEED_MORE_INFO' || c.status === 'IN_PROGRESS' && c.solution == null && c.diagnosis != null)
  return <Drawer open onClose={onClose} size={1180} title="Tổng quan tư vấn" styles={{ body: { overflowWrap: 'anywhere' } }}>
    {query.isPending && <Skeleton active />}
    {query.isError && <OverviewError error={query.error} retry={query.refetch} />}
    {issue && <><Typography.Title level={4}>{issue.title}</Typography.Title><Typography.Paragraph>{issue.issue_type ?? 'Chưa ghi nhận'}</Typography.Paragraph>
      <StatusBadge {...presentStatus(ISSUE_SEVERITY_DICTIONARY, issue.severity)} /> <StatusBadge {...presentStatus(ISSUE_STATUS_DICTIONARY, issue.status)} />
      <Row gutter={[16, 16]} style={{ marginTop: 16 }}><Col xs={24} lg={12}><Card title="Vấn đề ban đầu">
        <Descriptions column={1} size="small" items={rows.map(([label, value]) => ({ key: label, label, children: <span style={{ whiteSpace: 'pre-wrap' }}>{value ?? 'Chưa ghi nhận'}</span> }))} />
        <Typography.Title level={5}>Môi trường lúc báo cáo</Typography.Title>
        {issue.environment_snapshot ? <Descriptions column={1} size="small" items={Object.entries(issue.environment_snapshot).map(([key, value]) => ({ key, label: ({ temperature: 'Nhiệt độ (°C)', humidity: 'Độ ẩm (%)', co2: 'CO₂ (ppm)', light: 'Ánh sáng', recorded_at: 'Thời điểm ghi nhận' } as Record<string, string>)[key] ?? key, children: typeof value === 'object' ? JSON.stringify(value) : String(value ?? 'Chưa ghi nhận') }))} /> : 'Chưa ghi nhận'}
        <Typography.Title level={5}>Ảnh và video bằng chứng</Typography.Title><EvidenceGallery media={issue.media} />
      </Card></Col><Col xs={24} lg={12}><Card title="Kết quả tư vấn">
        {linkedId == null ? <Alert type="info" title="Vấn đề này chưa có tư vấn chuyên gia." /> : result.isPending ? <Skeleton active /> : result.isError ? <OverviewError consultation error={result.error} retry={result.refetch} /> : c && <>
          <Descriptions column={1} size="small" items={[
            { key: 'id', label: 'Mã tư vấn', children: c.consultation_id }, { key: 'question', label: 'Câu hỏi', children: c.question }, { key: 'expert', label: 'Chuyên gia', children: c.expert_name ?? 'Chưa ghi nhận' },
            { key: 'status', label: 'Trạng thái', children: <StatusBadge {...presentStatus(CONSULTATION_STATUS_DICTIONARY, c.status)} /> },
            ...([['Ngày tạo', c.created_at], ['Ngày phản hồi', c.responded_at], ['Ngày hoàn tất', c.closed_at]] as const).map(([label, value]) => ({ key: label, label, children: dateText(value) })),
          ]} />
          {final ? <><Typography.Title level={5}>Chẩn đoán</Typography.Title><Typography.Paragraph style={{ whiteSpace: 'pre-wrap' }}>{c.diagnosis}</Typography.Paragraph><Typography.Title level={5}>Giải pháp</Typography.Title><Tag>{c.knowledge_id != null ? 'Knowledge Base' : 'Chuyên gia nhập thủ công'}</Tag><Typography.Paragraph style={{ whiteSpace: 'pre-wrap' }}>{c.solution}</Typography.Paragraph></> : more ? <><Alert type="info" title="Đang chờ thêm thông tin" /><Typography.Paragraph style={{ whiteSpace: 'pre-wrap' }}>{c.diagnosis}</Typography.Paragraph></> : <Alert type="info" title={['PENDING', 'IN_PROGRESS'].includes(c.status) && c.diagnosis == null && c.solution == null ? 'Chưa có phản hồi từ chuyên gia' : 'Chưa có kết quả tư vấn hoàn chỉnh'} />}
        </>}
      </Card></Col></Row></>}
  </Drawer>
}
