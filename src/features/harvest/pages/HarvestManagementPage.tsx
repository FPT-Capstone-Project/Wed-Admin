import { DataTable } from '../../../shared/ui/DataTable'
import { formatDecimal } from '../../../shared/utils/number-format'
import { AuditOutlined } from '@ant-design/icons'
import {
  HARVEST_METHOD_DICTIONARY,
  HARVEST_REQUEST_STATUS_DICTIONARY,
  HARVEST_STATUS_DICTIONARY,
} from '../../../shared/i18n/status/harvest'
import {
  SESSION_HARVEST_STATUS_DICTIONARY,
  resolveSessionHarvestStatus,
  SESSION_STATUS_DICTIONARY,
} from '../../../shared/i18n/status/session'
import { presentStatus, selectOptions } from '../../../shared/i18n/status/registry'
import { calculateHarvestMetrics } from '../api/harvest-metrics'
import { Suspense, useMemo, useState } from 'react'
import { Descriptions, DatePicker, Flex, Input, Select, Tooltip, Typography } from 'antd'
import { PageHeader, StatCard, StatGrid, StatusBadge, ActionButton } from '../../../shared/ui'
import { QueryFeedback } from '../../../shared/ui/QueryFeedback'
import { auditDate, auditWeight } from '../../../shared/ui/audit-format'
import { useMushroomTypes } from '../../packages/hooks/useMushroomTypes'
import { useHarvests } from '../api/harvest.queries'
import type { Harvest, HarvestQuery } from '../api/harvest.api'
import { HarvestDetailDrawer } from '../../../app/router/lazy-modals'
import {
  resolveStaffName,
  useHarvestStaffNames,
} from '../hooks/useHarvestStaffNames'

/**
 * ⚠ Thứ tự bộ lọc phải khớp với vòng đời vụ thu hoạch
 *   (`PLANNED` → `IN_PROGRESS` → `COMPLETED`).
 */
const HARVEST_STATUS_FILTER_VALUES = ['PLANNED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'] as const

