import { apiClient } from '../../../shared/api/client'
import type { paths } from '../../../types/api-schema'

export interface TraySpawnConfig {
  config_id: string | number
  spawn_count_per_tray: number
  updated_at: string | null
}
export type TraySpawnConfigPayload = paths['/api/tray-spawn-config']['put']['requestBody']['content']['application/json']
export const traySpawnConfigApi = {
  async get() {
    return (await apiClient.get<{ data: TraySpawnConfig }>('/api/tray-spawn-config', { skipGlobalErrorToast: true })).data.data
  },
  async update(payload: TraySpawnConfigPayload) {
    return (await apiClient.put<{ data: TraySpawnConfig }>('/api/tray-spawn-config', payload, { skipGlobalErrorToast: true })).data.data
  },
}
