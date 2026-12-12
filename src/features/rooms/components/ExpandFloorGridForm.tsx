import { Alert, Form, Select, Typography } from 'antd'
import type { CultivationRoom } from '../../../types/cultivation'
import type { CultivationFloorMapping } from '../../../types/iot'
import type { Tray } from '../../../types/room.types'
import type { FloorGridInput } from '../types/floor-grid.types'
import { expandedFloorInput } from '../utils/floor-grid.utils'
import { buildTrayLayout } from '../utils/tray-layout.utils'
import { FloorGridSizeFields } from './FloorGridSizeFields'

interface ExpandFloorGridFormProps {
  rooms: CultivationRoom[]
  floors: CultivationFloorMapping[]
  trays: Tray[]
  disabled: boolean
  onSave: (input: FloorGridInput, floorId: number) => Promise<void>
}

interface ExpandValues { floor_id: number; total_rows: number; total_columns: number }

export function ExpandFloorGridForm({ rooms, floors, trays, disabled, onSave }: ExpandFloorGridFormProps) {
  const [form] = Form.useForm<ExpandValues>()
  const floorId = Form.useWatch<number | undefined>('floor_id', form)
  const selectedFloor = floors.find(floor => floor.floor_id === floorId)
  const dimensions = (id: number) => {
    const grid = buildTrayLayout(trays.filter(tray => tray.floorId === id), floors.filter(floor => floor.floor_id === id)).grids[0]
    return { rows: grid?.rows ?? 3, columns: grid?.columns ?? 3 }
  }
  const current = floorId == null ? { rows: 1, columns: 1 } : dimensions(floorId)

  return <Form<ExpandValues> id="expand-floor-grid" form={form} layout="vertical" disabled={disabled}
    onFinish={values => {
      if (selectedFloor) void onSave(expandedFloorInput(selectedFloor, values.total_rows, values.total_columns), selectedFloor.floor_id)
    }}>
    <Form.Item name="floor_id" label="Tầng cần mở rộng" rules={[{ required: true, message: 'Vui lòng chọn tầng.' }]}>
      <Select placeholder="Chọn tầng và phòng nuôi" showSearch optionFilterProp="label"
        onChange={(id: number) => {
          const size = dimensions(id)
          form.setFieldsValue({ total_rows: size.rows, total_columns: size.columns })
        }}
        options={floors.map(floor => ({
          value: floor.floor_id,
          label: `${rooms.find(room => room.room_id === floor.room_id)?.room_name || `Phòng ${floor.room_id}`} · ${floor.floor_name || `Tầng ${floor.floor_number}`}`,
          disabled: floor.status !== 'ACTIVE' && floor.status !== 'INACTIVE',
        }))} />
    </Form.Item>
    <Alert type="warning" showIcon style={{ marginBottom: 16 }}
      title="Cần tắt chế độ tưới/quạt tự động (AUTO) của tầng trước khi cập nhật kích thước lưới." />
    {selectedFloor && <>
      <Typography.Paragraph>Kích thước hiện tại: <strong>{current.rows} hàng × {current.columns} cột</strong></Typography.Paragraph>
      <Typography.Paragraph type="secondary">
        Hệ thống chỉ hỗ trợ mở rộng thêm hàng/cột cho tầng đã sinh khay, không hỗ trợ thu nhỏ hơn kích thước đã khai báo.
      </Typography.Paragraph>
      <FloorGridSizeFields minRows={current.rows} minColumns={current.columns} />
    </>}
  </Form>
}
