import { Alert, Button, Form, Input, Modal, Select, Spin, Typography } from 'antd'
import { useQuery } from '@tanstack/react-query'
import type { CultivationRoom, CultivationRoomEditInput } from '../../../types/cultivation'
import type { CultivationFloorMapping } from '../../../types/iot'
import { getApiErrorMessage } from '../../../shared/api/error'
import { autoMistingApi } from '../../devices/api/iot.api'
import { iotKeys } from '../../devices/hooks/useIoT'
import { useCultivationRoom, useCultivationTrays } from '../hooks/useCultivation'
import { roomManagementError, useRoomManagement, type RoomManagementTarget } from '../hooks/useRoomManagement'

interface RoomManagementModalProps {
  target: RoomManagementTarget
  onClose: () => void
}

function EditRoomForm({ room, disabled, onSave }: {
  room: CultivationRoom
  disabled: boolean
  onSave: (input: CultivationRoomEditInput) => void
}) {
  return <Form<CultivationRoomEditInput> id="edit-cultivation-room" layout="vertical" disabled={disabled}
    initialValues={{ room_code: room.room_code, room_name: room.room_name, description: room.description, status: room.status }} onFinish={onSave}>
    <Form.Item name="room_name" label="Tên phòng" rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập tên phòng.' }]}>
      <Input placeholder="Ví dụ: Phòng nuôi A" />
    </Form.Item>
    <Form.Item name="room_code" label="Mã phòng" rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập mã phòng.' }]}>
      <Input placeholder="Ví dụ: ROOM-A" />
    </Form.Item>
    <Form.Item name="description" label="Mô tả (không bắt buộc)">
      <Input.TextArea rows={3} />
    </Form.Item>
    <Form.Item name="status" label="Trạng thái" rules={[{ required: true, message: 'Vui lòng chọn trạng thái phòng.' }]}>
      <Select options={[
        { value: 'ACTIVE', label: 'Đang hoạt động' },
        { value: 'INACTIVE', label: 'Ngừng hoạt động' },
        { value: 'MAINTENANCE', label: 'Đang bảo trì' },
      ]} />
    </Form.Item>
  </Form>
}

function RenameFloorForm({ floor, disabled, onSave }: {
  floor: CultivationFloorMapping
  disabled: boolean
  onSave: (name: string) => void
}) {
  return <>
    <Alert type="warning" showIcon style={{ marginBottom: 16 }}
      title="Cần tắt chế độ AUTO phun sương/quạt của tầng và chờ thiết bị tắt hoàn toàn trước khi lưu." />
    <Form<{ floor_name: string }> id="rename-cultivation-floor" layout="vertical" disabled={disabled}
      initialValues={{ floor_name: floor.floor_name }} onFinish={values => onSave(values.floor_name)}>
      <Form.Item name="floor_name" label="Tên tầng mới" rules={[
        { required: true, whitespace: true, message: 'Vui lòng nhập tên tầng.' },
        { max: 200, message: 'Tên tầng tối đa 200 ký tự.' },
      ]}>
        <Input maxLength={200} placeholder="Ví dụ: Tầng nuôi nấm bào ngư" />
      </Form.Item>
    </Form>
  </>
}

