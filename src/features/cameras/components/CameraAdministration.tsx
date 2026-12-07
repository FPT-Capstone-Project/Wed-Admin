import { useState } from 'react'
import { App, Button, Flex, Form, Input, Modal, Select } from 'antd'
import { EditOutlined } from '@ant-design/icons'
import { useRegisterCamera, useUpdateCamera } from '../hooks/useCameras'
import { useCultivationRooms } from '../../rooms/hooks/useCultivation'
import { useFloorList } from '../../devices/hooks/useIoT'
import { CAMERA_STATUSES, type Camera, type CreateCameraRequest } from '../../../types/camera.types'
import { showApiError } from '../../../shared/api/error-mapper'
import { QueryFeedback } from '../../../shared/ui/QueryFeedback'
import { CAMERA_STATUS_DICTIONARY } from '../../../shared/i18n/status/camera'
import { selectOptions } from '../../../shared/i18n/status/registry'
import { ActionButton } from '../../../shared/ui'
import { cameraFloorKey, cameraFloorLabel, DEFAULT_CAMERA_FLOOR, useCameraFloorSelection } from '../hooks/useCameraFloorSelection'

type CameraFormValues = Omit<CreateCameraRequest, 'floorId'> & { floorLabel: string }

export function CameraFormModal({ camera, onClose }: { camera: Camera | null; onClose: () => void }) {
  const [form] = Form.useForm<CameraFormValues>()
  const selections = useCameraFloorSelection(state => state.selections)
  const selectFloor = useCameraFloorSelection(state => state.selectFloor)
  const initialFloor = camera ? cameraFloorLabel(camera, selections) : DEFAULT_CAMERA_FLOOR
  const selectedFloor = Form.useWatch('floorLabel', form) ?? initialFloor
  const rooms = useCultivationRooms()
  const roomId = Form.useWatch('roomId', { form, preserve: true }) ?? camera?.roomId
  const floors = useFloorList({ enabled: roomId != null })
  const roomFloors = floors.data?.filter(floor => floor.room_id === roomId)
  const floorOptions = [...new Set([
    DEFAULT_CAMERA_FLOOR,
    selectedFloor,
    ...(roomFloors?.map(floor => floor.floor_name?.trim() || `Tầng ${floor.floor_number}`) ?? []),
  ])].map(label => ({ value: label, label }))
  const changeFloor = (label: string) => {
    if (camera) selectFloor(cameraFloorKey(camera), label)
  }
  const submit = (values: CameraFormValues) => {
    const payload: CreateCameraRequest = {
      roomId: values.roomId,
      cameraCode: values.cameraCode.trim(),
      cameraName: values.cameraName.trim(),
      streamUrl: values.streamUrl?.trim() || null,
      status: values.status,
    }
    if (camera) {
      selectFloor(cameraFloorKey(camera), values.floorLabel)
      update.mutate({ id: camera.id, ...payload })
    } else {
      selectFloor(`code:${payload.cameraCode}`, values.floorLabel)
      create.mutate(payload, { onSuccess: (created) => {
        if (created) selectFloor(cameraFloorKey(created), values.floorLabel)
      } })
    }
  }
  const { message } = App.useApp()
  const options = { onSuccess: () => { void message.success('Đã lưu camera'); onClose() }, onError: (error: Error) => { showApiError(error, 'lưu camera', (text) => void message.error(text)) } }
  const create = useRegisterCamera(options)
  const update = useUpdateCamera(options)
  const pending = create.isPending || update.isPending
  return <Modal open title={camera ? 'Cập nhật Camera Imou' : 'Đăng ký Camera Imou'} onCancel={onClose} onOk={() => form.submit()} confirmLoading={pending} cancelButtonProps={{ disabled: pending }} closable={!pending} mask={{ closable: false }} okButtonProps={{ disabled: rooms.isLoading || rooms.isError }}>
    <QueryFeedback query={rooms} />
    <Form form={form} layout="vertical" initialValues={{ ...(camera ?? { status: 'ACTIVE' }), floorLabel: initialFloor }} onFinish={submit}>
      <Form.Item name="roomId" label="Phòng" rules={[{ required: true }]}><Select showSearch optionFilterProp="label" onChange={() => { form.setFieldValue('floorLabel', DEFAULT_CAMERA_FLOOR); changeFloor(DEFAULT_CAMERA_FLOOR) }} options={rooms.data?.map(room => ({ value: room.room_id, label: `${room.room_code} · ${room.room_name}` }))} /></Form.Item>
      <Form.Item name="floorLabel" label="Tầng" rules={[{ required: true }]}>
        <Select showSearch optionFilterProp="label" onChange={changeFloor} loading={floors.isLoading} options={floorOptions} />
      </Form.Item>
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
