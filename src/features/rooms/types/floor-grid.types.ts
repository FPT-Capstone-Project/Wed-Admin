import type { FloorStatus, IotMaster } from '../../../types/iot'
import type { paths } from '../../../types/api-schema'

export type CreateFloorGridRoomInput = paths['/api/iot/rooms']['post']['requestBody']['content']['application/json']
export type FloorGridCreateRequest = paths['/api/iot/floors']['post']['requestBody']['content']['application/json']
export type FloorGridUpdateRequest = paths['/api/iot/floors/{floorId}']['put']['requestBody']['content']['application/json']

// The response body is not typed in OpenAPI; these fields are documented on 201.
export interface CreatedFloorGridRoom {
  room_id: number
  room_code: string
  room_name: string
  masterId: string
}

export interface FloorGridInput extends FloorGridCreateRequest {
  master_id: number
  status: FloorStatus
  total_rows: number
  total_columns: number
}

// Support both the current camelCase DTO and legacy snake_case responses.
export interface FloorGridMaster extends IotMaster {
  cultivation_room_id?: number | null
  light_ssr_channel?: number | null
  lightSsrChannel?: number | null
}

export interface GenerateFloorTraysResult {
  floor_id: number
  total_rows: number
  total_columns: number
  created_count: number
  total: number
}
