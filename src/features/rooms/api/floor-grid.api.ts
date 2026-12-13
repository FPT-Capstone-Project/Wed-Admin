import { apiClient } from '../../../shared/api/client'
import { ensureObject } from '../../../shared/api/response-normalizer'
import type { CreatedFloorGridRoom, CreateFloorGridRoomInput, FloorGridCreateRequest, FloorGridInput, FloorGridUpdateRequest, GenerateFloorTraysResult } from '../types/floor-grid.types'

export const floorGridApi = {
  // These bodyless DELETE routes are specified by the IoT management contract.
  async deleteRoom(roomId: number): Promise<void> {
    await apiClient.delete(`/api/iot/rooms/${roomId}`)
  },
  async deleteFloorTrays(floorId: number): Promise<void> {
    await apiClient.delete(`/api/iot/floors/${floorId}/trays`)
  },
  async resetFloorTrays(floorId: number): Promise<void> {
    await apiClient.delete(`/api/iot/floors/${floorId}/trays/reset`)
  },
  async deleteFloor(floorId: number): Promise<void> {
    await apiClient.delete(`/api/iot/floors/${floorId}`)
  },
  async createRoom(input: CreateFloorGridRoomInput): Promise<CreatedFloorGridRoom> {
    const payload: CreateFloorGridRoomInput = {
      masterId: input.masterId.trim(),
      room_name: input.room_name.trim(),
    }
    const response = await apiClient.post<unknown>('/api/iot/rooms', payload)
    const room = ensureObject<CreatedFloorGridRoom>(response.data)
    if (!room?.room_id || !Number.isSafeInteger(room.room_id) || room.room_id < 1) {
      throw new Error('Máy chủ chưa trả về mã định danh phòng vừa tạo. Vui lòng tải lại danh sách phòng để kiểm tra trước khi tạo lại.')
    }
    return room
  },
  async create(input: FloorGridInput): Promise<number> {
    const payload: FloorGridCreateRequest = {
      room_id: input.room_id, floor_number: input.floor_number, floor_name: input.floor_name.trim(),
      master_id: input.master_id, node_address: input.node_address, misting_ssr_channel: input.misting_ssr_channel,
      status: input.status, total_rows: input.total_rows, total_columns: input.total_columns,
    }
    const response = await apiClient.post<unknown>('/api/iot/floors', payload)
    const floor = ensureObject<{ floor_id?: number }>(response.data)
    if (!floor?.floor_id || !Number.isSafeInteger(floor.floor_id) || floor.floor_id < 1) {
      throw new Error('Máy chủ chưa trả về mã tầng vừa tạo. Hãy tải lại danh sách tầng và dùng tab mở rộng để sinh khay, tránh tạo tầng trùng.')
    }
    return floor.floor_id
  },
  async update(floorId: number, input: FloorGridUpdateRequest): Promise<void> {
    const payload: FloorGridUpdateRequest = {
      room_id: input.room_id, floor_number: input.floor_number, floor_name: input.floor_name.trim(),
      master_id: input.master_id, node_address: input.node_address, misting_ssr_channel: input.misting_ssr_channel,
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(input.total_rows !== undefined ? { total_rows: input.total_rows } : {}),
      ...(input.total_columns !== undefined ? { total_columns: input.total_columns } : {}),
    }
    await apiClient.put(`/api/iot/floors/${floorId}`, payload)
  },
  async generate(floorId: number): Promise<GenerateFloorTraysResult> {
    const response = await apiClient.post<unknown>(`/api/iot/floors/${floorId}/trays/generate`)
    const result = ensureObject<GenerateFloorTraysResult>(response.data)
    if (!result || !Number.isSafeInteger(result.created_count) || result.created_count < 0) {
      throw new Error('Chưa xác nhận được số khay đã sinh. Vui lòng thử sinh khay lại; các khay cũ được giữ nguyên.')
    }
    return result
  },
}
