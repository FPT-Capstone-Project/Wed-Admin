import type { paths } from '../../types/api-schema'
import { apiClient } from '../../shared/api/client'
import { cleanQueryParams, unwrapListResponse } from '../../shared/api/list-response'

export type KnowledgeInput = paths['/api/knowledge-base']['post']['requestBody']['content']['application/json']
export type KnowledgeFilters = NonNullable<paths['/api/knowledge-base']['get']['parameters']['query']>
export type MatchInput = paths['/api/knowledge-base/match']['post']['requestBody']['content']['application/json']
export type MatchResponse = paths['/api/knowledge-base/match']['post']['responses'][200]['content']['application/json']
export type KnowledgeMatch = NonNullable<MatchResponse['data']>[number]
// PUT has requestBody?: never in the published schema. Keep the documented
// editable fields from POST until Swagger publishes the update request DTO.
export type KnowledgeUpdateInput = Partial<KnowledgeInput>
// Swagger currently leaves knowledge response DTOs as empty objects.
export interface Knowledge {
  knowledge_id: number; issue_type: string; problem_title: string; problem_description?: string | null
  keywords?: string[]; diagnosis?: string | null; solution: string; severity?: KnowledgeInput['severity'] | null
  approval_status: NonNullable<KnowledgeFilters['approvalStatus']>; is_active: boolean
}
export const knowledgeApi = {
  async list(filters: KnowledgeFilters, signal: AbortSignal) {
    return unwrapListResponse<Knowledge>((await apiClient.get('/api/knowledge-base', { params: cleanQueryParams(filters), signal })).data, filters)
  },
  async detail(id: number) { return (await apiClient.get<{ data: Knowledge }>(`/api/knowledge-base/${id}`)).data.data },
  async save(input: KnowledgeInput, id?: number) {
    if (id == null) return apiClient.post('/api/knowledge-base', input)
    const update: KnowledgeUpdateInput = input
    return apiClient.put(`/api/knowledge-base/${id}`, update)
  },
  async action(id: number, action: 'approve' | 'inactive') { return apiClient.patch(`/api/knowledge-base/${id}/${action}`) },
  async match(input: MatchInput): Promise<KnowledgeMatch[]> {
    const response = await apiClient.post<MatchResponse>('/api/knowledge-base/match', input)
    return response.data.data ?? []
  },
}
