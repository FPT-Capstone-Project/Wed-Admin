import type { DailyInspection } from '../../sessions/types/session-inspection.types'
import { SESSION_PROGRESS_STAGE_DICTIONARY } from '../../../shared/i18n/status/session'
import { resolveSessionProgress } from '../../sessions/utils/session-progress.utils'
import type { CultivationSession, SessionTray } from '../../sessions/types/session.types'
import type { FarmSession, SpawnInspection } from '../../farm/types/farm.types'
import {
  GROWTH_STAGE_META,
  type CultivationBatch,
  type CultivationPhoto,
  type GrowthStage,
  type SpawnHealthStatus,
} from '../types/cultivation.types'

/** Pure batch mapper shared by the API and regression tests. */
export interface BuildBatchesInput {
  sessions: CultivationSession[]
  farmSessions: FarmSession[]
  /** Lịch sử kiểm tra phôi, key theo `session_id`. */
  inspectionsBySessionId: Map<number, SpawnInspection[]>
  dailyInspectionsBySessionId?: Map<number, DailyInspection[]>
}

export interface BuiltBatches {
  batches: CultivationBatch[]
  /** Thống kê nhanh phục vụ KPI trên trang. */
  stats: {
    total: number
    byStage: Record<GrowthStage, number>
    totalPhotos: number
    totalInspections: number
    abnormalCount: number
  }
}

/**
 * Dựng danh sách mẻ canh tác từ dữ liệu thật.
 */
export function buildCultivationBatches(
  input: BuildBatchesInput,
): BuiltBatches {
  const farmBySessionId = new Map<number, FarmSession>()
  for (const farmSession of input.farmSessions) {
    farmBySessionId.set(farmSession.session_id, farmSession)
  }

  const batches: CultivationBatch[] = [...input.sessions].sort((a, b) => b.session_id - a.session_id).map((session) => {
    const farmSession = farmBySessionId.get(session.session_id)
    const inspections = input.inspectionsBySessionId.get(session.session_id) ?? []

    const stage = (session.status ?? 'PENDING') as GrowthStage

    /**
     * Tiến độ — **chỉ lấy từ Phiên canh tác** (`progress_percent` do Farm OP
     * cập nhật qua API của phiên).
     *
     * ⚠ Trước đây chỗ này hardcode theo giai đoạn (`CULTIVATING` → 70 %),
     *   còn trang "Phiên canh tác" dùng giá trị khác ⇒ cùng 1 phiên hiển thị
     *   2 con số khác nhau. Nay cả hai cùng đọc **cùng một nguồn**: trường
     *   `progress_percent` của phiên.
     */
    const progressPercent = resolveSessionProgress(
      session.progress_percent,
      session.status,
    )

    const photos = buildCultivationPhotos(inspections, input.dailyInspectionsBySessionId?.get(session.session_id) ?? [])

    return {
      id: session.session_id,
      batchCode: buildBatchCode(session),
      orderId: session.order_id ?? null,
      tenantName:
        session.customer_name ?? farmSession?.customer_name ?? 'Chưa xác định',
      packageName: session.package_name ?? farmSession?.package_name ?? '—',
      mushroomType:
        session.mushroom_name ?? farmSession?.mushroom_name ?? 'Chưa xác định',
      currentStage: stage,
      // Biological stage and percentage are resolved by the shared Farm OP reader.
      growthStage: session.current_stage ?? session.growth_status ?? null,
      harvestReady: session.harvest_ready === true || session.harvest_status === 'HARVEST_READY',
      progressPercent,
      startDate: session.start_date ?? farmSession?.start_date ?? null,
      estimatedHarvestDate: session.expected_harvest_date ?? null,
      endDate: session.end_date ?? farmSession?.end_date ?? null,
      trays: (session.trays ?? []).filter(tray => tray.status !== 'RELEASED').map(normalizeTray),
      spawnIssued: farmSession?.spawn_issued ?? null,
      spawnRemaining: farmSession?.spawn_remaining ?? null,
      trayCount: session.tray_count ?? farmSession?.tray_count ?? null,
      inspections,
      inspectionCount: inspections.length,
      healthStatus: resolveHealthStatus(inspections),
      photos,
      photoCount: photos.length,
    }
  })

  const byStage = Object.fromEntries(
    (Object.keys(GROWTH_STAGE_META) as GrowthStage[]).map((stage) => [
      stage,
      batches.filter((batch) => batch.currentStage === stage).length,
    ]),
  ) as Record<GrowthStage, number>

  return {
    batches,
    stats: {
      total: batches.length,
      byStage,
      totalPhotos: batches.reduce((sum, batch) => sum + batch.photoCount, 0),
      totalInspections: batches.reduce(
        (sum, batch) => sum + batch.inspectionCount,
        0,
      ),
      abnormalCount: batches.filter(
        (batch) => batch.healthStatus === 'ABNORMAL',
      ).length,
    },
  }
}

