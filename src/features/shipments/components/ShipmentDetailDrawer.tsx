import { Alert, App, Button, Descriptions, Drawer, Form, Input, InputNumber, Space, Spin, Timeline, Typography } from 'antd'
import { extractApiError } from '../../../shared/api/error'
import { LoadErrorAlert } from '../../../shared/ui/LoadErrorAlert'
import { resolveStaffName, useStaffNames } from '../../users/hooks/useStaffNames'
import { formatVietnamDateTime as date } from '../../harvest-requests/utils/harvest-request-format.utils'
import { useOrderShipments, useShipmentActions } from '../useShipments'
import { isExternalShipment, needsReconciliation, shipmentStatusLabel as label } from '../shipment-status'
import type { Shipment, ShipmentDetails } from '../shipment.types'

export function ShipmentDetailDrawer({ shipment, onClose }: { shipment: Shipment; onClose: () => void }) {
  const query = useOrderShipments(shipment.order_id)
  const detail = query.data?.find(row => row.shipment_id === shipment.shipment_id)
  const current = { ...shipment, ...detail }
  const actions = useShipmentActions(shipment.shipment_id)
  const staff = useStaffNames([current.confirmed_by])
  const { modal, message } = App.useApp()
  const busy = actions.details.isPending || actions.confirm.isPending
  const confirm = () => modal.confirm({
    title: 'Xác nhận hoàn tất giao nhận?',
    content: 'Chỉ xác nhận sau khi đã kiểm tra khách hàng nhận đủ hàng và bằng chứng giao hàng. Thao tác này sẽ hoàn tất giao nhận của vận đơn.',
    okText: 'Xác nhận đã giao hàng', cancelText: 'Quay lại',
    onOk: async () => {
      try {
        await actions.confirm.mutateAsync()
        message.success('Đã xác nhận hoàn tất giao nhận.')
      } catch (error) {
        const apiError = extractApiError(error)
        message.error(apiError.status === 403
          ? 'Tài khoản Quản trị viên chưa được Backend cấp quyền xác nhận hoàn tất giao hàng cho API này.'
          : apiError.message)
        throw error
      }
    },
  })
  return <Drawer open title="Chi tiết vận đơn" onClose={onClose} size={600}>
    {query.isLoading && <Spin />}
    {query.isError && <LoadErrorAlert error={query.error} resource="chi tiết vận đơn" onRetry={query.refetch} />}
    {needsReconciliation(current) && <Alert type="warning" showIcon title="GHN đã giao thành công — cần xác minh và chốt giao nhận" style={{ marginBottom: 16 }} />}
    <Descriptions column={1} size="small" items={[
      { key: 'order', label: 'Đơn hàng', children: current.order_code || `Đơn #${current.order_id}` },
      { key: 'harvest', label: 'Yêu cầu thu hoạch', children: current.harvest_request_id ? `#${current.harvest_request_id}` : 'Chưa liên kết' },
      { key: 'recipient', label: 'Người nhận', children: current.recipient_name || current.customer_name || '—' },
      { key: 'phone', label: 'Điện thoại', children: current.recipient_phone || '—' },
      { key: 'address', label: 'Địa chỉ', children: current.address || '—' },
      { key: 'carrier', label: 'Đơn vị vận chuyển', children: current.carrier || 'Chưa cập nhật' },
      { key: 'code', label: 'Mã vận đơn', children: current.ghn_order_code || current.tracking_code || 'Chưa cập nhật' },
      { key: 'fee', label: 'Phí vận chuyển', children: current.shipping_fee != null && Number.isFinite(Number(current.shipping_fee)) ? `${Number(current.shipping_fee).toLocaleString('vi-VN')} ₫` : 'Chưa cập nhật' },
      { key: 'status', label: 'Trạng thái nội bộ', children: label(current.status) },
      { key: 'ghn', label: 'Trạng thái GHN', children: label(current.ghn_raw_status) },
      { key: 'ghn-state', label: 'Tiến trình tạo vận đơn GHN', children: label(current.ghn_order_state) },
      { key: 'proof', label: 'GHN báo giao thành công', children: date(current.ghn_delivery_reported_at) },
      { key: 'result', label: 'Kết quả giao hàng', children: label(current.delivery_result) },
      { key: 'confirmer', label: 'Người xác nhận', children: resolveStaffName(staff, current.confirmed_by) },
      { key: 'confirmed', label: 'Thời điểm xác nhận', children: date(current.confirmed_at) },
    ]} />
    <Typography.Paragraph type="secondary" style={{ marginTop: 16 }}>Bằng chứng GHN được Backend kiểm tra theo mã vận đơn hiện tại khi xác nhận giao nhận. Thông tin chưa được cung cấp sẽ hiển thị trống.</Typography.Paragraph>
    <Timeline items={[
      { content: `Bàn giao vận chuyển: ${date(current.shipped_at)}` },
      { content: `GHN cập nhật: ${date(current.ghn_status_at)} — ${label(current.ghn_raw_status)}` },
      { content: `Hoàn tất giao nhận: ${date(current.delivered_at)}` },
    ]} />
    {isExternalShipment(current) && (current.harvest_request_id ? current.status === 'PENDING' : ['PENDING', 'SHIPPED', 'IN_TRANSIT'].includes(current.status)) && query.isSuccess && <>
      <Typography.Title level={5}>Thông tin giao ngoài</Typography.Title>
      {current.harvest_request_id && current.status === 'PENDING' && <Alert type="info" title="Lưu thông tin sẽ bàn giao vận chuyển và chuyển sang đang giao hàng." />}
      <Form<ShipmentDetails> key={current.shipment_id} layout="vertical" initialValues={{ carrier: current.carrier ?? '', trackingCode: current.tracking_code ?? '', shippingFee: Number(current.shipping_fee ?? 0) }} onFinish={async values => {
        try { await actions.details.mutateAsync({ ...values, shippedAt: current.shipped_at ?? null }); message.success('Đã cập nhật thông tin vận chuyển.') } catch { /* API client displays the localized error. */ }
      }}>
        <Form.Item name="carrier" label="Đơn vị vận chuyển" rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập đơn vị vận chuyển.' }]}><Input maxLength={100} /></Form.Item>
        <Form.Item name="trackingCode" label="Mã vận đơn"><Input maxLength={150} /></Form.Item>
        <Form.Item name="shippingFee" label="Phí vận chuyển (₫)" rules={[{ required: true, message: 'Vui lòng nhập phí vận chuyển.' }]}><InputNumber min={0} max={9999999999.99} precision={2} style={{ width: '100%' }} /></Form.Item>
        <Button htmlType="submit" loading={actions.details.isPending} disabled={busy}>Lưu thông tin giao ngoài</Button>
      </Form>
    </>}
    {current.status === 'SHIPPED' && <Space style={{ marginTop: 20 }}><Button type="primary" disabled={busy || !query.isSuccess} loading={actions.confirm.isPending} onClick={confirm}>Xác nhận đã giao hàng (Hoàn tất đơn)</Button></Space>}
  </Drawer>
}
