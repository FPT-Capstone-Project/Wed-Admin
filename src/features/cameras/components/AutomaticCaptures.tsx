import { useState } from 'react'
import { AppstoreOutlined, CameraOutlined, SettingOutlined } from '@ant-design/icons'
import './automatic-captures.css'
import { Alert, App, Button, Descriptions, Drawer, Form, Image, Input, Select, Space, Spin, Switch, Typography } from 'antd'
import { DataTable, StatusBadge } from '../../../shared/ui'
import { resolveApiErrorMessage } from '../../../shared/api/error-mapper'
import { formatDate } from '../../../shared/utils/date'
import { useCaptureConfigs, useCaptureConfig, useCaptureTrays, useCaptureLog, useCaptureLogs, useSaveCaptureConfig, useTestCapture, type CaptureConfigRequest, type CaptureLogQuery, type CaptureTestResult } from '../api/automatic-capture.api'

const labels = { PROCESSING: 'Đang xử lý', SUCCESS: 'Thành công', PARTIAL_SUCCESS: 'Thành công một phần', FAILED: 'Thất bại' }
const stateBadge = (status: keyof typeof labels) => <StatusBadge tone={status === 'SUCCESS' ? 'ok' : status === 'FAILED' ? 'danger' : 'warning'} label={labels[status] ?? 'Chưa xác định'} />
function Failure({ error }: { error: unknown }) { return error ? <Alert type="error" showIcon title={resolveApiErrorMessage(error)} /> : null }

