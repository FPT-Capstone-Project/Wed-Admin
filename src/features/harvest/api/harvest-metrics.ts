import type { Harvest } from './harvest.api'
export type HarvestMetricRow = Pick<Harvest, 'total_weight_kg' | 'usable_weight_kg' | 'status' | 'harvest_request_status'>
export function calculateHarvestMetrics(rows: readonly HarvestMetricRow[]) {
  let totalWeightKg = 0
  let marketableWeightKg = 0
  let recordedCount = 0
  let pendingHandover = 0
  for (const row of rows) {
    if (row.status === 'COMPLETED' && ['PENDING', 'SCHEDULED', 'CONFIRMED'].includes(row.harvest_request_status ?? '')) pendingHandover += 1
    if (row.total_weight_kg == null || !Number.isFinite(Number(row.total_weight_kg))) continue
    recordedCount += 1
    totalWeightKg += Number(row.total_weight_kg)
    if (row.usable_weight_kg != null && Number.isFinite(Number(row.usable_weight_kg))) {
      marketableWeightKg += Number(row.usable_weight_kg)
    }
  }
  return {
    totalWeightKg: recordedCount || rows.length === 0 ? totalWeightKg : null,
    marketablePercent: totalWeightKg > 0 ? marketableWeightKg / totalWeightKg * 100 : null,
    pendingHandover,
  }
}
