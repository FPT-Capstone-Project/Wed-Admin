import { useState } from 'react'
import { Alert, Input, Space, Typography } from 'antd'
import { EyeOutlined } from '@ant-design/icons'
import { ActionButton, StatusBadge } from '../../../shared/ui'
import { DataTable } from '../../../shared/ui/DataTable'
import { LoadErrorAlert } from '../../../shared/ui/LoadErrorAlert'
import { formatVietnamDateTime } from '../../harvest-requests/utils/harvest-request-format.utils'
import { useShipments } from '../useShipments'
import { needsReconciliation, shipmentStatusLabel } from '../shipment-status'
import type { Shipment } from '../shipment.types'
import { ShipmentDetailDrawer } from './ShipmentDetailDrawer'
import { ShipmentConfirmationAction } from './ShipmentConfirmationAction'

export function ShipmentManagement() {
  const query = useShipments(true)
  const [selected, setSelected] = useState<Shipment>()
  const [search, setSearch] = useState('')
  const rows = query.data ?? []
  const pending = rows.filter(needsReconciliation).length
  return <Space orientation="vertical" size={16} style={{ width: '100%' }}>
    {pending > 0 && <Alert type="warning" showIcon title={`${pending} vận đơn GHN đã giao thành công, đang chờ xác nhận hoàn tất.`} />}
    <Input.Search allowClear aria-label="Tìm vận đơn" placeholder="Tìm mã đơn hàng, mã vận đơn, người nhận..." value={search} onChange={event => setSearch(event.target.value)} style={{ maxWidth: 360 }} />
    {query.isError ? <LoadErrorAlert error={query.error} resource="danh sách vận đơn" onRetry={query.refetch} /> : <DataTable<Shipment>
      rowKey="shipment_id" size="small" loading={query.isLoading} isFetching={query.isFetching} tableLayout="fixed"
      dataSource={rows.filter(row => [row.order_code, `Đơn #${row.order_id}`, row.tracking_code, row.ghn_order_code, row.recipient_name].some(value => value?.toLowerCase().includes(search.trim().toLowerCase())))}
      emptyTitle="Chưa có vận đơn" emptyDescription="Vận đơn sẽ xuất hiện khi yêu cầu giao hàng được xử lý."
      pagination={{ pageSize: 10, showSizeChanger: false, showTotal: total => `Tổng ${total} vận đơn` }}
      columns={[
        { title: 'Đơn hàng / Mã vận đơn', key: 'code', render: (_, row) => <><Typography.Text strong>{row.order_code || `Đơn #${row.order_id}`}</Typography.Text><div style={{ overflowWrap: 'anywhere' }}>{row.ghn_order_code || row.tracking_code || 'Chưa có mã vận đơn'}</div></> },
        { title: 'Đơn vị vận chuyển', dataIndex: 'carrier', render: value => value || 'Chưa cập nhật' },
        { title: 'Trạng thái nội bộ', key: 'status', render: (_, row) => <StatusBadge tone={needsReconciliation(row) ? 'warning' : 'neutral'} label={shipmentStatusLabel(row.status)} /> },
        { title: 'Thực tế từ GHN', key: 'ghn', render: (_, row) => <>{shipmentStatusLabel(row.ghn_raw_status)}{needsReconciliation(row) && <div><Typography.Text type="warning">Cần chốt giao nhận</Typography.Text></div>}</> },
        { title: 'Thời gian cập nhật', key: 'updated', render: (_, row) => formatVietnamDateTime(row.updated_at || row.ghn_status_at || row.confirmed_at || row.receiptConfirmation?.confirmedAt || row.ghn_delivery_reported_at || row.adminConfirmation?.ghnDeliveryReportedAt || row.delivered_at || row.shipped_at) },
        { title: 'Thao tác', key: 'actions', width: 230, render: (_, row) => <Space orientation="vertical" size={8}>
          <ActionButton icon={<EyeOutlined />} label="Chi tiết" onClick={() => setSelected(row)} />
          <ShipmentConfirmationAction shipment={row} />
        </Space> },
      ]}
    />}
    {selected && <ShipmentDetailDrawer shipment={rows.find(row => row.shipment_id === selected.shipment_id) ?? selected} onClose={() => setSelected(undefined)} />}
  </Space>
}