// ─── Helpers ─────────────────────────────────────────────────────────────

function buildBatchCode(session: CultivationSession): string {
  if (session.order_id) {
    return `MCMS-D${session.order_id}-S${session.session_id}`
  }
  return `SES-${session.session_id}`
}

function normalizeTray(tray: SessionTray) {
  return {
    trayId: tray.tray_id ?? null,
    code: tray.tray_code ?? `Khay ${tray.tray_id ?? '?'}`,
    name: tray.floor_name ?? (tray.floor_number != null ? `Tầng ${tray.floor_number}` : null) ?? tray.tray_name ?? tray.room_name ?? '—',
  }
}

/**
 * Sức khỏe phôi = kết luận của lần kiểm tra **gần nhất**.
 *
 * ⚠ Lịch sử kiểm tra được BE trả theo thứ tự mới nhất trước (đã xác nhận ở
 *   `features/farm/api/farm.api.ts`), nhưng để chắc chắn ta tự sắp xếp theo
 *   `checked_at` / `created_at`.
 */
function resolveHealthStatus(
  inspections: SpawnInspection[],
): SpawnHealthStatus {
  if (inspections.length === 0) return 'UNKNOWN'

  const sorted = [...inspections].sort((left, right) => {
    const leftTime = new Date(
      left.checked_at ?? left.created_at ?? 0,
    ).getTime()
    const rightTime = new Date(
      right.checked_at ?? right.created_at ?? 0,
    ).getTime()
    return rightTime - leftTime
  })

  const condition = sorted[0]?.condition
  if (condition === 'NORMAL' || condition === 'WARNING' || condition === 'ABNORMAL') {
    return condition
  }

  // BE không trả `condition` → suy ra từ số lượng bất thường.
  const abnormal = sorted[0]?.abnormal_quantity ?? 0
  const warning = sorted[0]?.warning_quantity ?? 0
  if (abnormal > 0) return 'ABNORMAL'
  if (warning > 0) return 'WARNING'
  return 'NORMAL'
}

/** One shared timeline for counts, card previews and the gallery. Unknown dates go last. */
export function buildCultivationPhotos(
  spawnInspections: SpawnInspection[],
  dailyInspections: DailyInspection[],
): CultivationPhoto[] {
  const photos: CultivationPhoto[] = []
  const timestamp = (...values: Array<string | null | undefined>): string | null =>
    values.find(value => value && Number.isFinite(Date.parse(value))) ?? null
  const append = (photo: CultivationPhoto) => {
    if (!photo.url.trim()) return
    const stageLabel = photo.growthStage
      ? SESSION_PROGRESS_STAGE_DICTIONARY[photo.growthStage]?.label
      : null
    photos.push({
      ...photo,
      url: photo.url.trim(),
      caption: [photo.caption, stageLabel, photo.trayCode].filter(Boolean).join(' · '),
    })
  }
  for (const inspection of spawnInspections) {
    (inspection.images ?? []).forEach((image, index) => append({
      id: `spawn-${inspection.inspection_id}-${image.image_id ?? index}`,
      source: 'spawn',
      url: image.secure_url?.trim() || image.url?.trim() || '',
      timestamp: timestamp(image.created_at, inspection.checked_at, inspection.created_at),
      caption: image.caption?.trim() || 'Kiểm tra phôi',
      growthStage: inspection.stage ?? null,
      trayCode: null,
    }))
  }
  for (const inspection of dailyInspections) {
    (inspection.images ?? []).forEach((image, index) => append({
      id: `daily-${inspection.inspection_id}-${image.image_id ?? index}`,
      source: 'daily',
      url: image.image_url ?? '',
      timestamp: timestamp(image.uploaded_at, inspection.inspection_date),
      caption: image.caption?.trim() || 'Kiểm tra khay',
      growthStage: inspection.growth_stage,
      trayCode: inspection.tray_code,
    }))
  }
  return photos.sort((left, right) => {
    const leftTime = left.timestamp ? Date.parse(left.timestamp) : -Infinity
    const rightTime = right.timestamp ? Date.parse(right.timestamp) : -Infinity
    return (rightTime - leftTime) || right.id.localeCompare(left.id)
  })
}
