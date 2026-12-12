import { useMemo, useState } from 'react'
import { Alert, Button, Flex, Select, Typography } from 'antd'
import { DataTable, MetadataBadge, StatusBadge } from '../../../shared/ui'
import { getApiErrorMessage } from '../../../shared/api/error'
import { useCultivationProgressConfigs, useProgressConfigMushroomTypes } from '../../../features/settings/hooks/useCultivationProgressConfigs'
import { formatConfigDate, visibleProgressStages, type CultivationProgressConfig } from '../../../features/settings/types/cultivation-progress-config.types'
import type { MushroomType } from '../../../types/mushroom-type'
import { CultivationProgressConfigFormModal } from './CultivationProgressConfigFormModal'

interface MushroomConfigRow {
  mushroom: MushroomType
  records: CultivationProgressConfig[]
  configuredCount: number
  updatedAt: string | null
}

export function CultivationProgressConfigTab() {
  const [mushroomTypeId, setMushroomTypeId] = useState<number>()
  const [editing, setEditing] = useState<MushroomConfigRow | null>(null)
  const query = useCultivationProgressConfigs({}, true)
  const mushrooms = useProgressConfigMushroomTypes(true)
  const rows = useMemo(() => (mushrooms.data ?? []).filter(m =>
    mushroomTypeId === undefined || m.mushroom_type_id === mushroomTypeId,
  ).map(mushroom => {
    const records = (query.data ?? []).filter(record => record.mushroom_type_id === mushroom.mushroom_type_id)
    const dates = records.map(record => record.updated_at).filter((date): date is string =>
      !!date && Number.isFinite(Date.parse(date)) && new Date(date).getFullYear() > 1970)
    return {
      mushroom, records,
      configuredCount: visibleProgressStages.filter(stage => records.some(record => record.stage_code === stage)).length,
      updatedAt: dates.reduce<string | null>((latest, date) => !latest || Date.parse(date) > Date.parse(latest) ? date : latest, null),
    }
  }), [mushrooms.data, query.data, mushroomTypeId])
  const error = query.error ?? mushrooms.error
  const ready = query.isSuccess && mushrooms.isSuccess

  return <div>
    <Alert type="info" showIcon title="Cấu hình chỉ áp dụng cho tiến độ mới phát sinh, không tính lại lịch sử cũ. Các giai đoạn chưa cấu hình sử dụng mức mặc định."
      style={{ marginBottom: 16, borderRadius: 6, borderColor: 'var(--mcms-border)', background: 'var(--mcms-surface-muted)' }} />
    <Flex justify="space-between" align="center" gap={12} wrap style={{ marginBottom: 16 }}>
      <div>
        <Typography.Title level={4} style={{ margin: 0 }}>Tiến độ nuôi trồng theo giống nấm</Typography.Title>
        <Typography.Text type="secondary">Chọn một giống nấm để chỉnh sửa {visibleProgressStages.length} giai đoạn sinh trưởng.</Typography.Text>
      </div>
      <Flex gap={8} align="center" wrap>
        <MetadataBadge label={`${mushrooms.data?.length ?? 0} giống nấm`} />
        <Button size="small" loading={query.isFetching || mushrooms.isFetching} onClick={() => { void query.refetch(); void mushrooms.refetch() }}>Tải lại</Button>
      </Flex>
    </Flex>
    <DataTable<MushroomConfigRow> rowKey={row => row.mushroom.mushroom_type_id} dataSource={rows}
      loading={query.isLoading || mushrooms.isLoading} isFetching={query.isFetching || mushrooms.isFetching}
      error={error ? { message: getApiErrorMessage(error) } : null}
      onRetry={() => { void query.refetch(); void mushrooms.refetch() }} scrollX={null}
      emptyTitle="Không có giống nấm phù hợp" emptyDescription="Thay đổi bộ lọc hoặc thêm giống nấm trong danh mục."
      onRow={row => ({ onClick: () => { if (ready) setEditing(row) }, style: { cursor: ready ? 'pointer' : 'default' } })}
      toolbar={<Select aria-label="Lọc theo giống nấm" placeholder="Tất cả giống nấm" allowClear showSearch optionFilterProp="label"
        style={{ width: '100%', maxWidth: 280 }} value={mushroomTypeId} onChange={setMushroomTypeId} loading={mushrooms.isLoading}
        options={mushrooms.data?.map(m => ({ value: m.mushroom_type_id, label: m.name }))} />}
      columns={[
        { title: 'Tên giống nấm', render: (_, row) => <Typography.Text strong>{row.mushroom.name}</Typography.Text> },
        { title: 'Trạng thái cấu hình', render: (_, row) => <Flex vertical gap={4}>
          <StatusBadge tone={row.configuredCount === visibleProgressStages.length ? 'success' : 'neutral'} label={`${row.configuredCount}/${visibleProgressStages.length} giai đoạn đã cấu hình`} />
          {!row.configuredCount && <Typography.Text type="secondary" style={{ fontSize: 12 }}>Đang dùng mặc định hệ thống</Typography.Text>}
        </Flex> },
        { title: 'Cập nhật gần nhất', render: (_, row) => <Typography.Text type="secondary">{formatConfigDate(row.updatedAt)}</Typography.Text> },
        { title: 'Thao tác', render: (_, row) => <Button type="link" disabled={!ready} onClick={event => { event.stopPropagation(); setEditing(row) }}>Chỉnh sửa tiến độ</Button> },
      ]} />
    {editing && <CultivationProgressConfigFormModal key={editing.mushroom.mushroom_type_id} mushroom={editing.mushroom} records={editing.records} onCancel={() => setEditing(null)} />}
  </div>
}
