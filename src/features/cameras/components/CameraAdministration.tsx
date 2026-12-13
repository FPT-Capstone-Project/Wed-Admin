import { useState } from 'react'
import { App, Button, Flex, Form, Input, Modal, Select } from 'antd'
import { EditOutlined } from '@ant-design/icons'
import { useRegisterCamera, useUpdateCamera } from '../hooks/useCameras'
import { useCultivationRooms } from '../../rooms/hooks/useCultivation'
import { useFloorList } from '../../devices/hooks/useIoT'
import { type Camera, type CreateCameraRequest } from '../../../types/camera.types'
import { showApiError } from '../../../shared/api/error-mapper'
import { QueryFeedback } from '../../../shared/ui/QueryFeedback'
import { ActionButton } from '../../../shared/ui'
import { formatRoomLabel } from '../../../shared/i18n/terms'

type CameraFormValues = CreateCameraRequest

export function CameraFormModal({ camera, onClose }: { camera: Camera | null; onClose: () => void }) {
  const [form] = Form.useForm<CameraFormValues>()
  const rooms = useCultivationRooms()
  const roomId = Form.useWatch<number | undefined>('roomId', { form, preserve: true }) ?? camera?.roomId
  const floors = useFloorList({ enabled: roomId != null })
  const roomFloors = floors.data?.filter(floor => floor.room_id === roomId)
  const floorOptions = roomFloors?.map(floor => ({
    value: floor.floor_id,
    label: floor.floor_name?.trim() || `Tầng ${floor.floor_number}`,
  }))
  const submit = (values: CameraFormValues) => {
    const payload: CreateCameraRequest = {
      roomId: values.roomId,
      floorId: values.floorId ?? null,
      cameraCode: values.cameraCode.trim(),
      cameraName: values.cameraName.trim(),
      streamUrl: values.streamUrl?.trim() || null,
      status: values.status,
    }
    if (camera) update.mutate({ id: camera.id, ...payload })
    else create.mutate(payload)
  }
  const { message } = App.useApp()
  const options = { onSuccess: () => { void message.success('Đã lưu camera'); onClose() }, onError: (error: Error) => { showApiError(error, 'lưu camera', (text) => void message.error(text)) } }
  const create = useRegisterCamera(options)
  const update = useUpdateCamera(options)
  const pending = create.isPending || update.isPending
  return <Modal open title={camera ? 'Cập nhật Camera Imou' : 'Đăng ký Camera Imou'} onCancel={onClose} onOk={() => form.submit()} confirmLoading={pending} cancelButtonProps={{ disabled: pending }} closable={!pending} mask={{ closable: false }} okButtonProps={{ disabled: rooms.isLoading || rooms.isError || floors.isLoading || floors.isError }}>
    <QueryFeedback query={rooms} />
    {roomId != null && <QueryFeedback query={floors} />}
    <Form form={form} layout="vertical" disabled={pending} initialValues={{ ...camera, status: camera?.configuredStatus ?? (camera?.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE'), floorId: camera?.floorId ?? null }} onFinish={submit}>
      <Form.Item name="roomId" label="Phòng" rules={[{ required: true }]}><Select showSearch optionFilterProp="label" onChange={() => form.setFieldValue('floorId', null)} options={rooms.data?.map(room => ({ value: room.room_id, label: formatRoomLabel(room.room_name, null, room.room_id) }))} /></Form.Item>
      <Form.Item name="floorId" label="Tầng" extra="Chỉ hiển thị tầng thuộc phòng đã chọn. Xóa lựa chọn để gỡ camera khỏi tầng."
        rules={[{ validator: (_, value: number | null | undefined) => value == null || roomFloors?.some(floor => floor.floor_id === value)
          ? Promise.resolve() : Promise.reject(new Error('Vui lòng chọn tầng thuộc phòng hiện tại hoặc xóa lựa chọn.')) }]}>
        <Select allowClear showSearch optionFilterProp="label" placeholder={roomId == null ? 'Chọn phòng trước' : 'Chọn tầng hoặc để trống cho camera toàn phòng'} disabled={roomId == null || floors.isError} loading={floors.isLoading} options={floorOptions} />
      </Form.Item>
      <Form.Item name="cameraCode" label="Imou Device ID" rules={[{ required: true, whitespace: true }]}><Input maxLength={100} /></Form.Item>
      <Form.Item name="cameraName" label="Tên camera" rules={[{ required: true, whitespace: true }]}><Input maxLength={150} /></Form.Item>
      <Form.Item name="streamUrl" label="Đường dẫn phát trực tiếp (tùy chọn)" rules={[{ validator: (_, value: string | undefined) => !value?.trim() || /^(https?|rtsp):\/\/\S+$/i.test(value.trim()) ? Promise.resolve() : Promise.reject(new Error('Nhập URL HTTP, HTTPS hoặc RTSP hợp lệ')) }]}><Input /></Form.Item>
      <Form.Item name="status" label="Trạng thái" rules={[{ required: true }]}><Select options={[{ value: 'ACTIVE', label: 'Kích hoạt' }, { value: 'INACTIVE', label: 'Ngừng' }]} /></Form.Item>
    </Form>
  </Modal>
}
export function CameraRowActions({ camera }: { camera: Camera }) {
  const [editing, setEditing] = useState(false)
  /*
   * ⚠ Nút **icon-only** (đồng bộ bảng Accounts / Orders / Devices) ⇒ cột
   *   "Hành động" chỉ cần ~70px thay vì 150px ⇒ bảng camera vừa khít
   *   1 màn hình laptop 1280–1536px, không còn thanh cuộn ngang.
   */
  return <Flex gap={4}>
    <ActionButton
      icon={<EditOutlined />}
      label={`Sửa ${camera.cameraName || camera.cameraCode || 'camera'}`}
      description="Mở form cập nhật camera"
      variant="text"
      hideLabel
      onClick={() => setEditing(true)}
    />
    {editing && <CameraFormModal camera={camera} onClose={() => setEditing(false)} />}
  </Flex>
}
export function CameraRegistrationButton() {
  const [open, setOpen] = useState(false)
  return <><Button type="primary" onClick={() => setOpen(true)}>+ Đăng ký Camera</Button>{open && <CameraFormModal camera={null} onClose={() => setOpen(false)} />}</>
}
