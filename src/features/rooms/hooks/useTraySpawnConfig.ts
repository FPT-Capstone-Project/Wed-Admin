import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { traySpawnConfigApi } from '../api/tray-spawn-config.api'

const queryKey = ['tray-spawn-config'] as const
export function useTraySpawnConfig(enabled = true) {
  return useQuery({ queryKey, queryFn: traySpawnConfigApi.get, enabled })
}
export function useUpdateTraySpawnConfig() {
  const client = useQueryClient()
  return useMutation({ mutationFn: traySpawnConfigApi.update, onSuccess: (data) => { client.setQueryData(queryKey, data) } })
}
