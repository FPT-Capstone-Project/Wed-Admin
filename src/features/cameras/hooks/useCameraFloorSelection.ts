import { create } from 'zustand'
import type { Camera } from '../../../types/camera.types'

export const DEFAULT_CAMERA_FLOOR = 'Tầng 1'

export function cameraFloorKey(camera: Pick<Camera, 'id' | 'cameraCode'>): string {
  return camera.id > 0 ? `id:${camera.id}` : `code:${camera.cameraCode.trim()}`
}

export function cameraFloorLabel(camera: Camera, selections: Record<string, string>): string {
  return selections[cameraFloorKey(camera)] ?? selections[`code:${camera.cameraCode.trim()}`] ??
    (camera.floorName?.trim() || DEFAULT_CAMERA_FLOOR)
}

// Temporary UI preferences survive refetches and tab changes for this app session.
export const useCameraFloorSelection = create<{
  selections: Record<string, string>
  selectFloor: (key: string, label: string) => void
}>((set) => ({
  selections: {},
  selectFloor: (key, label) => set(state => ({ selections: { ...state.selections, [key]: label } })),
}))
