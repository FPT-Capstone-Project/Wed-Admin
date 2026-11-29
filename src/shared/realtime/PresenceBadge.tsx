import { useAuthStore } from '../../features/auth/store/auth.store'
import { StatusBadge } from '../ui'
import { useRealtimeState } from './realtime-state'

export function PresenceBadge({ userId }: { userId: number }) {
  const admin = useAuthStore(state => state.user?.roleId === 1)
  const ready = useRealtimeState(state => state.presenceReady && state.connected)
  const online = useRealtimeState(state => state.onlineUserIds.has(userId))
  if (!admin) return null
  return <StatusBadge tone={!ready ? 'muted' : online ? 'ok' : 'muted'} label={!ready ? 'Chưa xác định' : online ? 'Trực tuyến' : 'Ngoại tuyến'} />
}
