import { Alert, App, Form, Select, Typography } from 'antd'
import type { CultivationRoom } from '../../../types/cultivation'
import { formatRoomLabel } from '../../../shared/i18n/terms'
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
  onSave: (input: FloorGridInput, floorId: number, reset?: boolean) => Promise<void>
}

interface ExpandValues { floor_id: number; total_rows: number; total_columns: number }

export function ExpandFloorGridForm({ rooms, floors, trays, disabled, onSave }: ExpandFloorGridFormProps) {
  const { modal } = App.useApp()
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
      if (!selectedFloor) return
      const input = expandedFloorInput(selectedFloor, values.total_rows, values.total_columns)
      if (values.total_rows < current.rows || values.total_columns < current.columns) {
        modal.confirm({
          title: 'Xác nhận thu nhỏ lưới khay',
          content: `Thay đổi từ ${current.rows} × ${current.columns} thành ${values.total_rows} × ${values.total_columns} sẽ xóa toàn bộ khay trống và tọa độ khay của tầng, rồi tạo lại lưới mới. Chỉ thực hiện được khi tầng không có khay đang thuê, không có lịch sử trồng hoặc dữ liệu tham chiếu, đã tắt AUTO và thiết bị đã xác nhận OFF. Thao tác xóa không thể hoàn tác.`,
          okText: 'Reset & tạo lại lưới',
          cancelText: 'Hủy',
          okButtonProps: { danger: true },
          mask: { closable: false },
          onOk: () => onSave(input, selectedFloor.floor_id, true),
        })
      } else {
        void onSave(input, selectedFloor.floor_id)
      }
    }}>
    <Form.Item name="floor_id" label="Tầng cần điều chỉnh" rules={[{ required: true, message: 'Vui lòng chọn tầng.' }]}>
      <Select placeholder="Chọn tầng và phòng nuôi" showSearch optionFilterProp="label"
        onChange={(id: number) => {
          const size = dimensions(id)
          form.setFieldsValue({ total_rows: size.rows, total_columns: size.columns })
        }}
        options={floors.map(floor => {
          const room = rooms.find(room => room.room_id === floor.room_id)
          return {
            value: floor.floor_id,
            label: `${formatRoomLabel(room?.room_name, room?.room_code, floor.room_id)} · ${floor.floor_name || `Tầng ${floor.floor_number}`}`,
            disabled: floor.status !== 'ACTIVE' && floor.status !== 'INACTIVE',
          }
        })} />
    </Form.Item>
    <Alert type="warning" showIcon style={{ marginBottom: 16 }}
      title="Cần tắt chế độ tưới/quạt tự động (AUTO) của tầng trước khi cập nhật kích thước lưới." />
    {selectedFloor && <>
      <Typography.Paragraph>Kích thước hiện tại: <strong>{current.rows} hàng × {current.columns} cột</strong></Typography.Paragraph>
      <Typography.Paragraph type="secondary">
        Mở rộng sẽ giữ nguyên các khay hiện có. Giảm số hàng hoặc số cột cần reset toàn bộ khay và tọa độ trước khi tạo lại.
      </Typography.Paragraph>
      <FloorGridSizeFields />
    </>}
  </Form>
}
