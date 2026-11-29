import type { QueryClient } from '@tanstack/react-query'

/** History keeps its five-minute lifecycle; connection must not replace its pending snapshot. */
export function reconcileConnection(client: QueryClient) {
  return client.invalidateQueries({
    refetchType: 'active',
    predicate: query => !(query.queryKey[0] === 'dashboard' && query.queryKey[1] === 'environment-history'),
  }, { cancelRefetch: false })
}
