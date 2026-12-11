import { DataTable } from '../../../shared/ui/DataTable'
import { HarvestImageGallery } from '../../harvest/components/HarvestImageGallery'
import { useResourceRooms } from '../../../shared/realtime/use-resource-room'
import { useDocumentVisibility } from '../../../shared/hooks/use-document-visibility'
import { useState, type ReactNode } from 'react'
import { useQueries, useQuery } from '@tanstack/react-query'
import { farmApi } from '../../farm/api/farm.api'
import { farmKeys } from '../../farm/hooks/useFarm'
import { Flex, Tabs } from 'antd'
import { orderAuditApi, type OrderHarvestEntry } from '../api/order-audit.api'
import { QueryFeedback } from '../../../shared/ui/QueryFeedback'
import { auditDate, auditWeight } from '../../../shared/ui/audit-format'
import { EmptyState, StatusBadge } from '../../../shared/ui'
import { HARVEST_STATUS_DICTIONARY } from '../../../shared/i18n/status/harvest'
import { presentStatus } from '../../../shared/i18n/status/registry'
import type { AdminCultivationSessionDto } from '../../sessions/types/admin-session.types'
import { OrderGrowth, OrderInspections, OrderMedia } from './OrderCultivationPanels'

function HarvestAudit({ id }: { id: number }) {
  const visible = useDocumentVisibility()
  const query = useQuery({ queryKey: ['orders', id, 'harvest-history'], queryFn: () => orderAuditApi.harvests(id), refetchInterval: visible ? 30_000 : false })
  useResourceRooms('session', (query.data?.harvests ?? []).map(s => s.session_id))
  return <><QueryFeedback query={query} />{!query.isError && <DataTable<OrderHarvestEntry> size="small" rowKey="session_id" loading={query.isLoading} dataSource={query.data?.harvests} pagination={false} scrollX={null} tableLayout="fixed" emptyTitle="Chưa có lịch sử thu hoạch" emptyDescription="Lịch sử sẽ hiển thị khi đơn hàng có đợt thu hoạch được ghi nhận." columns={[
    {
      title: 'Đợt / Trạng thái', width: '30%',
      render: (_, row) => row.harvest
        ? <Flex align="center" gap={6} wrap><code>#{row.harvest?.harvest_id}</code><StatusBadge {...presentStatus(HARVEST_STATUS_DICTIONARY, row.harvest?.status)} title="Trạng thái vụ thu hoạch" /></Flex>
        : 'Chưa thu hoạch',
    },
    { title: 'Ngày', width: '22%', render: (_, row) => auditDate(row.harvest?.harvest_date) },
    { title: 'Tổng (kg)', width: '16%', align: 'right', render: (_, row) => auditWeight(row.harvest?.total_weight_kg) },
    { title: 'Thương phẩm (kg)', width: '16%', align: 'right', render: (_, row) => auditWeight(row.harvest?.usable_weight_kg) },
    { title: 'Loại bỏ (kg)', width: '16%', align: 'right', render: (_, row) => auditWeight(row.harvest?.rejected_weight_kg) },
  ]} expandable={{
    rowExpandable: row => row.harvest != null,
    expandedRowRender: row => <div><p>Ảnh cân đo / thu hoạch</p><HarvestImageGallery images={row.harvest?.images} /></div>,
  }} />}</>
}
export function OrderAuditTabs({ orderId, orderStatus, sessions, children }: { orderId: number; orderStatus: string; sessions: AdminCultivationSessionDto[]; children: (details: { phone: string | null; spawnIssued: number | null }) => ReactNode }) {
  const [activeTab, setActiveTab] = useState('overview')
  const supplemental = useQueries({ queries: sessions.map(session => ({
    queryKey: farmKeys.session(session.session_id),
    queryFn: () => farmApi.getById(session.session_id),
    enabled: activeTab === 'overview' && session.session_id > 0,
    staleTime: 30_000,
  })) })
  const phone = supplemental.map(query => query.data?.customer_phone).find(Boolean) ?? null
  const spawnIssued = supplemental.length > 0 && supplemental.every(query => query.data?.spawn_issued != null)
    ? supplemental.reduce((sum, query) => sum + (query.data?.spawn_issued ?? 0), 0) : null
  useResourceRooms('session', sessions.map(item => item.session_id))
  const empty = <EmptyState title="Đơn hàng chưa bắt đầu canh tác" />
  const panel = (key: string, render: (session: AdminCultivationSessionDto) => ReactNode) => activeTab !== key ? null : sessions.length ? <Flex vertical gap={20}>{sessions.map(session => <div key={session.session_id}>{render(session)}</div>)}</Flex> : empty
  return <Tabs activeKey={activeTab} onChange={setActiveTab} destroyOnHidden items={[
    { key: 'overview', label: 'Tổng quan & Khay', children: activeTab === 'overview' ? <Flex vertical gap={12}>{supplemental.filter(query => query.isError).map((query, index) => <QueryFeedback key={index} query={query} />)}{children({ phone, spawnIssued })}</Flex> : null },
    { key: 'growth', label: 'Sinh trưởng', children: panel('growth', session => <OrderGrowth id={session.session_id} status={['COMPLETED', 'CANCELLED'].includes(orderStatus) ? orderStatus : session.status} />) },
    { key: 'inspections', label: 'Kiểm tra', children: panel('inspections', session => <OrderInspections id={session.session_id} />) },
    { key: 'harvest', label: 'Thu hoạch', children: activeTab === 'harvest' ? sessions.length ? <HarvestAudit id={orderId} /> : empty : null },
    { key: 'media', label: 'Ảnh & IoT', children: panel('media', session => <OrderMedia session={session} orderId={orderId} />) },
  ]} />
}