export function HarvestManagementPage() {
  const [filters, setFilters] = useState<HarvestQuery>({})
  const [orderCode, setOrderCode] = useState('')
  const [selected, setSelected] = useState<number | null>(null)
  const query = useHarvests(filters)
  const mushrooms = useMushroomTypes()
  const rows = query.data?.data
  const metrics = rows ? calculateHarvestMetrics(rows) : null

  /**
   * ⚠ BE chỉ trả ID cho `confirmed_by` / `harvested_by` ⇒ tra cứu tên
   *   nhân viên qua `GET /api/users` (chỉ Admin mới gọi được).
   */
  const staffIds = useMemo(
    () =>
      (rows ?? []).flatMap((h) => [h.confirmed_by, h.harvested_by]),
    [rows],
  )
  const staffNames = useHarvestStaffNames(staffIds)
  const staffName = (id: number | null | undefined, inlineName?: string | null) =>
    inlineName?.trim() || resolveStaffName(staffNames, id)
  const applyOrderFilter = (value: string) => {
    const normalized = value.trim().toUpperCase().replace(/^ORD[-\s]*/, '')
    const orderId = normalized && /^\d+$/.test(normalized) ? Number(normalized) : undefined
    setFilters({ ...filters, orderId })
  }

  return <div style={{ fontVariantNumeric: 'tabular-nums' }}><PageHeader title="Quản lý Thu hoạch" description="Đối soát sản lượng và bàn giao. Tỷ lệ thương phẩm tính từ khối lượng thương phẩm trên tổng khối lượng thu hoạch theo bộ lọc." />
    <Flex gap={12} wrap style={{ marginBottom: 16 }}>
      <Select aria-label="Trạng thái thu hoạch" allowClear placeholder="Trạng thái" style={{ width: 180 }} options={selectOptions(HARVEST_STATUS_DICTIONARY, HARVEST_STATUS_FILTER_VALUES)} onChange={status => setFilters({ ...filters, status })} />
      <Select aria-label="Loại nấm" allowClear placeholder="Loại nấm" style={{ width: 190 }} loading={mushrooms.isLoading} options={mushrooms.data?.map(m => ({ value: m.mushroom_type_id, label: m.name }))} onChange={mushroomTypeId => setFilters({ ...filters, mushroomTypeId })} />
      <Input aria-label="Mã đơn hàng" allowClear value={orderCode} placeholder="Mã đơn (ORD-55)" style={{ minWidth: 150, width: 170 }} onChange={e => setOrderCode(e.target.value)} onPressEnter={() => applyOrderFilter(orderCode)} onBlur={() => applyOrderFilter(orderCode)} />
      <DatePicker.RangePicker aria-label="Khoảng ngày thu hoạch" onChange={dates => setFilters({ ...filters, fromDate: dates?.[0]?.format('YYYY-MM-DD'), toDate: dates?.[1]?.format('YYYY-MM-DD') })} />
    </Flex>
    {mushrooms.isError && <QueryFeedback query={mushrooms} />}
    <QueryFeedback query={query} />
    {!query.isError && <><StatGrid columns={3} style={{ marginBottom: 16 }}>
      <StatCard loading={query.isLoading} title="Tổng sản lượng thu hoạch" suffix="kg" description="Sản lượng theo bộ lọc đang chọn" value={formatDecimal(metrics?.totalWeightKg, 2)} />
      <StatCard loading={query.isLoading} title="Tỷ lệ thương phẩm" suffix="%" description="Tỷ lệ chất lượng theo bộ lọc đang chọn" value={formatDecimal(metrics?.marketablePercent, 2)} />
      <StatCard loading={query.isLoading} title="Đợt thu hoạch đang chờ giao" suffix="đợt" description="Chờ bàn giao sau thu hoạch" value={metrics?.pendingHandover ?? '—'} />
    </StatGrid>
    <DataTable<Harvest> size="small" rowKey="harvest_id" dataSource={rows} loading={query.isLoading} isFetching={query.isFetching} scrollX={1000} tableLayout="fixed" pagination={{ hideOnSinglePage: false, pageSize: 10, showSizeChanger: false }} emptyTitle="Chưa có đợt thu hoạch phù hợp" emptyDescription="Thử thay đổi bộ lọc để xem các đợt thu hoạch khác." expandable={{ expandedRowRender: h => <Descriptions size="small" column={{ xs: 1, md: 2 }} items={[
        { key: 'session', label: 'Trạng thái đơn canh tác', children: <StatusBadge {...presentStatus(SESSION_STATUS_DICTIONARY, h.cultivation_status)} title="Trạng thái đơn canh tác" /> },
        { key: 'readiness', label: 'Độ sẵn sàng thu hoạch', children: <StatusBadge {...(resolveSessionHarvestStatus(h.cultivation_status, h.harvest_status) ?? presentStatus(SESSION_HARVEST_STATUS_DICTIONARY, h.harvest_status))} title="Trạng thái sẵn sàng thu hoạch của đơn canh tác" /> },
        { key: 'method', label: 'Hình thức nhận', children: <><StatusBadge {...presentStatus(HARVEST_METHOD_DICTIONARY, h.harvest_method, 'Chưa chọn')} /><Typography.Paragraph>{h.harvest_method === 'PICKUP' ? auditDate(h.scheduled_at) : h.customer_note ?? '—'}</Typography.Paragraph></> },
        ...(h.harvest_method === 'DELIVERY' && h.status === 'COMPLETED' && ['PENDING', 'SCHEDULED', 'CONFIRMED'].includes(h.harvest_request_status ?? '') ? [{ key: 'delivery-pending', label: 'Bàn giao', children: 'Đã thu hoạch, chờ khách xác nhận nhận hàng' }] : []),
        { key: 'rejected', label: 'Loại bỏ (kg)', children: auditWeight(h.rejected_weight_kg) },
        { key: 'confirmed', label: 'Người xác nhận', children: h.confirmed_by == null && !h.confirmed_by_name ? '—' : staffName(h.confirmed_by, h.confirmed_by_name) },
        { key: 'harvested', label: 'Người thu hoạch', children: h.harvested_by == null && !h.harvested_by_name ? '—' : staffName(h.harvested_by, h.harvested_by_name) },
        { key: 'completed', label: 'Hoàn tất bàn giao', children: auditDate(h.completed_at) },
      ]} /> }} columns={[
      { title: 'Đợt / Đơn canh tác', width: 200, ellipsis: true, render: (_, h) => <Tooltip title={`Đợt thu hoạch #${h.harvest_id} thuộc Đơn canh tác`}><Typography.Text code tabIndex={0} ellipsis={{ tooltip: `Đợt #${h.harvest_id} · Đơn canh tác` }}>{`Đợt #${h.harvest_id} · Đơn canh tác`}</Typography.Text></Tooltip> },
      { title: 'Khách hàng / Đơn', width: 190, render: (_, h) => <Flex vertical style={{ width: '100%', maxWidth: '100%', minWidth: 0 }}><Typography.Text ellipsis={{ tooltip: true }} style={{ width: '100%' }}>{h.customer_name ?? '—'}</Typography.Text><code>{h.order_code}</code></Flex> },
      { title: 'Loại nấm', dataIndex: 'mushroom_type', width: 130, ellipsis: true },
      { title: 'Tổng (kg)', dataIndex: 'total_weight_kg', width: 100, align: 'right', render: auditWeight },
      { title: 'Thương phẩm (kg)', dataIndex: 'usable_weight_kg', width: 120, align: 'right', render: auditWeight },
      {
        title: 'Thu hoạch / Bàn giao',
        width: 205,
        render: (_, h) => (
          <Flex vertical gap={4} align="start" style={{ minWidth: 0, overflow: 'visible' }}>
            <StatusBadge
              {...presentStatus(HARVEST_STATUS_DICTIONARY, h.status)}
              title="Trạng thái vụ thu hoạch"
              style={{ whiteSpace: 'nowrap', height: 'auto', maxHeight: 'none', lineHeight: 1.45, padding: '3px 10px', overflow: 'visible' }}
            />
            <StatusBadge
              {...presentStatus(HARVEST_REQUEST_STATUS_DICTIONARY, h.harvest_request_status, 'Chưa có yêu cầu')}
              title="Trạng thái bàn giao (yêu cầu thu hoạch)"
              style={{ whiteSpace: 'nowrap', height: 'auto', maxHeight: 'none', lineHeight: 1.45, padding: '3px 10px', overflow: 'visible' }}
            />
          </Flex>
        ),
      },
      { title: 'Thao tác', key: 'actions', fixed: 'right', width: 90, align: 'center', render: (_, h) => <ActionButton icon={<AuditOutlined />} label={`Đối soát đợt #${h.harvest_id}`} description="Mở bảng đối soát sản lượng & bàn giao" variant="text" hideLabel onClick={() => setSelected(h.harvest_id)} /> },
    ]} /></>}
    {selected !== null && (
      <Suspense fallback={null}>
        <HarvestDetailDrawer
          key={selected}
          id={selected}
          onClose={() => setSelected(null)}
        />
      </Suspense>
    )}
  </div>
}
