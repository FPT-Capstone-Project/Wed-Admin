import { useState } from 'react'
import { Alert, Button, Form, Modal, Spin, Tabs } from 'antd'
import type { Tray } from '../../../types/room.types'
import { getApiErrorMessage } from '../../../shared/api/error'
import { useFloorGridConfiguration } from '../hooks/useFloorGridConfiguration'
import { CreateFloorForm } from './CreateFloorForm'
import { ExpandFloorGridForm } from './ExpandFloorGridForm'
import { CreateRoomForm } from './CreateRoomForm'
import type { CreateFloorGridRoomInput, FloorGridInput } from '../types/floor-grid.types'
import { mastersForRoom } from '../utils/floor-grid.utils'

interface FloorGridConfigurationModalProps {
  trays: Tray[]
  onClose: () => void
}

export function FloorGridConfigurationModal({ trays, onClose }: FloorGridConfigurationModalProps) {
  const [tab, setTab] = useState('room')
  const [floorForm] = Form.useForm<FloorGridInput>()
  const selectedRoomId = Form.useWatch<number | undefined>('room_id', { form: floorForm, preserve: true })
  const { data: query, saving, pendingFloorId, pendingFloorUpdate, pendingRoom, saveError, save, createRoom } = useFloorGridConfiguration(onClose)
  const retryFloor = pendingFloorId != null || pendingFloorUpdate != null
  const disabled = saving || retryFloor || pendingRoom != null
  const missingMaster = tab === 'create' && mastersForRoom(query.data?.masters ?? [], selectedRoomId).length === 0
  const formId = tab === 'room' ? 'create-floor-grid-room' : tab === 'create' ? 'create-floor-grid' : 'expand-floor-grid'

  const handleCreateRoom = async (input?: CreateFloorGridRoomInput) => {
    const created = await createRoom(input)
    if (!created) return
    floorForm.setFieldsValue({
      ...created.defaults,
      total_rows: 3, total_columns: 3,
    })
    setTab('create')
  }

  return <Modal open title="Cấu hình tầng & khay" width={680} onCancel={onClose}
    closable={!saving} mask={{ closable: !saving }} keyboard={!saving}
    footer={[
      <Button key="cancel" disabled={saving} onClick={onClose}>Đóng</Button>,
      <Button key="save" type="primary" loading={saving} disabled={query.isFetching || query.isError || !query.data || (pendingFloorId == null && missingMaster)}
        htmlType={retryFloor || pendingRoom != null ? 'button' : 'submit'}
        form={formId}
        onClick={retryFloor ? () => void save() : pendingRoom != null ? () => void handleCreateRoom() : undefined}>
        {pendingFloorId != null ? 'Thử sinh khay lại' : pendingFloorUpdate != null ? 'Thử cập nhật & sinh khay lại' : pendingRoom != null ? 'Tải lại phòng & Master' : tab === 'room' ? 'Tạo phòng & gán Master' : tab === 'create' ? 'Tạo tầng & sinh khay' : 'Lưu & sinh khay'}
      </Button>,
    ]}>
    {query.isFetching && <div style={{ padding: 24, textAlign: 'center' }}><Spin aria-label="Đang tải danh sách phòng, bộ điều khiển và tầng" /></div>}
    {query.isError && <Alert type="error" showIcon title="Không tải được dữ liệu cấu hình"
      description={getApiErrorMessage(query.error)} action={<Button onClick={() => void query.refetch()}>Thử lại</Button>} />}
    {saveError && <Alert type="error" showIcon title="Chưa hoàn tất cấu hình" description={saveError} style={{ marginBottom: 16 }} />}
    {query.data && !query.isError && <Tabs activeKey={tab} onChange={setTab} items={[
      { key: 'room', label: 'Thêm phòng & gán Master', disabled,
        children: tab === 'room' && <CreateRoomForm masters={query.data.masters} disabled={disabled} onSave={handleCreateRoom} /> },
      { key: 'create', label: 'Thêm tầng mới', disabled,
        children: tab === 'create' && <CreateFloorForm {...query.data} form={floorForm} disabled={disabled} onSave={input => save(input)} /> },
      { key: 'expand', label: 'Điều chỉnh kích thước lưới', disabled,
        children: tab === 'expand' && <ExpandFloorGridForm {...query.data} trays={trays} disabled={disabled} onSave={save} /> },
    ]} />}
  </Modal>
}
