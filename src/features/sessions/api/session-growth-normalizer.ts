export interface TrayGrowthStatus {
  trayId: number; trayCode: string | null; trayStatus: string | null; growthStatus: string | null; updated: boolean | null; lastInspectionAt: string | null
}
export interface SessionGrowthStatusData {
  sessionId: number | null; sessionStage: string | null
  synchronization: { isSynchronized: boolean | null; totalTrays: number | null; updatedTrays: number | null; matchingTrays: number | null }
  trays: TrayGrowthStatus[]
}
const record = (v: unknown): Record<string, unknown> => v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {}
const text = (v: unknown) => typeof v === 'string' && v.trim() ? v.trim() : null
const number = (v: unknown) => (typeof v === 'number' || typeof v === 'string' && v.trim() !== '') && Number.isSafeInteger(Number(v)) && Number(v) >= 0 ? Number(v) : null
const boolean = (v: unknown) => typeof v === 'boolean' ? v : null
export function normalizeSessionGrowthStatus(value: unknown): SessionGrowthStatusData {
  const envelope = record(value), r = record(envelope.data ?? envelope), sync = record(r.synchronization)
  return {
    sessionId: number(r.session_id ?? r.sessionId), sessionStage: text(r.session_stage ?? r.sessionStage),
    synchronization: { isSynchronized: boolean(sync.is_synchronized ?? sync.isSynchronized), totalTrays: number(sync.total_trays ?? sync.totalTrays), updatedTrays: number(sync.updated_trays ?? sync.updatedTrays), matchingTrays: number(sync.matching_trays ?? sync.matchingTrays) },
    trays: (Array.isArray(r.trays) ? r.trays : []).map(value => {
      const t = record(value)
      return { trayId: number(t.tray_id ?? t.trayId) ?? 0, trayCode: text(t.tray_code ?? t.trayCode), trayStatus: text(t.tray_status ?? t.trayStatus), growthStatus: text(t.growth_status ?? t.growthStatus), updated: boolean(t.updated), lastInspectionAt: text(t.last_inspection_at ?? t.lastInspectionAt) }
    }).filter(t => t.trayId > 0),
  }
}
