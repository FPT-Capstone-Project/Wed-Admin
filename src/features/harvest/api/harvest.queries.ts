import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { harvestApi, type HarvestQuery } from './harvest.api'
import { useFallbackInterval } from '../../../shared/realtime/use-fallback-interval'
export function useHarvests(filters: HarvestQuery) {
  const refetchInterval = useFallbackInterval()
  return useQuery({ queryKey: ['harvests', 'list', filters], queryFn: () => harvestApi.list(filters), refetchInterval, placeholderData: keepPreviousData })
}
export function useHarvest(id: number) {
  const refetchInterval = useFallbackInterval()
  return useQuery({ queryKey: ['harvests', 'detail', id], queryFn: () => harvestApi.detail(id), refetchInterval })
}
