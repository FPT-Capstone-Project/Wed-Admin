import { App } from 'antd'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { autoMistingApi, iotApi } from '../../devices/api/iot.api'
import { iotKeys } from '../../devices/hooks/useIoT'
import { extractApiError, getApiErrorMessage } from '../../../shared/api/error'
import { cultivationRoomApi } from '../api/cultivation-room.api'
import { floorGridApi } from '../api/floor-grid.api'
import { cultivationKeys } from './useCultivation'
import { ENVIRONMENT_HISTORY_KEY } from '../../dashboard/utils/environment-history-snapshot'
import type { CreatedFloorGridRoom, CreateFloorGridRoomInput, FloorGridInput } from '../types/floor-grid.types'
import { mastersForRoom, newFloorDefaults } from '../utils/floor-grid.utils'

export function useFloorGridConfiguration(onComplete: () => void) {
  const { message } = App.useApp()
  const client = useQueryClient()
  const [saving, setSaving] = useState(false)
  const [pendingFloorId, setPendingFloorId] = useState<number | null>(null)
  const [pendingFloorUpdate, setPendingFloorUpdate] = useState<{ floorId: number; input: FloorGridInput } | null>(null)
  const [pendingRoom, setPendingRoom] = useState<CreatedFloorGridRoom | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  const inFlight = useRef(false)
  const data = useQuery({
    queryKey: ['floor-grid-configuration'],
    queryFn: async () => {
      const [rooms, masters, floors] = await Promise.all([
        cultivationRoomApi.list(), iotApi.listMasters(), autoMistingApi.listFloors(),
      ])
      return { rooms, masters, floors }
    },
    staleTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: false,
    retry: false,
  })

  const refresh = async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: cultivationKeys.all }),
      client.invalidateQueries({ queryKey: iotKeys.floors() }),
      client.invalidateQueries({ queryKey: iotKeys.masters() }),
      client.invalidateQueries({ queryKey: ENVIRONMENT_HISTORY_KEY }),
      client.invalidateQueries({ queryKey: ['floor-grid-configuration'], refetchType: 'none' }),
    ])
  }

  const createRoom = async (input?: CreateFloorGridRoomInput) => {
    if (inFlight.current) return null
    inFlight.current = true
    setSaving(true)
    setSaveError(null)
    let room = pendingRoom
    try {
      if (!room) {
        if (!input) return null
        room = await floorGridApi.createRoom(input)
        setPendingRoom(room)
      }
      const createdRoom = room
      const [rooms, masters] = await Promise.all([cultivationRoomApi.list(), iotApi.listMasters()])
      if (!rooms.some(item => item.room_id === createdRoom.room_id) || !mastersForRoom(masters, createdRoom.room_id).length) {
        throw new Error('Danh sách phòng và Master chưa phản ánh kết quả vừa tạo. Vui lòng tải lại dữ liệu để tiếp tục.')
      }
      client.setQueryData(['floor-grid-configuration'], (current: typeof data.data) => current ? { ...current, rooms, masters } : current)
      client.setQueryData(iotKeys.masters(), masters)
      await client.invalidateQueries({ queryKey: cultivationKeys.all })
      const preferredMaster = masters.find(master => master.masterId === createdRoom.masterId)
      const defaults = newFloorDefaults(data.data?.floors ?? [], masters, room.room_id, preferredMaster?.id)
      setPendingRoom(null)
      void message.success(`Đã tạo phòng ${room.room_name} và gán Master ${room.masterId}.`)
      return { room, defaults }
    } catch (error) {
      const detail = extractApiError(error)
      setSaveError(room
        ? `Phòng và Master đã được lưu. Chưa hoàn tất tải lại dữ liệu: ${getApiErrorMessage(error)} Bấm “Tải lại phòng & Master” để tiếp tục, không cần tạo lại phòng.`
        : detail.status === 409
          ? 'Master đã được gán cho phòng khác hoặc mã phòng đã tồn tại. Vui lòng tải lại danh sách và chọn Master chưa gán.'
          : getApiErrorMessage(error, 'tạo phòng và gán Master'))
      return null
    } finally {
      inFlight.current = false
      setSaving(false)
    }
  }

  const save = async (input?: FloorGridInput, floorId?: number, reset = false) => {
    if (inFlight.current) return
    inFlight.current = true
    setSaving(true)
    setSaveError(null)
    let savedId = pendingFloorId
    let resetCompleted = pendingFloorUpdate != null
    let resetting = false
    try {
      if (savedId == null) {
        if (pendingFloorUpdate) {
          input = pendingFloorUpdate.input
          floorId = pendingFloorUpdate.floorId
        }
        if (!input) return
        if (floorId != null) {
          if (reset && !resetCompleted) {
            resetting = true
            await floorGridApi.resetFloorTrays(floorId)
            resetting = false
            resetCompleted = true
            setPendingFloorUpdate({ floorId, input })
          }
          await floorGridApi.update(floorId, input)
          savedId = floorId
        } else {
          savedId = await floorGridApi.create(input)
        }
        setPendingFloorId(savedId)
        setPendingFloorUpdate(null)
      }
      const result = await floorGridApi.generate(savedId)
      await refresh()
      void message.success(`Đã cấu hình tầng và sinh ${result.created_count} khay. Tổng cộng ${result.total} khay.`)
      onComplete()
    } catch (error) {
      const detail = extractApiError(error)
      const guidance = detail.status === 409
        ? resetting
          ? ' Không thể reset khi có khay đang thuê, lịch sử trồng hoặc dữ liệu tham chiếu. Cần tắt AUTO và chờ thiết bị xác nhận OFF. Máy chủ từ chối reset nên không xóa khay hay tọa độ.'
          : ' Kiểm tra trùng số tầng, địa chỉ cảm biến, kênh rơ-le; cần dừng AUTO tưới/quạt và chờ thiết bị tắt hoàn toàn trước khi thử lại.'
        : detail.status === 400
          ? ' Kiểm tra các trường bắt buộc, kích thước lưới và giới hạn tối đa 10.000 khay.'
          : ''
      const progress = savedId != null
        ? 'Tầng đã được lưu, nhưng chưa hoàn tất sinh khay. Bấm “Thử sinh khay lại” để tiếp tục. '
        : resetCompleted
          ? 'Đã reset khay và tọa độ, nhưng chưa cập nhật được kích thước tầng. Bấm “Thử cập nhật & sinh khay lại” để tiếp tục mà không reset lần nữa. '
          : ''
      setSaveError(`${progress}${getApiErrorMessage(error)}${guidance}`)
      // Refresh even after a partial success so closing the modal shows saved data.
      await refresh()
    } finally {
      inFlight.current = false
      setSaving(false)
    }
  }

  return { data, saving, pendingFloorId, pendingFloorUpdate, pendingRoom, saveError, save, createRoom }
}
