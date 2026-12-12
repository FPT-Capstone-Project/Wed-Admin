import { AutoComplete, Form, Input, Typography } from 'antd'
import type { CreateFloorGridRoomInput, FloorGridMaster } from '../types/floor-grid.types'
import { unassignedMasters } from '../utils/floor-grid.utils'

interface CreateRoomFormProps {
  disabled: boolean
  masters: FloorGridMaster[]
  onSave: (input: CreateFloorGridRoomInput) => Promise<void>
}

export function CreateRoomForm({ disabled, masters, onSave }: CreateRoomFormProps) {
  const available = unassignedMasters(masters)
  return <Form<CreateFloorGridRoomInput> id="create-floor-grid-room" layout="vertical"
    disabled={disabled} onFinish={values => void onSave(values)}>
    <Form.Item name="masterId" label="Bộ điều khiển trung tâm (Master)"
      extra="Chọn Master chưa gán phòng hoặc nhập mã Master mới để đăng ký. Mã phòng sẽ trùng với mã Master."
      rules={[
      { required: true, whitespace: true, message: 'Vui lòng chọn hoặc nhập mã Master.' },
      { pattern: /^[A-Za-z0-9_-]{1,64}$/, message: 'Mã Master gồm 1–64 chữ cái, chữ số, dấu gạch ngang hoặc gạch dưới.' },
      { validator: (_, value: string | undefined) => {
        const existing = masters.find(master => master.masterId === value?.trim())
        return existing && !available.some(master => master.id === existing.id)
          ? Promise.reject(new Error('Master này đã được gán phòng hoặc chưa rõ thông tin gán phòng. Vui lòng chọn Master khác.'))
          : Promise.resolve()
      } },
    ]}>
      <AutoComplete disabled={disabled} placeholder="Chọn Master chưa gán hoặc nhập mã mới"
        options={available.map(master => ({ value: master.masterId, label: `${master.masterId} · Chưa gán phòng` }))}
        filterOption={(value, option) => String(option?.value ?? '').toLowerCase().includes(value.toLowerCase())} />
    </Form.Item>
    <Form.Item name="room_name" label="Tên phòng" rules={[
      { required: true, whitespace: true, message: 'Vui lòng nhập tên phòng.' },
    ]}>
      <Input placeholder="Ví dụ: Phòng nuôi B" />
    </Form.Item>
    <Typography.Paragraph type="secondary">
      {available.length ? `${available.length} Master chưa gán phòng có thể chọn.`
        : 'Chưa có Master chưa gán phòng. Bạn có thể nhập mã Master mới để tạo phòng và đăng ký bộ điều khiển.'}
    </Typography.Paragraph>
  </Form>
}
