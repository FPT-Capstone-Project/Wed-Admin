import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { mushroomTypeApi } from '../../packages/api/mushroom-type.api'
import { cultivationProgressConfigApi as api } from '../api/cultivation-progress-config.api'
import type { ProgressConfigId, ProgressConfigPayload, ProgressConfigQuery, ProgressConfigChange } from '../types/cultivation-progress-config.types'

const key = ['cultivation-progress-configs'] as const
export function useSaveProgressConfigChanges() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async (changes: ProgressConfigChange[]) => {
      const results = await Promise.allSettled(changes.map(({ id, payload }) =>
        id === undefined ? api.create(payload) : api.update(id, payload)))
      return results.map((result, index) => ({ change: changes[index], result }))
    },
    onSuccess: () => { void client.invalidateQueries({ queryKey: key }) },
  })
}
export function useCultivationProgressConfigs(query: ProgressConfigQuery, enabled = true) {
  return useQuery({ queryKey: [...key, query], queryFn: () => api.list(query), enabled, placeholderData: keepPreviousData })
}
export function useProgressConfigMushroomTypes(enabled = true) {
  return useQuery({ queryKey: ['mushroom-types', 'progress-config-options'], queryFn: () => mushroomTypeApi.list(), enabled })
}
export function useProgressConfigMutations() {
  const client = useQueryClient()
  const onSuccess = () => client.invalidateQueries({ queryKey: key })
  const save = useMutation({ mutationFn: ({ id, payload }: { id?: ProgressConfigId; payload: ProgressConfigPayload }) =>
    id === undefined ? api.create(payload) : api.update(id, payload), onSuccess })
  const remove = useMutation({ mutationFn: api.remove, onSuccess })
  return { save, remove }
}
