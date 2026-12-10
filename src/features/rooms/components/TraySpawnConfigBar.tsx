import { useState } from 'react'
import { Alert, App, Button, Card, InputNumber, Space, Typography } from 'antd'
import { useTraySpawnConfig, useUpdateTraySpawnConfig } from '../hooks/useTraySpawnConfig'
import { formatConfigDate } from '../../settings/types/cultivation-progress-config.types'
import { getApiErrorMessage } from '../../../shared/api/error'

export function TraySpawnConfigBar() {
  const { message } = App.useApp()
  const query = useTraySpawnConfig(true)
  const update = useUpdateTraySpawnConfig()
  const [draft, setDraft] = useState<number | null | undefined>()
  const value = draft === undefined ? query.data?.spawn_count_per_tray : draft
  const valid = typeof value === 'number' && Number.isInteger(value) && value > 0 && value <= 2147483647
  return <Card size="small" style={{ marginBottom: 16, borderRadius: 6 }} title="Định mức phôi/khay">
    {query.isError && <Alert type="error" title={getApiErrorMessage(query.error)} action={<Button onClick={() => void query.refetch()}>Thử lại</Button>} />}
    <Space wrap>
      <span>Hiện tại: <strong>{query.data ? `${query.data.spawn_count_per_tray} phôi/khay` : 'Đang tải…'}</strong></span>
      <Typography.Text type="secondary">Cập nhật: {formatConfigDate(query.data?.updated_at)}</Typography.Text>
      <label htmlFor="spawn-count-per-tray">Số phôi/khay</label>
      <InputNumber id="spawn-count-per-tray" min={1} max={2147483647} step={1} value={value} onChange={setDraft} disabled={!query.data || update.isPending} status={value != null && !valid ? 'error' : undefined} />
      <Button type="primary" loading={update.isPending} disabled={!query.data || !valid || value === query.data.spawn_count_per_tray} onClick={async () => {
        if (!valid || value == null) return
        try { await update.mutateAsync({ spawnCountPerTray: value }); setDraft(undefined); message.success('Đã lưu định mức phôi/khay') }
        catch (cause) { message.error(getApiErrorMessage(cause)) }
      }}>Lưu định mức phôi/khay</Button>
    </Space>
    <div style={{ marginTop: 8 }}><Typography.Text type="secondary">Chỉ áp dụng cho đơn đặt khay mới, không thay đổi các đơn cũ</Typography.Text></div>
  </Card>
}
