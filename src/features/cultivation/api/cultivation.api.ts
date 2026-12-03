import { fetchSessionDailyInspections } from '../../sessions/api/session-inspection.api'
import type { DailyInspection } from '../../sessions/types/session-inspection.types'
import { fetchOptionalRecord } from '../../../shared/api/safe-fetch'
import { farmApi } from '../../farm/api/farm.api'
import { fetchAllAdminCultivationSessionsDetailed } from '../../sessions/api/admin-session.api'
import { toCultivationSession } from '../../sessions/api/admin-session-mapper'
import type { FarmSession, SpawnInspection } from '../../farm/types/farm.types'
import { buildCultivationBatches, type BuiltBatches } from '../utils/cultivation-batches.utils'
export { buildCultivationBatches } from '../utils/cultivation-batches.utils'
export type { BuildBatchesInput, BuiltBatches } from '../utils/cultivation-batches.utils'

/** Load every admin session page, with explicit tray assignments and Farm OP progress. */
export async function fetchCultivationBatches(): Promise<BuiltBatches> {
  // Match Sessions: the farm endpoint excludes unpaid orders and omits trays.
  const result = await fetchAllAdminCultivationSessionsDetailed({ pageSize: 100 })
  if (!result.complete) throw new Error('Danh sách đơn canh tác chưa được tải đủ')
  const sessions = result.items.map(toCultivationSession)
  const farmSessions: FarmSession[] = sessions

  // Chỉ lấy lịch sử kiểm tra phôi của các phiên đang có trong danh sách.
  const inspectionsBySessionId = new Map<number, SpawnInspection[]>()
  const dailyInspectionsBySessionId = new Map<number, DailyInspection[]>()
  // Two sessions at a time; both history sources load in parallel per session.
  // The shared daily reader caps pagination at 20 pages (100 records each).
  let nextSession = 0
  await Promise.all(Array.from({ length: Math.min(2, sessions.length) }, async () => {
    while (nextSession < sessions.length) {
      const session = sessions[nextSession++]!
      const [history, daily] = await Promise.all([
        fetchOptionalRecord(() => farmApi.getSpawnInspections(session.session_id)),
        fetchOptionalRecord(() => fetchSessionDailyInspections(session.session_id, { pageSize: 100 })),
      ])
      if (history) inspectionsBySessionId.set(session.session_id, history.inspections ?? [])
      if (daily) {
        if (daily.inspections.length < daily.pagination.total) {
          throw new Error('Lịch sử kiểm tra khay chưa được tải đủ (vượt giới hạn tải lịch sử).')
        }
        dailyInspectionsBySessionId.set(session.session_id, daily.inspections)
      }
    }
  }))

  return buildCultivationBatches({
    sessions,
    farmSessions,
    inspectionsBySessionId,
    dailyInspectionsBySessionId,
  })
}

