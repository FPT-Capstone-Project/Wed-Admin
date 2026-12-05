export function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.min(100, Math.max(0, Math.round(value)))
}

/**
 * Format tiến độ đã ghi nhận — **không** tự suy ra giá trị khi thiếu dữ liệu.
 *
 * @param value `progress_percent` / `progress` của Phiên canh tác.
 */
export function formatSessionProgress(
  value: number | string | null | undefined,
): string {
  const parsed = resolveSessionProgress(value)
  return parsed === null ? '—' : `${parsed}%`
}

export const PROGRESS_PERCENT_BY_STAGE: Readonly<Record<string, number>> = Object.freeze({
  PENDING: 0, SPAWN_PENDING: 0, SPAWN_RESTING: 10, MYCELIAL_DEVELOPMENT: 10,
  THERMAL_SHOCK: 20, READY_FOR_CULTIVATION: 45, CULTIVATING: 55,
  FRUITING_INITIATION: 55, PINNING: 65, YOUNG_FRUITING: 75, MATURATION: 90,
  HARVEST_READY: 95, HARVESTING: 98, COMPLETED: 100,
})

/** Prefer the API percentage, falling back to the Farm OP stage. */
export function resolveSessionProgress(
  progressPercent: number | string | null | undefined,
  status?: string,
  stage?: string | null,
): number | null {
  if (progressPercent != null && String(progressPercent).trim()) {
    const parsed = Number(progressPercent)
    if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 100) return parsed
  }
  return PROGRESS_PERCENT_BY_STAGE[stage ?? status ?? ''] ?? null
}
