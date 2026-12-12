import type { StatusPresentation } from '../../../shared/i18n/status/types'
import type { CultivationFloorMapping, IotMaster } from '../../../types/iot'

export function floorMasterState(master: IotMaster | undefined) {
  return { master, isOnline: master?.reportedStatus === 'online' }
}

/** Configuration alone does not prove that automatic misting is running. */
export function floorOperationStatus(
  floorStatus: CultivationFloorMapping['status'],
  masterOnline: boolean,
  autoStatus: string | null | undefined,
): StatusPresentation {
  if (floorStatus !== 'ACTIVE') return { tone: 'muted', label: 'Ngừng hoạt động' }
  if (!masterOnline) return { tone: 'danger', label: 'Mất kết nối' }
  if (autoStatus !== 'RUNNING') return { tone: 'muted', label: 'Đang tắt' }
  return { tone: 'ok', label: 'Đang hoạt động' }
}
