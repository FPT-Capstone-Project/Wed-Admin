import { useState } from 'react'
import { Alert, App, Button, Drawer, Flex, Form, InputNumber, Space, Switch, Typography } from 'antd'
import { isAxiosError } from 'axios'
import type { MushroomType } from '../../../types/mushroom-type'
import { getApiErrorMessage } from '../../../shared/api/error'
import { useSaveProgressConfigChanges } from '../../../features/settings/hooks/useCultivationProgressConfigs'
import { createProgressDrafts, getProgressChanges, progressStageLabels, progressStageOrder, type CultivationProgressConfig, type ProgressDrafts } from '../../../features/settings/types/cultivation-progress-config.types'
import './cultivation-progress-config.css'

interface Props {
  mushroom: MushroomType
  records: CultivationProgressConfig[]
  onCancel: () => void
}

export function CultivationProgressConfigFormModal({ mushroom, records, onCancel }: Props) {
  const { message } = App.useApp()
  const [form] = Form.useForm<ProgressDrafts>()
  // Keep successful responses on partial failure so retry never POSTs them again.
  const [baseline, setBaseline] = useState(records)
  const [errors, setErrors] = useState<string[]>([])
  const save = useSaveProgressConfigChanges()
  const [initialValues] = useState(() => createProgressDrafts(records))
  const saveAll = async (drafts: ProgressDrafts) => {
    const changes = getProgressChanges(mushroom.mushroom_type_id, baseline, drafts)
    if (!changes.length) { message.info('Không có thay đổi cần lưu'); return }
    setErrors([])
    const outcomes = await save.mutateAsync(changes)
    const next = [...baseline]
    const failures: string[] = []
    for (const { change, result } of outcomes) {
      if (result.status === 'fulfilled') {
        const index = next.findIndex(record => record.stage_code === change.payload.stageCode)
        if (index < 0) next.push(result.value)
        else next[index] = result.value
      } else {
        const reason = isAxiosError(result.reason) && result.reason.response?.status === 409
          ? 'Đã tồn tại cấu hình cho giai đoạn này. Đóng và mở lại để tải cấu hình mới nhất.'
          : getApiErrorMessage(result.reason)
        failures.push(`${progressStageLabels[change.payload.stageCode]}: ${reason}`)
      }
    }
    setBaseline(next)
    if (failures.length) {
      setErrors([`Đã lưu ${outcomes.length - failures.length}/${outcomes.length} thay đổi. Các dòng chưa lưu được giữ lại để thử lại.`, ...failures])
      return
    }
    message.success(`Đã lưu ${changes.length} thay đổi tiến độ của ${mushroom.name}`)
    onCancel()
  }

  return <Drawer open title={<div><div>Chỉnh sửa tiến độ · {mushroom.name}</div><Typography.Text type="secondary" style={{ fontSize: 13, fontWeight: 400 }}>14 giai đoạn theo quy trình sinh trưởng</Typography.Text></div>}
    size={760} onClose={onCancel} closable={!save.isPending} maskClosable={!save.isPending} keyboard={!save.isPending}
    footer={<Flex justify="space-between" align="center" gap={12} wrap>
      <Typography.Text type="secondary">Chỉ lưu các giai đoạn có thay đổi.</Typography.Text>
      <Space><Button onClick={onCancel} disabled={save.isPending}>Đóng</Button><Button type="primary" loading={save.isPending} onClick={() => form.submit()}>Lưu tất cả thay đổi</Button></Space>
    </Flex>}>
    <Alert type="info" showIcon title="Chỉ áp dụng cho tiến độ mới; lịch sử cũ được giữ nguyên."
      description="Giai đoạn tắt hoặc chưa cấu hình dùng mặc định hệ thống. Nhập % để tạo cấu hình cho giai đoạn còn trống."
      style={{ marginBottom: 16 }} />
    {!!errors.length && <Alert type="error" showIcon role="alert" title="Chưa lưu được toàn bộ thay đổi" description={<ul style={{ margin: 0, paddingLeft: 18 }}>{errors.map(error => <li key={error}>{error}</li>)}</ul>} style={{ marginBottom: 16 }} />}
    <Form form={form} initialValues={initialValues} disabled={save.isPending} onFinish={saveAll} onFinishFailed={({ errorFields }) => { if (errorFields[0]) form.scrollToField(errorFields[0].name, { focus: true }) }}>
      <div className="progress-stage-header" aria-hidden="true"><span>Giai đoạn sinh trưởng</span><span>Tiến độ (%)</span><span>Áp dụng</span></div>
      {progressStageOrder.map((stage, index) => <div key={stage} className="progress-stage-row">
        <div className="progress-stage-identity">
          <span className="progress-stage-number">{String(index + 1).padStart(2, '0')}</span>
          <div><Typography.Text strong>{progressStageLabels[stage]}</Typography.Text>
            {!baseline.some(record => record.stage_code === stage) && <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12 }}>Chưa cấu hình · Dùng mặc định</Typography.Text>}
          </div>
        </div>
        <Form.Item name={[stage, 'progressPercent']} dependencies={[[stage, 'isActive']]} className="progress-stage-input" rules={[
          { type: 'integer', min: 0, max: 100, message: 'Nhập số nguyên từ 0–100' },
          ({ getFieldValue }) => ({ validator: (_, value) => (baseline.some(record => record.stage_code === stage) || getFieldValue([stage, 'isActive'])) && value == null
            ? Promise.reject(new Error('Vui lòng nhập % tiến độ')) : Promise.resolve() }),
        ]}>
          <InputNumber aria-label={`Phần trăm ${progressStageLabels[stage]}`} min={0} max={100} step={1} placeholder="Mặc định" suffix="%" style={{ width: '100%' }} />
        </Form.Item>
        <Form.Item name={[stage, 'isActive']} valuePropName="checked" className="progress-stage-switch">
          <Switch aria-label={`Áp dụng ${progressStageLabels[stage]}`} checkedChildren="Bật" unCheckedChildren="Tắt" />
        </Form.Item>
      </div>)}
    </Form>
  </Drawer>
}
