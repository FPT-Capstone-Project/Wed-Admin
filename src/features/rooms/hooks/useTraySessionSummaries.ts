import { resolveSessionProgress } from '../../sessions/utils/session-progress.utils'
/** Tray summaries use the same complete admin session list and Farm OP mapper as Sessions. */
import { useMemo } from 'react'
import { useAllAdminCultivationSessions } from '../../sessions/hooks/useAdminCultivationSessions'
import { toCultivationSession } from '../../sessions/api/admin-session-mapper'
import { SESSION_MANAGE } from '../../auth/permissions'
import { useHasPermission } from '../../auth/hooks/usePermission'
import {
  CLOSED_SESSION_STATUSES,
  type CultivationSession,
  type CultivationSessionStatus,
} from '../../sessions/types/session.types'

/** Thông tin rút gọn của một phiên canh tác, gắn theo `tray_id`. */
export interface TraySessionSummary {
  /** Mã phiên canh tác. */
  sessionId: number
  /** Tên khách thuê. */
  customerName: string
  /** Recorded Farm OP percentage; null means unavailable. */
  progressPercent: number | null
  /** Rental start date, independent of biological progress. */
  startDate: string | null
  /** Ngày thu hoạch dự kiến (ISO). */
  expectedHarvestDate: string | null
  /** Loại nấm đang trồng. */
  mushroomName: string
  /** Trạng thái phiên. */
  status: CultivationSessionStatus
  /** Phiên đã được xác nhận sẵn sàng thu hoạch. */
  harvestDue: boolean
  session: CultivationSession
}

/** Map `tray_id` → tóm tắt phiên canh tác đang chạy. */
export type TraySessionSummaryMap = Map<number, TraySessionSummary>

export function useTraySessionSummaries(): TraySessionSummaryMap {
  const canViewSessions = useHasPermission(SESSION_MANAGE)

  const { data } = useAllAdminCultivationSessions(
    undefined,
    { enabled: canViewSessions, staleTime: 60_000 },
  )

  return useMemo(() => {
    const map: TraySessionSummaryMap = new Map()
    const items: CultivationSession[] = (data ?? []).map(toCultivationSession).sort((a, b) => b.session_id - a.session_id)

    for (const session of items) {
      if (CLOSED_SESSION_STATUSES.has(session.status)) continue

      for (const tray of session.trays) {
        if (tray.tray_id == null || tray.status === 'RELEASED') continue
        // Một khay chỉ có 1 phiên đang chạy — giữ phiên đầu tiên.
        if (map.has(tray.tray_id)) continue

        map.set(tray.tray_id, {
          sessionId: session.session_id,
          progressPercent: resolveSessionProgress(session.progress_percent, session.status, session.current_stage),
          customerName: session.customer_name ?? '—',
          startDate: session.start_date ?? null,
          expectedHarvestDate:
            session.end_date ?? null,
          mushroomName: session.mushroom_name ?? '—',
          status: session.status,
          harvestDue: session.harvest_ready === true || session.harvest_status === 'HARVEST_READY' || session.status === 'HARVEST_READY' || session.status === 'HARVESTING',
          session,
        })
      }
    }

    return map
  }, [data])
}
