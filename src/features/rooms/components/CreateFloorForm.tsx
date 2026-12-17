import { Alert, Form, Input, InputNumber, Select, type FormInstance } from 'antd'
import type { CultivationRoom } from '../../../types/cultivation'
import { formatRoomLabel } from '../../../shared/i18n/terms'
import type { CultivationFloorMapping } from '../../../types/iot'
import type { FloorGridInput, FloorGridMaster } from '../types/floor-grid.types'
import { mastersForRoom, newFloorDefaults, suggestMasterResources, usedMasterResources } from '../utils/floor-grid.utils'
import { FloorGridSizeFields } from './FloorGridSizeFields'

interface CreateFloorFormProps {
  form: FormInstance<FloorGridInput>
  rooms: CultivationRoom[]
  masters: FloorGridMaster[]
  floors: CultivationFloorMapping[]
  disabled: boolean
  onSave: (input: FloorGridInput) => Promise<void>
}

export function CreateFloorForm({ form, rooms, masters, floors, disabled, onSave }: CreateFloorFormProps) {
  const roomId = Form.useWatch<number | undefined>('room_id', form)
  const masterId = Form.useWatch<number | undefined>('master_id', form)
  const availableMasters = mastersForRoom(masters, roomId)
  const { nodes, channels } = usedMasterResources(floors, availableMasters.find(master => master.id === masterId))

  const selectRoom = (id: number) => {
    form.setFieldsValue(newFloorDefaults(floors, masters, id))
  }

  return <Form<FloorGridInput> id="create-floor-grid" form={form} layout="vertical" disabled={disabled}
    initialValues={{ total_rows: 3, total_columns: 3 }}
    onFinish={values => void onSave({ ...values, floor_name: values.floor_name.trim(), status: 'ACTIVE' })}>
    <Form.Item name="room_id" label="Phòng nuôi" rules={[{ required: true, message: 'Vui lòng chọn phòng nuôi.' }]}>
      <Select placeholder="Chọn phòng nuôi" onChange={selectRoom} showSearch optionFilterProp="label"
        options={rooms.map(room => ({ value: room.room_id, label: formatRoomLabel(room.room_name, room.room_code, room.room_id) }))} />
    </Form.Item>
    {roomId != null && availableMasters.length === 0 && <Alert type="warning" showIcon style={{ marginBottom: 16 }}
      title="Phòng này chưa có bộ điều khiển trung tâm (Master) được gán trong hệ thống IoT. Vui lòng gán Master cho phòng trước khi tạo tầng." />}
    {availableMasters.length > 1 && <Alert type="info" showIcon style={{ marginBottom: 16 }}
      title="Phòng có nhiều Master. Vui lòng chọn bộ điều khiển quản lý tầng này." />}
    <Form.Item name="master_id" label="Bộ điều khiển trung tâm" rules={[
      { required: true, message: 'Vui lòng chọn bộ điều khiển thuộc phòng.' },
      { validator: (_, value: number) => availableMasters.some(master => master.id === value)
        ? Promise.resolve() : Promise.reject(new Error('Bộ điều khiển phải thuộc phòng đã chọn.')) },
    ]}>
      <Select placeholder="Chọn bộ điều khiển" disabled={disabled || !availableMasters.length}
        onChange={(id: number) => form.setFieldsValue(suggestMasterResources(floors, availableMasters.find(master => master.id === id)))}
        options={availableMasters.map(master => ({ value: master.id, label: master.masterId || `Bộ điều khiển ${master.id}` }))} />
    </Form.Item>
    <Form.Item name="floor_number" label="Số tầng" rules={[
      { required: true, type: 'integer', min: 1, message: 'Số tầng phải là số nguyên lớn hơn 0.' },
      { validator: (_, value: number) => floors.some(floor => floor.room_id === roomId && floor.floor_number === value)
        ? Promise.reject(new Error('Số tầng này đã tồn tại trong phòng.')) : Promise.resolve() },
    ]}>
      <InputNumber min={1} max={2147483647} style={{ width: '100%' }} />
    </Form.Item>
    <Form.Item name="floor_name" label="Tên tầng" rules={[
      { required: true, whitespace: true, message: 'Vui lòng nhập tên tầng.' },
      { max: 200, message: 'Tên tầng tối đa 200 ký tự.' },
    ]}>
      <Input maxLength={200} placeholder="Ví dụ: Tầng 3" />
    </Form.Item>
    <Form.Item name="node_address" label="Địa chỉ cụm cảm biến"
      extra={nodes.length ? `Địa chỉ đã dùng trên bộ điều khiển: ${nodes.join(', ')}.` : 'Địa chỉ hợp lệ từ 1 đến 247.'}
      rules={[
        { required: true, type: 'integer', min: 1, max: 247, message: 'Địa chỉ cảm biến phải là số nguyên từ 1 đến 247.' },
        { validator: (_, value: number) => nodes.includes(value)
          ? Promise.reject(new Error('Địa chỉ cảm biến đã dùng trên bộ điều khiển này.')) : Promise.resolve() },
      ]}>
      <InputNumber min={1} max={247} style={{ width: '100%' }} />
    </Form.Item>
    <Form.Item name="misting_ssr_channel" label="Kênh rơ-le phun sương" rules={[
      { required: true, type: 'integer', min: 1, max: 8, message: 'Vui lòng chọn kênh từ 1 đến 8.' },
      { validator: (_, value: number) => channels.has(value)
        ? Promise.reject(new Error('Kênh này đang dùng cho phun sương, quạt hoặc đèn.')) : Promise.resolve() },
    ]}>
      <Select placeholder="Chọn kênh rơ-le còn trống" options={Array.from({ length: 8 }, (_, index) => index + 1)
        .filter(channel => !channels.has(channel)).map(channel => ({ value: channel, label: `Kênh ${channel}` }))} />
    </Form.Item>
    {masterId != null && Array.from({ length: 8 }, (_, index) => index + 1).every(channel => channels.has(channel)) &&
      <Alert type="warning" showIcon style={{ marginBottom: 16 }} title="Master đã dùng hết 8 kênh rơ-le. Vui lòng chọn Master khác hoặc điều chỉnh phân bổ thiết bị." />}
    <FloorGridSizeFields />
  </Form>
}
