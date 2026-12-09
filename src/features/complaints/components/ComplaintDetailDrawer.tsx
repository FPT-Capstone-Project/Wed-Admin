import { ConversationThread } from '../../../shared/ui/ConversationThread'
import { conversationSide } from '../../../shared/ui/conversation-sender'
import { useEffect, useRef, useState } from 'react'
import { App, Alert, Button, Card, Descriptions, Drawer, Flex, Form, Image, Input, Popconfirm, Select, Skeleton, Space, Tabs, Typography } from 'antd'
import { ReloadOutlined } from '@ant-design/icons'
import type { UserWithRole } from '../../../types/user.types'
import { LoadErrorAlert } from '../../../shared/ui/LoadErrorAlert'
import { showApiError } from '../../../shared/api/error-mapper'
import { useComplaintAction, useComplaintDetail } from '../useComplaints'
import { complaintDate, isFinalComplaint, COMPLAINT_STATUSES } from '../complaint-status'
import type { ComplaintDetail, StatusPayload } from '../complaint.types'
import { ComplaintStatusBadge } from './ComplaintStatusBadge'
import { ComplaintReplyComposer } from './ComplaintReplyComposer'
import { complaintReplyImages } from '../complaint-reply-images'

interface Props {
  id: number | null
  onClose: () => void
  users: UserWithRole[]
  canListUsers: boolean
  usersFailed: boolean
}
export function ComplaintDetailDrawer({ id, onClose, users, canListUsers }: Props) {
  const query = useComplaintDetail(id)
  return <Drawer title={id ? `Khiếu nại #${id}` : 'Chi tiết khiếu nại'} open={id != null} onClose={onClose} size={860} destroyOnHidden extra={<Button size="small" icon={<ReloadOutlined />} loading={query.isFetching} onClick={() => void query.refetch()}>Tải lại</Button>}>
    {id != null && (query.data ? <>
      {query.isError && <LoadErrorAlert error={query.error} resource="chi tiết khiếu nại" onRetry={query.refetch} />}
      <ComplaintDetailContent key={id} complaint={query.data} users={users} canListUsers={canListUsers} />
    </> : query.isPending ? <Skeleton active paragraph={{ rows: 10 }} /> : query.isError ? <LoadErrorAlert error={query.error} resource="chi tiết khiếu nại" onRetry={query.refetch} /> : null)}
  </Drawer>
}

function ComplaintDetailContent({ complaint, users, canListUsers }: { complaint: ComplaintDetail } & Pick<Props, 'users' | 'canListUsers'>) {
  // This component is keyed only by complaint ID and unmounted when the drawer closes.
  const [activeTab, setActiveTab] = useState('overview')
  const conversationViewport = useRef<HTMLDivElement>(null)
  const replies = Array.isArray(complaint.replies) ? complaint.replies.filter(Boolean) : []
  const replyIds = replies.map(reply => reply.reply_id).join(',')
  useEffect(() => {
    if (activeTab !== 'conversation') return
    const frame = requestAnimationFrame(() => {
      const viewport = conversationViewport.current
      if (viewport) {
        const thread = viewport.querySelector<HTMLElement>('.mcms-conversation')
        if (thread) thread.scrollTop = thread.scrollHeight
        viewport.scrollTop = viewport.scrollHeight
      }
    })
    return () => cancelAnimationFrame(frame)
  }, [activeTab, replyIds])
  const action = useComplaintAction(complaint.complaint_id)
  const { message } = App.useApp()
  const submitting = useRef(false)
  const customer = users.find(user => user.user_id === complaint.customer_id)
  async function submit(value: Parameters<typeof action.mutateAsync>[0]) {
    if (submitting.current || !canListUsers) return false
    submitting.current = true
    try {
      await action.mutateAsync(value)
      void message.success(value.kind === 'reply' ? 'Đã gửi tin nhắn.' : 'Đã cập nhật trạng thái.')
      return true
    } catch (error) {
      const status = (error as { response?: { status?: number } })?.response?.status
      const friendlyMessage = status === 409 ? 'Khiếu nại đã thay đổi hoặc đã đóng. Vui lòng tải lại trước khi tiếp tục.'
        : status === 400 ? 'Thông tin xử lý chưa hợp lệ. Kiểm tra trạng thái và nội dung giải quyết.' : undefined
      showApiError(friendlyMessage ? { cause: error, friendlyMessage } : error, 'xử lý khiếu nại', text => { void message.error(text) })
      return false
    } finally {
      submitting.current = false
    }
  }
  const overview = <Flex vertical gap={16}>
    <Descriptions size="small" column={1} bordered items={[
      { key: 'customer', label: 'Khách hàng', children: customer ? `${customer.full_name} · ${customer.email}${customer.phone ? ` · ${customer.phone}` : ''}` : `Khách hàng #${complaint.customer_id}` },
      { key: 'type', label: 'Lý do khiếu nại', children: complaint.complaint_type },
      { key: 'created', label: 'Thời gian tạo', children: complaintDate(complaint.created_at) },
      { key: 'updated', label: 'Cập nhật', children: complaintDate(complaint.updated_at) },
    ]} />
    <Card size="small" title="Nội dung chi tiết"><Typography.Paragraph style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', marginBottom: 0 }}>{complaint.description}</Typography.Paragraph></Card>
    {complaint.image_urls?.length > 0 && <Card size="small" title="Hình ảnh đính kèm"><Image.PreviewGroup><Flex gap={10} wrap>{complaint.image_urls.map((url, index) => <div key={`${url}-${index}`} style={{ padding: 6, border: '1px solid var(--mcms-border)', borderRadius: 6, background: 'var(--mcms-surface-muted)' }}><Image src={url} alt={`Bằng chứng khiếu nại ${index + 1}`} width={80} height={80} style={{ objectFit: 'cover', borderRadius: 4, display: 'block' }} /></div>)}</Flex></Image.PreviewGroup></Card>}
    {complaint.resolution && <Alert type="info" title="Kết quả giải quyết" description={<span style={{ whiteSpace: 'pre-wrap' }}>{complaint.resolution}</span>} />}
    {canListUsers && <AdminDecisionForm key={complaint.status} complaint={complaint} pending={action.isPending} onSubmit={payload => submit({ kind: 'status', payload })} />}

  </Flex>
  const conversation = <Card size="small" title={`Lịch sử trao đổi${replies.length > 0 ? ` (${replies.length})` : ''}`}>
      <div ref={conversationViewport} style={{ maxHeight: '55vh', overflowY: 'auto' }}>
      <ConversationThread messages={[...replies]
        .sort((a, b) => (Date.parse(a.created_at) || 0) - (Date.parse(b.created_at) || 0) || a.reply_id - b.reply_id)
        .map(reply => {
          const side = conversationSide({ senderId: reply.sender_id, roleId: reply.sender_role_id, role: reply.sender_role, externalId: complaint.customer_id })
          return {
            id: String(reply.reply_id), senderKey: String(reply.sender_id),
            senderName: reply.sender_name || users.find(user => user.user_id === reply.sender_id)?.full_name || (side === 'left' ? customer?.full_name : reply.sender_id === complaint.assigned_to ? complaint.assigned_staff?.full_name : null) || 'Người gửi',
            roleLabel: side === 'left' ? 'Khách hàng' : Number(reply.sender_role_id) === 1 || reply.sender_role?.toUpperCase() === 'ADMIN' ? 'Quản trị viên' : 'Nhân viên', side,
            createdAt: reply.created_at, content: reply.message,
            images: complaintReplyImages(reply),
          }
        })} />
      </div>
      {canListUsers && <ComplaintReplyComposer disabled={complaint.status === 'CLOSED'} pending={action.isPending} onSubmit={payload => submit({ kind: 'reply', payload: { ...payload, initialStatus: complaint.status } })} />}
    </Card>
  return <Flex vertical gap={16}>
    <Space wrap><Typography.Text strong>Đơn hàng #{complaint.order_id}</Typography.Text><ComplaintStatusBadge status={complaint.status} /></Space>
    <Tabs activeKey={activeTab} onChange={setActiveTab} items={[{ key: 'overview', label: 'Thông tin & Xử lý', children: overview }, { key: 'conversation', label: `Trao đổi${replies.length > 0 ? ` (${replies.length})` : ''}`, children: conversation }]} />
  </Flex>
}

