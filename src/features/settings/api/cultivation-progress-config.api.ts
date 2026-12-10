import { apiClient } from '../../../shared/api/client'
import type { CultivationProgressConfig, ProgressConfigId, ProgressConfigPayload, ProgressConfigQuery } from '../types/cultivation-progress-config.types'

const endpoint = '/api/cultivation-progress-configs'
export const cultivationProgressConfigApi = {
  async list(query: ProgressConfigQuery) {
    return (await apiClient.get<{ data: CultivationProgressConfig[] }>(endpoint, { params: query, skipGlobalErrorToast: true })).data.data
  },
  async create(payload: ProgressConfigPayload) {
    return (await apiClient.post<{ data: CultivationProgressConfig }>(endpoint, payload, { skipGlobalErrorToast: true })).data.data
  },
  async update(id: ProgressConfigId, payload: Partial<ProgressConfigPayload>) {
    return (await apiClient.put<{ data: CultivationProgressConfig }>(`${endpoint}/${encodeURIComponent(String(id))}`, payload, { skipGlobalErrorToast: true })).data.data
  },
  async remove(id: ProgressConfigId) {
    await apiClient.delete(`${endpoint}/${encodeURIComponent(String(id))}`, { skipGlobalErrorToast: true })
  },
}
