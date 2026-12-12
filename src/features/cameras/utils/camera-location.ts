import type { Camera } from '../../../types/camera.types'

export function cameraFloorLabel(camera: Camera): string {
  return camera.floorName?.trim() ||
    (camera.floorNumber != null ? `Tầng ${camera.floorNumber}` : 'Chưa gán tầng')
}

export function cameraRoomLabel(camera: Camera): string {
  return camera.roomName?.trim() || camera.roomCode?.trim() ||
    (camera.roomId != null ? `Phòng #${camera.roomId}` : 'Chưa gán phòng')
}
