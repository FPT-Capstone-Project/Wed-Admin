import { App } from 'antd'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { CultivationRoomEditInput } from '../../../types/cultivation'
import type { CultivationFloorMapping } from '../../../types/iot'
import { extractApiError, getApiErrorMessage } from '../../../shared/api/error'
import { cultivationRoomApi } from '../api/cultivation-room.api'
import { floorGridApi } from '../api/floor-grid.api'
import { renamedFloorInput } from '../utils/floor-grid.utils'
import { cultivationKeys } from './useCultivation'
import { iotKeys } from '../../devices/hooks/useIoT'
import { cameraKeys } from '../../cameras/hooks/useCameras'
import { dashboardKeys } from '../../dashboard/hooks/useDashboardMetrics'

export type RoomManagementTarget =
  | { kind: 'edit-room'; roomId: number; label: string }
  | { kind: 'delete-room'; roomId: number; label: string }
  | { kind: 'rename-floor'; floorId: number; label: string }
  | { kind: 'delete-floor'; floorId: number; label: string }

type RoomManagementInput =
  | { kind: 'edit-room'; roomId: number; input: CultivationRoomEditInput }
  | { kind: 'delete-room'; roomId: number }
  | { kind: 'rename-floor'; floor: CultivationFloorMapping; name: string }
  | { kind: 'delete-floor'; floorId: number; hasTrays: boolean }

class PartialFloorDeletionError extends Error {
  constructor(cause: unknown) {
    super('Đã xóa khay trống nhưng chưa xóa được tầng.', { cause })
  }
}

export function roomManagementError(error: unknown, kind: RoomManagementTarget['kind']): string {
  if (error instanceof PartialFloorDeletionError) {
    return `${error.message} ${roomManagementError(error.cause, kind)}`
  }
  const detail = extractApiError(error)
  if (detail.status === 409 && kind === 'delete-room') {
    return 'Không thể xóa phòng vì vẫn còn dữ liệu liên kết (tầng hoặc camera). Vui lòng gỡ bỏ trước khi xóa.'
  }
  if (detail.status === 409 && kind === 'delete-floor') {
    return 'Không thể xóa tầng hoặc khay vì còn khay đang được thuê, lịch sử phiên trồng hoặc cấu hình ràng buộc. Vui lòng kiểm tra dữ liệu liên kết, tắt chế độ AUTO phun sương/quạt và chờ thiết bị tắt hoàn toàn trước khi thử lại.'
  }
  if (detail.status === 409 && kind === 'rename-floor') {
    return `${detail.message} Vui lòng tắt chế độ AUTO phun sương/quạt và chờ thiết bị tắt hoàn toàn trước khi lưu lại.`
  }
  if (detail.status === 409 && kind === 'edit-room') {
    return 'Thông tin phòng bị trùng hoặc xung đột. Vui lòng kiểm tra mã phòng và thử lại.'
  }
  return getApiErrorMessage(error)
}

export function useRoomManagement(onComplete: () => void) {
  const client = useQueryClient()
  const { message } = App.useApp()
  const refresh = async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: cultivationKeys.all }),
      client.invalidateQueries({ queryKey: iotKeys.floors() }),
      client.invalidateQueries({ queryKey: iotKeys.masters(), refetchType: 'all' }),
      client.invalidateQueries({ queryKey: cameraKeys.all }),
      client.invalidateQueries({ queryKey: dashboardKeys.all }),
      client.invalidateQueries({ queryKey: ['floor-grid-configuration'] }),
    ])
  }
  return useMutation({
    mutationFn: async (input: RoomManagementInput) => {
      switch (input.kind) {
        case 'edit-room':
          return cultivationRoomApi.update(input.roomId, input.input)
        case 'delete-room':
          return floorGridApi.deleteRoom(input.roomId)
        case 'delete-floor': {
          let traysDeleted = false
          try {
            if (input.hasTrays) {
              await floorGridApi.deleteFloorTrays(input.floorId)
              traysDeleted = true
            }
            await floorGridApi.deleteFloor(input.floorId)
          } catch (error) {
            if (traysDeleted) throw new PartialFloorDeletionError(error)
            throw error
          }
          return
        }
        case 'rename-floor':
          return floorGridApi.update(input.floor.floor_id, renamedFloorInput(input.floor, input.name))
      }
    },
    retry: false,
    onSuccess: async (_, input) => {
      await refresh()
      void message.success(input.kind === 'delete-room' ? 'Đã xóa phòng.'
        : input.kind === 'delete-floor' ? 'Đã xóa tầng.'
          : input.kind === 'rename-floor' ? 'Đã đổi tên tầng.' : 'Đã cập nhật thông tin phòng.')
      onComplete()
    },
    onError: async (_, input) => {
      if (input.kind === 'delete-floor' || input.kind === 'delete-room') await refresh()
    },
  })
}
