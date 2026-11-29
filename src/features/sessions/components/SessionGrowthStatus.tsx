import { useQuery } from '@tanstack/react-query'
import { Card, Flex, Typography } from 'antd'
import { apiClient } from '../../../shared/api/client'
import { DataTable, StatusBadge } from '../../../shared/ui'
import { QueryFeedback } from '../../../shared/ui/QueryFeedback'
import { presentStatus, statusLabel } from '../../../shared/i18n/status/registry'
import { SESSION_GROWTH_STAGE_DICTIONARY } from '../../../shared/i18n/status/session'
import { CULTIVATION_TRAY_STATUS_DICTIONARY } from '../../../shared/i18n/status/room'
import { formatDate } from '../../../shared/utils/date'
import { useDocumentVisibility } from '../../../shared/hooks/use-document-visibility'
import { normalizeSessionGrowthStatus } from '../api/session-growth-normalizer'

export function SessionGrowthStatus({ sessionId }: { sessionId: number }) {
  const visible = useDocumentVisibility()
  const query = useQuery({
    queryKey: ['session-growth-status', sessionId],
    queryFn: async ({ signal }) => normalizeSessionGrowthStatus((await apiClient.get<unknown>(`/api/cultivation-sessions/admin/${sessionId}/growth-status`, { signal })).data),
    enabled: visible && sessionId > 0,
    refetchInterval: visible ? 30_000 : false,
  })
  const data = query.data, sync = data?.synchronization
  return <Card size="small" title="Đồng bộ sinh trưởng các khay">
    <QueryFeedback query={query} />
    {data && !query.isError && <Flex vertical gap={12}>
      <Typography.Text>Giai đoạn phiên: {statusLabel(SESSION_GROWTH_STAGE_DICTIONARY, data.sessionStage, 'Chưa ghi nhận')}</Typography.Text>
      <StatusBadge tone={sync?.isSynchronized ? 'ok' : 'muted'} label={sync?.isSynchronized === true ? 'Đã đồng bộ' : sync?.isSynchronized === false ? 'Chưa đồng bộ' : 'Chưa ghi nhận'} />
      <Typography.Text type="secondary">Đã cập nhật: {sync?.updatedTrays ?? '—'}/{sync?.totalTrays ?? '—'} khay · Nhóm cùng giai đoạn lớn nhất: {sync?.matchingTrays ?? '—'} khay</Typography.Text>
      <DataTable size="small" rowKey="trayId" dataSource={data.trays} pagination={{ pageSize: 10, hideOnSinglePage: true }} columns={[
        { title: 'Khay', dataIndex: 'trayCode', render: value => value ?? 'Chưa ghi nhận' },
        { title: 'Trạng thái khay', dataIndex: 'trayStatus', render: value => <StatusBadge {...presentStatus(CULTIVATION_TRAY_STATUS_DICTIONARY, value)} /> },
        { title: 'Sinh trưởng', dataIndex: 'growthStatus', render: value => statusLabel(SESSION_GROWTH_STAGE_DICTIONARY, value, 'Chưa ghi nhận') },
        { title: 'Cập nhật gần nhất', dataIndex: 'lastInspectionAt', render: value => formatDate(value) },
      ]} />
    </Flex>}
  </Card>
}
