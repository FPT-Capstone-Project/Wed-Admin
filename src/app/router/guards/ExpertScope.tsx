import type { ReactElement } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { resolveUserRole } from '../../../routes/access-policy'
import { useAuthStore } from '../../../features/auth/store/auth.store'

export function ExpertScope({ children }: { children: ReactElement }) {
  const user = useAuthStore(s => s.user)
  const location = useLocation()
  if (resolveUserRole(user) === 'EXPERT' && !['/knowledge-base', '/change-password'].includes(location.pathname)) return <Navigate to="/knowledge-base" replace />
  return children
}
