import { Navigate, useParams, useSearchParams } from 'react-router-dom'
import { Skeleton } from 'antd'
import { useAdminCultivationSession } from '../../sessions/hooks/useAdminCultivationSessions'

export function LegacySessionRedirect() {
  const params = useParams()
  const [search] = useSearchParams()
  const raw = Number(params.sessionId ?? search.get('sessionId'))
  const id = Number.isSafeInteger(raw) && raw > 0 ? raw : null
  const query = useAdminCultivationSession(id, { enabled: id !== null })
  if (id && query.isLoading) return <Skeleton active />
  return <Navigate replace to={query.data?.order_id ? `/orders/${query.data.order_id}` : '/orders'} />
}
