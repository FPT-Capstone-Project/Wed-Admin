import { Flex, Typography } from 'antd'
import type { IssueOverviewRow } from '../api/issue-overview'

const pendingLabels: Record<string, string> = {
  PENDING: 'Chờ phản hồi',
  IN_PROGRESS: 'Đang tư vấn',
  NEED_MORE_INFO: 'Cần thêm thông tin',
}

export function IssueConsultationCell({ issue }: { issue: IssueOverviewRow }) {
  if (issue.latest_consultation_id == null) return <Typography.Text type="secondary">Chưa có tư vấn</Typography.Text>
  const consultation = issue.latestConsultation
  if (!consultation) return <Typography.Text type="secondary">Chưa tải được thông tin tư vấn</Typography.Text>
  const complete = consultation.status === 'CLOSED' || consultation.status === 'ANSWERED'
  const name = consultation.expert_name?.trim()
  if (complete) return <span>{name || 'Đã tư vấn'}</span>
  return <Flex vertical gap={2}>
    <span>{name || 'Chưa phân công chuyên gia'}</span>
    {pendingLabels[consultation.status] && <Typography.Text type="secondary" style={{ fontSize: 12 }}>{pendingLabels[consultation.status]}</Typography.Text>}
  </Flex>
}
