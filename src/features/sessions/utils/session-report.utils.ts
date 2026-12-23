import type { SessionDailyAveragesData, SessionEnvironmentRecord, SessionEnvironmentReport } from '../types/session-environment-history.types'
import { environmentRecordsToClimatePoints } from './session-environment-aggregation.utils'
import { resolveTimeRangeWindow, type SessionSensorTimeRange } from './session-sensor-aggregation.utils'

export const REPORT_FLOOR_LABEL = 'Gộp trung bình các tầng của đơn'

export function reportRecords(report: SessionEnvironmentReport | null | undefined): SessionEnvironmentRecord[] {
  return (report?.points ?? []).map(point => ({ ...point, session_id: report!.sessionId, floor_id: null }))
    .filter(point => Number.isFinite(Date.parse(point.period_start ?? '')))
    .sort((a, b) => Date.parse(b.period_start!) - Date.parse(a.period_start!))
}

export function filterReportRecords(records: SessionEnvironmentRecord[], range: SessionSensorTimeRange | 'session', anchor: number | null, now: Date) {
  if (range === 'session') return records
  const { start, end } = resolveTimeRangeWindow(range, now, anchor)
  return records.filter(record => {
    const time = Date.parse(record.period_start!)
    return time >= start && time < end
  })
}

export function reportClimatePoints(records: SessionEnvironmentRecord[]) {
  return environmentRecordsToClimatePoints(records).map(point => ({ ...point, floorLabels: [REPORT_FLOOR_LABEL] }))
}

/** Average valid 10-minute buckets per Vietnam calendar day, independently per metric. */
export function reportDailyAverages(sessionId: number, records: SessionEnvironmentRecord[]): SessionDailyAveragesData {
  const days = new Map<string, SessionEnvironmentRecord[]>()
  const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' })
  for (const record of records) {
    const day = dayFormat.format(new Date(record.period_start!))
    const group = days.get(day) ?? []
    group.push(record)
    days.set(day, group)
  }
  const average = (group: SessionEnvironmentRecord[], key: 'temperature_avg' | 'humidity_avg') => {
    const values = group.map(record => record[key]).filter((value): value is number => value != null)
    return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null
  }
  return {
    sessionId, timezone: 'Asia/Ho_Chi_Minh',
    points: [...days].sort(([a], [b]) => a.localeCompare(b)).map(([day, group]) => ({
      date: new Date(`${day}T00:00:00+07:00`).toISOString(),
      temperature_avg: average(group, 'temperature_avg'), humidity_avg: average(group, 'humidity_avg'), bucket_count: group.length,
    })),
  }
}