function ConfigEditor({ id, close }: { id: number; close: () => void }) {
  const query = useCaptureConfig(id)
  const save = useSaveCaptureConfig()
  const { message } = App.useApp()
  return <Drawer title="Thiết lập chụp tự động" open onClose={close} size={520}>
    <Failure error={query.error} />
    {query.isPending ? <Spin /> : query.data && <Form key={`${id}-${query.dataUpdatedAt}`} layout="vertical"
      initialValues={{ isEnabled: query.data.is_enabled ?? false, times: (query.data.capture_times ?? []).map(t => t.slice(0, 5)).join(', ') }}
      onFinish={async (values: { isEnabled: boolean; times: string }) => {
        const payload: CaptureConfigRequest = { isEnabled: values.isEnabled, captureTimes: values.times.split(',').map(t => t.trim()).sort() }
        try { await save.mutateAsync({ id, payload }); void message.success('Đã lưu cấu hình chụp ảnh.'); close() }
        catch (error) { void message.error(resolveApiErrorMessage(error, 'lưu cấu hình')) }
      }}>
      <Typography.Paragraph>{query.data.camera_name} · Múi giờ: {query.data.timezone ?? 'Theo cấu hình hệ thống'}</Typography.Paragraph>
      <Form.Item name="isEnabled" label="Kích hoạt chụp tự động" valuePropName="checked"><Switch checkedChildren="Bật" unCheckedChildren="Tắt" /></Form.Item>
      <Form.Item name="times" label="Giờ chụp hằng ngày" extra="Nhập theo giờ:phút, cách nhau bằng dấu phẩy. Ví dụ: 08:00, 14:30."
        rules={[{ validator: async (_, value: string) => {
          const times = (value ?? '').split(',').map(t => t.trim())
          if (!times.length || times.some(t => !/^([01]\d|2[0-3]):[0-5]\d$/.test(t)) || new Set(times).size !== times.length) throw new Error('Nhập các giờ hợp lệ, không trùng nhau, theo định dạng giờ:phút.')
        } }]}><Input /></Form.Item>
      <Button type="primary" htmlType="submit" loading={save.isPending}>Lưu cấu hình</Button>
    </Form>}
  </Drawer>
}
function TrayViewer({ id, close }: { id: number; close: () => void }) {
  const query = useCaptureTrays(id)
  return <Drawer rootClassName="automatic-capture-drawer" title="Khay đang theo dõi" open onClose={close} size={680}>
    <Failure error={query.error} />
    <DataTable className="automatic-capture-table" scrollX={null} tableLayout="fixed" size="small" rowKey="tray_id" loading={query.isPending} dataSource={query.data?.trays ?? []} columns={[
      { title: 'Khay', width: '42%', render: (_, r) => r.tray_name || r.tray_code || `#${r.tray_id}` },
      { title: 'Vị trí', width: '33%', render: (_, r) => `Hàng ${r.row_number ?? '—'} · Cột ${r.column_number ?? '—'}` },
      { title: 'Phiên canh tác', width: '25%', dataIndex: 'session_id' },
    ]} />
  </Drawer>
}
function LogViewer({ id, close, testResult }: { id: number; close: () => void; testResult?: CaptureTestResult }) {
  const query = useCaptureLog(id)
  const log = query.data
  const trays = useCaptureTrays(testResult && log ? log.camera_id : 0)
  const trayNames = new Map(trays.data?.trays.map(tray => [tray.tray_id, tray.tray_code || tray.tray_name]))
  return <Drawer rootClassName="automatic-capture-drawer" title="Chi tiết lần chụp" open onClose={close} size={650}>
    <Failure error={query.error} />
    {query.isPending ? <Spin /> : log && <Space orientation="vertical" style={{ width: '100%' }}>
      {log.image_url && <Image src={log.image_url} alt="Ảnh chụp tự động của camera" width="100%" />}
      <Descriptions className="automatic-capture-summary" column={2} layout="vertical" size="small" colon={false} items={[
        { key: 'camera', label: 'Camera', children: log.camera_name },
        { key: 'status', label: 'Kết quả', children: stateBadge(log.status) },
        { key: 'scheduled', label: 'Thời gian dự kiến', children: formatDate(log.scheduled_at) },
        { key: 'captured', label: 'Thời gian chụp', children: log.captured_at ? formatDate(log.captured_at) : '—' },
        { key: 'completed', label: 'Hoàn tất', children: log.completed_at ? formatDate(log.completed_at) : '—' },
        { key: 'counts', label: 'Khay kiểm tra', children: `${log.success_trays ?? 0} thành công / ${log.total_trays ?? 0} khay; ${log.failed_trays ?? 0} thất bại` },
      ]} />
      {log.error_message && <Alert type="error" title="Có lỗi khi chụp ảnh hoặc tạo kiểm tra khay" description={resolveApiErrorMessage({ response: { data: { message: log.error_message } } }, 'chụp ảnh và tạo kiểm tra khay')} />}
      {testResult ? <><Typography.Title level={5}>Khay kiểm tra</Typography.Title>
        <DataTable className="automatic-capture-table" scrollX={null} tableLayout="fixed" size="small" rowKey="trayId" dataSource={testResult.trays} columns={[
        { title: 'Khay', width: '42%', render: (_, r) => trayNames.get(r.trayId) || `#${r.trayId}` },
        { title: 'Mã kiểm tra', width: '28%', render: (_, r) => r.inspectionId ?? 'Chưa tạo' },
        { title: 'Trạng thái', width: '30%', render: (_, r) => r.status === 'SUCCESS' ? 'Thành công' : 'Thất bại' },
      ]} /></> : <Typography.Text type="secondary">Hệ thống hiện chỉ cung cấp số lượng khay của lần chụp, chưa cung cấp danh sách khay và kiểm tra đã tạo.</Typography.Text>}
    </Space>}
  </Drawer>
}
export function AutomaticCaptures() {
  const configs = useCaptureConfigs()
  const [panel, setPanel] = useState<{ type: 'config' | 'trays' | 'log'; id: number } | null>(null)
  const [filters, setFilters] = useState<CaptureLogQuery>({ page: 1, pageSize: 10 })
  const logs = useCaptureLogs(filters)
  const test = useTestCapture()
  const { message } = App.useApp()
  return <Space className="automatic-captures" orientation="vertical" size={20} style={{ width: '100%', minWidth: 0 }}>
    <Typography.Title level={4}>Cấu hình chụp theo camera</Typography.Title>
    <Failure error={configs.error} />
    <DataTable className="automatic-capture-table" scrollX={null} tableLayout="fixed" size="small" rowKey="camera_id" loading={configs.isPending} dataSource={configs.data ?? []} columns={[
      { title: 'Camera', width: '19%', dataIndex: 'camera_name' },
      { title: 'Phòng / tầng', width: '20%', render: (_, r) => `${r.room_name} / ${r.floor_number ?? 'Chưa gán tầng'}` },
      { title: 'Chụp tự động', width: 112, render: (_, r) => <StatusBadge tone={r.is_enabled ? 'ok' : 'muted'} label={r.is_enabled ? 'Đang bật' : 'Đang tắt'} /> },
      { title: 'Lịch chụp', render: (_, r) => <>{r.capture_times?.map(t => t.slice(0, 5)).join(', ') || 'Chưa thiết lập'}{r.timezone && <div className="automatic-capture-timezone">{r.timezone}</div>}</> },
      { title: 'Thao tác', width: 320, render: (_, r) => <Space size={8} className="automatic-capture-actions">
        <Button type="default" size="small" icon={<SettingOutlined />} disabled={r.status !== 'ACTIVE'} onClick={() => setPanel({ type: 'config', id: r.camera_id })}>Thiết lập</Button>
        <Button type="default" size="small" icon={<AppstoreOutlined />} onClick={() => setPanel({ type: 'trays', id: r.camera_id })}>Xem khay</Button>
        <Button type="primary" size="small" icon={<CameraOutlined />} disabled={r.status !== 'ACTIVE' || test.isPending} loading={test.isPending && test.variables?.cameraId === r.camera_id} onClick={async () => {
          try { const result = await test.mutateAsync({ cameraId: r.camera_id });
            void message[result.status === 'SUCCESS' ? 'success' : 'warning'](`Đã tạo kiểm tra cho ${result.successTrays}/${result.totalTrays} khay; ${result.failedTrays} khay thất bại.`)
            setPanel({ type: 'log', id: result.logId })
          } catch (error) { void message.error(resolveApiErrorMessage(error, 'chụp thử')) }
        }}>Chụp thử</Button>
      </Space> },
    ]} />
    <Typography.Title level={4}>Lịch sử chụp tự động</Typography.Title>
    <Space wrap>
      <Select aria-label="Lọc camera" placeholder="Tất cả camera" allowClear style={{ width: 220 }} value={filters.cameraId} options={configs.data?.map(c => ({ value: c.camera_id, label: c.camera_name }))} onChange={cameraId => setFilters(f => ({ ...f, cameraId, page: 1 }))} />
      <Select aria-label="Lọc trạng thái" placeholder="Tất cả trạng thái" allowClear style={{ width: 220 }} value={filters.status} options={Object.entries(labels).map(([value, label]) => ({ value, label }))} onChange={status => setFilters(f => ({ ...f, status, page: 1 }))} />
      <Button onClick={() => void logs.refetch()} loading={logs.isFetching}>Tải lại lịch sử</Button>
    </Space>
    <Failure error={logs.error} />
    <DataTable className="automatic-capture-table" scrollX={805} tableLayout="fixed" size="small" rowKey="log_id" loading={logs.isPending} isFetching={logs.isFetching} dataSource={logs.data?.data ?? []}
      onRow={r => ({ onClick: () => setPanel({ type: 'log', id: r.log_id }) })}
      pagination={{ current: filters.page, pageSize: 10, total: logs.data?.pagination.total ?? 0, showSizeChanger: false, onChange: page => setFilters(f => ({ ...f, page })) }} columns={[
        { title: 'Camera', width: 180, ellipsis: true, dataIndex: 'camera_name' }, { title: 'Thời gian', width: 180, render: (_, r) => formatDate(r.scheduled_at) },
        { title: 'Trạng thái', width: 180, render: (_, r) => stateBadge(r.status) },
        { title: 'Khay thành công', width: 140, render: (_, r) => `${r.success_trays ?? 0}/${r.total_trays ?? 0}` },
        { title: 'Thao tác', width: 125, align: 'right', className: 'ant-table-cell-action', render: (_, r) => <Button type="link" size="small" onClick={() => setPanel({ type: 'log', id: r.log_id })}>Xem chi tiết</Button> },
      ]} />
    {panel?.type === 'config' && <ConfigEditor id={panel.id} close={() => setPanel(null)} />}
    {panel?.type === 'trays' && <TrayViewer id={panel.id} close={() => setPanel(null)} />}
    {panel?.type === 'log' && <LogViewer id={panel.id} close={() => setPanel(null)} testResult={test.data?.logId === panel.id ? test.data : undefined} />}
  </Space>
}
