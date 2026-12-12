import { useRef, useState } from 'react'
import { App, Button, Form, Input, Space, Tooltip, Typography } from 'antd'
import { extractApiError } from '../../../shared/api/error'
import { StatusBadge } from '../../../shared/ui'
import { useAuthStore } from '../../auth/store/auth.store'
import { formatVietnamDateTime } from '../../harvest-requests/utils/harvest-request-format.utils'
import { adminConfirmationState, receiptConfirmation } from '../shipment-confirmation'
import type { AdminReceiptPayload, Shipment } from '../shipment.types'
import { useShipmentActions } from '../useShipments'

export function ShipmentConfirmationAction({ shipment, disabled = false }: { shipment: Shipment; disabled?: boolean }) {
  const isAdmin = useAuthStore(state => state.user?.roleId === 1)
  const { confirm } = useShipmentActions(shipment.shipment_id)
  const { modal, message } = App.useApp()
  const [form] = Form.useForm<AdminReceiptPayload>()
  const [dialogOpen, setDialogOpen] = useState(false)
  const opening = useRef(false)
  const receipt = receiptConfirmation(shipment)
  const state = adminConfirmationState(shipment)

  if (receipt.confirmed) return <Space orientation="vertical" size={4}>
    <StatusBadge tone="success" label={receipt.source === 'ADMIN_OVERRIDE' ? 'Admin đã xác nhận' : 'Đã xác nhận giao nhận'} />
    <Typography.Text type="secondary">{formatVietnamDateTime(receipt.confirmedAt)}</Typography.Text>
  </Space>

  const reason = !isAdmin ? 'Chỉ Quản trị viên được xác nhận đơn hàng tại đây.' : disabled ? 'Chờ tải thông tin vận đơn mới nhất.' : state.reason
  const openConfirmation = () => {
    if (opening.current || !isAdmin || !state.eligible || disabled) return
    opening.current = true
    setDialogOpen(true)
    form.resetFields()
    modal.confirm({
      title: 'Xác nhận đơn hàng?',
      content: <>
        <Typography.Paragraph>Xác nhận đã kiểm tra bằng chứng GHN và thông tin nhận hàng của vận đơn {shipment.ghn_order_code ?? shipment.adminConfirmation?.ghnOrderCode}. Thao tác sẽ hoàn tất giao nhận của vận đơn này.</Typography.Paragraph>
        <Form form={form} layout="vertical">
          <Form.Item name="verificationNote" label="Ghi chú xác minh" rules={[
            { required: true, whitespace: true, message: 'Vui lòng nhập ghi chú xác minh.' },
            { min: 10, max: 1000, transform: value => typeof value === 'string' ? value.trim() : value, message: 'Nhập từ 10 đến 1000 ký tự sau khi bỏ khoảng trắng đầu và cuối.' },
          ]}>
            <Input.TextArea rows={4} maxLength={1000} showCount placeholder="Ghi nhận bằng chứng giao hàng và nội dung đã xác minh" />
          </Form.Item>
        </Form>
      </>,
      okText: 'Xác nhận đơn hàng', cancelText: 'Quay lại',
      afterClose: () => { opening.current = false; setDialogOpen(false) },
      onOk: async () => {
        const values = await form.validateFields()
        try {
          await confirm.mutateAsync(values)
          message.success('Đã xác nhận đơn hàng và hoàn tất giao nhận của vận đơn.')
        } catch (error) {
          const apiError = extractApiError(error)
          message.error(apiError.status === 409 ? 'Vận đơn đã thay đổi hoặc chưa đủ bằng chứng giao hàng. Vui lòng tải lại và kiểm tra điều kiện xác nhận.' : apiError.message)
          throw error
        }
      },
    })
  }

  return <Space orientation="vertical" size={4}>
    <Tooltip title={reason}><span>
      <Button size="small" disabled={!isAdmin || !state.eligible || disabled || dialogOpen} loading={confirm.isPending} onClick={openConfirmation}>Xác nhận đơn hàng</Button>
    </span></Tooltip>
    {(!state.eligible || !isAdmin || disabled) && <Typography.Text type="secondary" style={{ fontSize: 12 }}>{reason}</Typography.Text>}
  </Space>
}
