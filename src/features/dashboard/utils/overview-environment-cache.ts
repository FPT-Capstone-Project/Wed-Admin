import type { EnvironmentHistoryData } from '../../../types/environment-history'
import { isEnvironmentHistory } from './environment-history-snapshot.ts'

export const OVERVIEW_ENV_CACHE_KEY = 'mcms_overview_env_cache_v1'
export interface OverviewEnvironmentCache {
  cachedAt: number
  lastUpdated: number
  avgTemp: number | null
  tempRange: string
  avgHumidity: number | null
  humidityRange: string
  history: EnvironmentHistoryData
}
const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)
export function readOverviewEnvironmentCache(now = Date.now()): OverviewEnvironmentCache | undefined {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(OVERVIEW_ENV_CACHE_KEY) ?? 'null')
    if (!value || typeof value !== 'object') return
    const cache = value as Record<string, unknown>
    if (finite(cache.cachedAt) && cache.cachedAt > 0 && cache.cachedAt <= now
      && now - cache.cachedAt < 24 * 60 * 60 * 1000
      && finite(cache.lastUpdated) && cache.lastUpdated >= 0
      && (cache.avgTemp === null || finite(cache.avgTemp))
      && (cache.avgHumidity === null || finite(cache.avgHumidity))
      && typeof cache.tempRange === 'string' && typeof cache.humidityRange === 'string'
      && isEnvironmentHistory(cache.history)) return cache as unknown as OverviewEnvironmentCache
  } catch { /* Invalid JSON or unavailable storage must never block rendering. */ }
  return undefined
}
export function saveOverviewEnvironmentCache(cache: OverviewEnvironmentCache): void {
  try { localStorage.setItem(OVERVIEW_ENV_CACHE_KEY, JSON.stringify(cache)) } catch { /* Optional cache. */ }
}