export function RoomManagementModal({ target, onClose }: RoomManagementModalProps) {
  const mutation = useRoomManagement(onClose)
  const editingRoom = target.kind === 'edit-room'
  const renamingFloor = target.kind === 'rename-floor'
  const deletingRoom = target.kind === 'delete-room'
  const deletingFloor = target.kind === 'delete-floor'
  const deleting = deletingRoom || deletingFloor
  const roomQuery = useCultivationRoom(editingRoom ? target.roomId : null, {
    enabled: editingRoom, staleTime: 0, refetchOnMount: 'always', refetchOnWindowFocus: false,
  })
  const floorsQuery = useQuery({
    queryKey: iotKeys.floors(), queryFn: autoMistingApi.listFloors, enabled: renamingFloor || deleting,
    staleTime: 0, refetchOnMount: 'always', refetchOnWindowFocus: false,
  })
  const floor = renamingFloor || deletingFloor ? floorsQuery.data?.find(item => item.floor_id === target.floorId) : undefined
  const traysQuery = useCultivationTrays({ roomId: floor?.room_id }, {
    enabled: deletingFloor && floor != null, staleTime: 0, refetchOnMount: 'always', refetchOnWindowFocus: false,
  })
  const floorTrays = deletingFloor ? traysQuery.data?.filter(tray => tray.floor_id === target.floorId) ?? [] : []
  const roomHasFloors = deletingRoom && floorsQuery.data?.some(item => item.room_id === target.roomId)
  const loading = editingRoom ? roomQuery.isFetching : floorsQuery.isFetching || (deletingFloor && traysQuery.isFetching)
  const loadError = editingRoom ? roomQuery.error : floorsQuery.error ?? (deletingFloor ? traysQuery.error : null)
  const missingFloor = (renamingFloor || deletingFloor) && !loading && !loadError && !floor
  const invalidFloorStatus = renamingFloor && floor != null && floor.status !== 'ACTIVE' && floor.status !== 'INACTIVE'
  const canSave = !loading && !loadError && !missingFloor && !invalidFloorStatus && !roomHasFloors &&
    (!deletingFloor || traysQuery.isSuccess) &&
    (!editingRoom || roomQuery.data != null)

  const confirmDeletion = () => {
    if (!canSave || mutation.isPending) return
    if (deletingRoom) mutation.mutate({ kind: 'delete-room', roomId: target.roomId })
    else if (deletingFloor) mutation.mutate({ kind: 'delete-floor', floorId: target.floorId, hasTrays: floorTrays.length > 0 })
  }

  return <Modal open title={deletingRoom ? 'Xóa phòng' : deletingFloor ? 'Xóa tầng' : editingRoom ? 'Sửa phòng' : 'Đổi tên tầng'}
    width={renamingFloor ? 480 : 560} onCancel={onClose} closable={!mutation.isPending}
    mask={{ closable: !mutation.isPending }} keyboard={!mutation.isPending}
    footer={[
      <Button key="cancel" disabled={mutation.isPending} onClick={onClose}>Hủy</Button>,
      <Button key="save" type="primary" danger={deleting} loading={mutation.isPending} disabled={!canSave || mutation.isPending}
        htmlType={deleting ? 'button' : 'submit'} form={editingRoom ? 'edit-cultivation-room' : 'rename-cultivation-floor'}
        onClick={deleting ? confirmDeletion : undefined}>
        {deletingRoom ? 'Xóa phòng' : deletingFloor ? 'Xóa tầng' : 'Lưu thay đổi'}
      </Button>,
    ]}>
    <Typography.Paragraph>{target.label}</Typography.Paragraph>
    {loading && <div style={{ padding: 24, textAlign: 'center' }}><Spin aria-label="Đang tải dữ liệu hiện tại" /></div>}
    {loadError && <Alert type="error" showIcon title="Không tải được dữ liệu" description={getApiErrorMessage(loadError)}
      action={<Button onClick={() => {
        if (editingRoom) void roomQuery.refetch()
        else {
          void floorsQuery.refetch()
          if (deletingFloor && floor) void traysQuery.refetch()
        }
      }}>Thử lại</Button>} />}
    {missingFloor && <Alert type="error" showIcon title="Không tìm thấy tầng. Vui lòng đóng hộp thoại và tải lại danh sách." />}
    {invalidFloorStatus && <Alert type="error" showIcon title="Tầng thiếu trạng thái hợp lệ. Vui lòng tải lại dữ liệu trước khi đổi tên." />}
    {mutation.isError && <Alert type="error" showIcon style={{ marginBottom: 16 }} title="Không thể hoàn tất thao tác"
      description={roomManagementError(mutation.error, target.kind)} />}
    {deletingRoom && <Alert type="warning" showIcon title={`Bạn có chắc muốn xóa phòng “${target.label}”?`}
      description={roomHasFloors
        ? 'Phòng vẫn còn tầng. Vui lòng xóa từng tầng trước khi xóa phòng.'
        : 'Master và kênh đèn của phòng sẽ được tự động gỡ liên kết. Phòng phải không còn tầng hoặc camera gắn kèm để có thể xóa.'} />}
    {deletingFloor && <Alert type="warning" showIcon title={`Bạn có chắc muốn xóa tầng “${target.label}”?`}
      description="Hành động này sẽ xóa toàn bộ khay trống trên tầng rồi xóa tầng và không thể hoàn tác. Khay đang thuê, lịch sử phiên trồng hoặc cấu hình ràng buộc có thể ngăn việc xóa. Cần tắt AUTO phun sương/quạt và chờ thiết bị tắt hoàn toàn trước khi tiếp tục." />}
    {deletingFloor && !loading && !loadError && floor && <Typography.Paragraph style={{ marginTop: 12 }}>
      {floorTrays.length > 0 ? `${floorTrays.length} khay trên tầng sẽ được kiểm tra điều kiện để xóa trước khi xóa tầng.` : 'Tầng hiện chưa có khay; hệ thống sẽ xóa tầng trực tiếp.'}
    </Typography.Paragraph>}
    {editingRoom && !loading && !loadError && roomQuery.data && <EditRoomForm room={roomQuery.data}
      disabled={mutation.isPending} onSave={input => mutation.mutate({ kind: 'edit-room', roomId: target.roomId, input })} />}
    {renamingFloor && !loading && !loadError && floor && !invalidFloorStatus && <RenameFloorForm floor={floor}
      disabled={mutation.isPending} onSave={name => mutation.mutate({ kind: 'rename-floor', floor, name })} />}
  </Modal>
}
