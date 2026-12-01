import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiClient } from '../../../shared/api/client'
import type { paths } from '../../../types/api-schema'

export type CaptureConfigRequest = paths['/api/automatic-captures/cameras/{cameraId}/config']['put']['requestBody']['content']['application/json']
export type CaptureTestRequest = paths['/api/automatic-captures/test']['post']['requestBody']['content']['application/json']
export type CaptureLogQuery = NonNullable<paths['/api/automatic-captures/logs']['get']['parameters']['query']>
// OpenAPI omits response bodies. DTOs below follow the existing backend controller/model.
export interface CaptureConfig {
  camera_id: number; camera_name: string; room_name: string; floor_number: number | null
  status: string; capture_times: string[] | null; is_enabled: boolean | null; timezone: string | null
}
export interface CaptureTray { tray_id: number; tray_code: string; tray_name: string; row_number: number | null; column_number: number | null; session_id: number }
export interface CaptureLog {
  log_id: number; camera_name: string; camera_id: number; scheduled_at: string; captured_at: string | null
  completed_at: string | null; status: NonNullable<CaptureLogQuery['status']>; image_url: string | null
  total_trays: number; success_trays: number; failed_trays: number; error_message: string | null
}
export interface CaptureTestResult {
  logId: number; successTrays: number; failedTrays: number; totalTrays: number; status: CaptureLog['status']
  trays: { trayId: number; inspectionId?: number; status: string }[]
}
const base = '/api/automatic-captures'
async function getData<T>(url: string): Promise<T> { return (await apiClient.get<{ data: T }>(url)).data.data }
export const automaticCaptureApi = {
  configs: () => getData<CaptureConfig[]>(`${base}/configs`),
  config: (id: number) => getData<CaptureConfig>(`${base}/cameras/${id}/config`),
  trays: (id: number) => getData<{ trays: CaptureTray[] }>(`${base}/cameras/${id}/trays`),
  log: (id: number) => getData<CaptureLog>(`${base}/logs/${id}`),
  logs: async (query: CaptureLogQuery) => (await apiClient.get<{ data: CaptureLog[]; pagination: { total: number } }>(`${base}/logs`, { params: query })).data,
  save: async (id: number, payload: CaptureConfigRequest) => (await apiClient.put<{ data: CaptureConfig }>(`${base}/cameras/${id}/config`, payload)).data.data,
  test: async (payload: CaptureTestRequest) => (await apiClient.post<{ data: CaptureTestResult }>(`${base}/test`, payload)).data.data,
}
export const captureKeys = {
  configs: ['automatic-captures', 'configs'] as const,
  config: (id: number) => ['automatic-captures', 'config', id] as const,
  logs: ['automatic-captures', 'logs'] as const,
}
export function useCaptureConfigs() { return useQuery({ queryKey: captureKeys.configs, queryFn: automaticCaptureApi.configs, enabled: true }) }
export function useCaptureConfig(id: number) { return useQuery({ queryKey: captureKeys.config(id), queryFn: () => automaticCaptureApi.config(id), enabled: id > 0 }) }
export function useCaptureTrays(id: number) { return useQuery({ queryKey: ['automatic-captures', 'trays', id], queryFn: () => automaticCaptureApi.trays(id), enabled: id > 0 }) }
export function useCaptureLog(id: number) { return useQuery({ queryKey: [...captureKeys.logs, 'detail', id], queryFn: () => automaticCaptureApi.log(id), enabled: id > 0 }) }
export function useCaptureLogs(query: CaptureLogQuery) { return useQuery({ queryKey: [...captureKeys.logs, query], queryFn: () => automaticCaptureApi.logs(query), enabled: true, placeholderData: keepPreviousData }) }
export function useSaveCaptureConfig() {
  const client = useQueryClient()
  return useMutation({ mutationFn: ({ id, payload }: { id: number; payload: CaptureConfigRequest }) => automaticCaptureApi.save(id, payload),
    onSuccess: async (_, { id }) => { await Promise.all([client.invalidateQueries({ queryKey: captureKeys.configs }), client.invalidateQueries({ queryKey: captureKeys.config(id) })]) },
  })
}
export function useTestCapture() {
  const client = useQueryClient()
  return useMutation({ mutationFn: automaticCaptureApi.test, onSettled: () => client.invalidateQueries({ queryKey: captureKeys.logs }) })
}
