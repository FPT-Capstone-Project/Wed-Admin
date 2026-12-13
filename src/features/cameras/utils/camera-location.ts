import type { Camera } from '../../../types/camera.types'
import { formatRoomLabel } from '../../../shared/i18n/terms.ts'

export function cameraFloorLabel(camera: Camera): string {
  return camera.floorName?.trim() ||
    (camera.floorNumber != null ? `Tầng ${camera.floorNumber}` : camera.floorId != null ? `Tầng #${camera.floorId}` : 'Chưa gán tầng')
}

export function cameraRoomLabel(camera: Camera): string {
  if (camera.roomId == null && !camera.roomName?.trim()) return 'Chưa gán phòng'
  return formatRoomLabel(camera.roomName, camera.roomCode, camera.roomId)
}
