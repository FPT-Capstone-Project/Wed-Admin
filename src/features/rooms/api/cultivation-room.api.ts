import { apiClient } from '../../../shared/api/client'
import { ensureArray, ensureObject } from '../../../shared/api/response-normalizer'
import type {
  CultivationRoom,
  CultivationRoomListQuery,
  CultivationRoomEditInput,
} from '../../../types/cultivation'
import type { components } from '../../../types/api-schema'

export const cultivationRoomApi = {
  async update(id: number, input: CultivationRoomEditInput): Promise<void> {
    const payload: components['schemas']['UpdateCultivationRoomRequest'] = {
      roomCode: input.room_code.trim(),
      roomName: input.room_name.trim(),
      description: input.description?.trim() || null,
      status: input.status,
    }
    await apiClient.put(`/api/cultivation-rooms/${id}`, payload)
  },

  async remove(id: number): Promise<void> {
    await apiClient.delete(`/api/cultivation-rooms/${id}`)
  },

  async list(query: CultivationRoomListQuery = {}): Promise<CultivationRoom[]> {
    const response = await apiClient.get<unknown>(
      '/api/cultivation-rooms',
      { params: query },
    )
    return ensureArray<CultivationRoom>(response.data)
  },

  async getById(id: number): Promise<CultivationRoom | null> {
    const response = await apiClient.get<unknown>(
      `/api/cultivation-rooms/${id}`,
    )
    return ensureObject<CultivationRoom>(response.data)
  },
}