function AdminDecisionForm({ complaint, pending, onSubmit, embedded = false }: {
  embedded?: boolean
  complaint: ComplaintDetail
  pending: boolean
  onSubmit: (payload: StatusPayload) => Promise<unknown>
}) {
  const [form] = Form.useForm<StatusPayload>()
  const decisions: NonNullable<StatusPayload['status']>[] = complaint.status === 'RESOLVED'
    ? ['CLOSED'] : isFinalComplaint(complaint.status) ? [] : ['RESOLVED', 'REJECTED', 'CLOSED']
  const reopenStatus = 'UNDER_REVIEW' as const
  const content = <>
    {decisions.length > 0 && <Form form={form} initialValues={{ status: decisions[0], resolution: complaint.resolution ?? undefined }} layout="vertical" disabled={pending} onFinish={values => {
      if (!values.status || !decisions.includes(values.status)) return
      void onSubmit({ status: values.status, resolution: values.resolution?.trim() })
    }}>
      <Form.Item name="status" label="Quyết định xử lý" rules={[{ required: true, message: 'Vui lòng chọn quyết định xử lý.' }]}>
        <Select allowClear placeholder="Chọn quyết định xử lý" options={decisions.map(value => ({ value, label: COMPLAINT_STATUSES[value].label }))} />
      </Form.Item>
      <Form.Item name="resolution" label="Nội dung giải quyết / Lý do" rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập nội dung giải quyết / lý do.' }, { max: 10000, message: 'Tối đa 10.000 ký tự.' }]}>
        <Input.TextArea rows={3} maxLength={10000} showCount />
      </Form.Item>
      <Button type="primary" htmlType="submit" loading={pending} disabled={pending}>{complaint.status === 'RESOLVED' ? 'Đóng khiếu nại' : 'Cập nhật trạng thái'}</Button>
    </Form>}
    {isFinalComplaint(complaint.status) && <Popconfirm title="Mở lại khiếu nại?" description={`Khiếu nại sẽ chuyển về trạng thái ${COMPLAINT_STATUSES[reopenStatus].label.toLocaleLowerCase('vi-VN')}.`} okText="Mở lại" cancelText="Hủy" disabled={pending} onConfirm={() => onSubmit({ status: reopenStatus })}>
      <Button style={{ marginTop: decisions.length ? 16 : 0 }} disabled={pending} loading={pending}>Mở lại khiếu nại</Button>
    </Popconfirm>}
  </>
  return embedded ? content : <Card size="small" title="Trạng thái & kết quả xử lý">{content}</Card>
}
