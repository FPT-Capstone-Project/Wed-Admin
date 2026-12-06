import { useState } from 'react'
import { App, Button, Flex, Form, Input, Modal, Select } from 'antd'
import { EditOutlined } from '@ant-design/icons'
import { useRegisterCamera, useUpdateCamera } from '../hooks/useCameras'
import { useCultivationRooms } from '../../rooms/hooks/useCultivation'
import { CAMERA_STATUSES, type Camera, type CreateCameraRequest } from '../../../types/camera.types'
import { showApiError } from '../../../shared/api/error-mapper'
import { QueryFeedback } from '../../../shared/ui/QueryFeedback'
import { CAMERA_STATUS_DICTIONARY } from '../../../shared/i18n/status/camera'
import { selectOptions } from '../../../shared/i18n/status/registry'
import { ActionButton } from '../../../shared/ui'

export function CameraFormModal({ camera, onClose }: { camera: Camera | null; onClose: () => void }) {
  const [form] = Form.useForm<CreateCameraRequest>()
  const rooms = useCultivationRooms()
  const { message } = App.useApp()
  const options = { onSuccess: () => { void message.success('Đã lưu camera'); onClose() }, onError: (error: Error) => { showApiError(error, 'lưu camera', (text) => void message.error(text)) } }
  const create = useRegisterCamera(options)
  const update = useUpdateCamera(options)
  const pending = create.isPending || update.isPending
  return <Modal open title={camera ? 'Cập nhật Camera Imou' : 'Đăng ký Camera Imou'} onCancel={onClose} onOk={() => form.submit()} confirmLoading={pending} cancelButtonProps={{ disabled: pending }} closable={!pending} mask={{ closable: false }} okButtonProps={{ disabled: rooms.isLoading || rooms.isError }}>
    <QueryFeedback query={rooms} />
    <Form form={form} layout="vertical" initialValues={camera ?? { status: 'ACTIVE' }} onFinish={values => { const payload = { ...values, cameraCode: values.cameraCode.trim(), cameraName: values.cameraName.trim(), streamUrl: values.streamUrl?.trim() || null }; if (camera) update.mutate({ id: camera.id, ...payload }); else create.mutate(payload) }}>
      <Form.Item name="roomId" label="Phòng" rules={[{ required: true }]}><Select showSearch optionFilterProp="label" options={rooms.data?.map(room => ({ value: room.room_id, label: `${room.room_code} · ${room.room_name}` }))} /></Form.Item>
      <Form.Item name="cameraCode" label="Imou Device ID" rules={[{ required: true, whitespace: true }]}><Input maxLength={100} /></Form.Item>
      <Form.Item name="cameraName" label="Tên camera" rules={[{ required: true, whitespace: true }]}><Input maxLength={255} /></Form.Item>
      <Form.Item name="streamUrl" label="Đường dẫn phát trực tiếp (tùy chọn)" rules={[{ validator: (_, value: string | undefined) => !value?.trim() || /^(https?|rtsp):\/\/\S+$/i.test(value.trim()) ? Promise.resolve() : Promise.reject(new Error('Nhập URL HTTP, HTTPS hoặc RTSP hợp lệ')) }]}><Input /></Form.Item>
      <Form.Item name="status" label="Trạng thái" rules={[{ required: true }]}><Select options={selectOptions(CAMERA_STATUS_DICTIONARY, CAMERA_STATUSES)} /></Form.Item>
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
