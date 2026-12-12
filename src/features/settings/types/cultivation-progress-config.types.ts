import type { paths } from '../../../types/api-schema'

export type ProgressConfigId = string | number
export type ProgressConfigQuery = NonNullable<paths['/api/cultivation-progress-configs']['get']['parameters']['query']>
export type ProgressConfigPayload = paths['/api/cultivation-progress-configs']['post']['requestBody']['content']['application/json']
export interface CultivationProgressConfig {
  id: ProgressConfigId
  mushroom_type_id: number
  mushroom_name: string
  stage_code: string
  progress_percent: number
  is_active: boolean
  updated_at: string | null
}
// Explicit backend lifecycle order, independent of API row order and labels.
export const progressStageOrder = [
  'PENDING', 'SPAWN_PENDING', 'SPAWN_RESTING', 'MYCELIAL_DEVELOPMENT',
  'THERMAL_SHOCK', 'READY_FOR_CULTIVATION', 'CULTIVATING', 'FRUITING_INITIATION',
  'PINNING', 'YOUNG_FRUITING', 'MATURATION', 'HARVEST_READY', 'HARVESTING', 'COMPLETED',
] as const
export type ProgressStageCode = typeof progressStageOrder[number]
// Keep legacy codes readable, but exclude them from new configuration changes.
export const visibleProgressStages = progressStageOrder.filter(stage => stage !== 'MYCELIAL_DEVELOPMENT')
export type ProgressDrafts = Record<ProgressStageCode, { progressPercent: number | null }>
export interface ProgressConfigChange { id?: ProgressConfigId; payload: ProgressConfigPayload }
export function createProgressDrafts(records: CultivationProgressConfig[]): ProgressDrafts {
  return Object.fromEntries(progressStageOrder.map(stage => {
    const record = records.find(item => item.stage_code === stage)
    return [stage, { progressPercent: record?.progress_percent ?? null }]
  })) as ProgressDrafts
}
export function getProgressChanges(mushroomTypeId: number, records: CultivationProgressConfig[], drafts: ProgressDrafts): ProgressConfigChange[] {
  return visibleProgressStages.flatMap(stageCode => {
    const record = records.find(item => item.stage_code === stageCode)
    const draft = drafts[stageCode]
    if (draft?.progressPercent == null) return []
    if (record && record.progress_percent === draft.progressPercent) return []
    return [{ id: record?.id, payload: { mushroomTypeId, stageCode, progressPercent: draft.progressPercent, isActive: record?.is_active ?? true } }]
  })
}
export const progressStageLabels: Record<string, string> = {
  PENDING: 'Chờ xử lý', SPAWN_PENDING: 'Chờ chuẩn bị phôi', SPAWN_RESTING: 'Ủ tơ',
  MYCELIAL_DEVELOPMENT: 'Phát triển hệ sợi', THERMAL_SHOCK: 'Sốc nhiệt',
  READY_FOR_CULTIVATION: 'Sẵn sàng nuôi trồng', CULTIVATING: 'Đang nuôi trồng',
  FRUITING_INITIATION: 'Kích thích tạo quả thể', PINNING: 'Hình thành mầm nấm',
  YOUNG_FRUITING: 'Nấm non', MATURATION: 'Nấm trưởng thành', HARVEST_READY: 'Sẵn sàng thu hoạch',
  HARVESTING: 'Đang thu hoạch', COMPLETED: 'Hoàn thành',
}
export function formatConfigDate(value: string | null | undefined) {
  const date = value ? new Date(value) : null
  return date && Number.isFinite(date.getTime()) && date.getFullYear() > 1970
    ? date.toLocaleString('vi-VN') : 'Chưa có thông tin'
}
