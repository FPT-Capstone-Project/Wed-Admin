import { type ReactNode, useEffect } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuthStore } from '../../../features/auth/store/auth.store'
import { resolveUserRole } from '../../../routes/access-policy'

interface AuthGuardProps {
  children: ReactNode
}

/**
 * Chặn truy cập khi chưa đăng nhập.
 *
 * - Nếu có token trong `localStorage` **hoặc** `sessionStorage` → thử
 *   `hydrate()` (gọi /api/users/me). Trong lúc hydrate, hiển thị fallback
 *   nhẹ để tránh flash redirect.
 * - Nếu KHÔNG có token ở cả hai → redirect thẳng về /login.
 *
 * ⚠ Nguồn token là `tokenStorage.getAccessToken()` — đã tự ưu tiên
 * `localStorage` rồi fallback `sessionStorage`. Vì vậy "Ghi nhớ đăng nhập"
 * quyết định vòng đời phiên, còn route guard vẫn hoạt động như nhau.
 */
export function AuthGuard({ children }: AuthGuardProps) {
  const location = useLocation()
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated)
  const accessToken = useAuthStore((state) => state.accessToken)
  const isHydrating = useAuthStore((state) => state.isHydrating)
  const hydrate = useAuthStore((state) => state.hydrate)
  const user = useAuthStore(state => state.user)
  const rejectWebAccess = useAuthStore(state => state.rejectWebAccess)
  const rejected = (isAuthenticated || user !== null) && resolveUserRole(user) !== 'ADMIN'

  useEffect(() => {
    if (rejected) {
      rejectWebAccess()
    } else if (accessToken && !isAuthenticated && !isHydrating) {
      void hydrate()
    }
  }, [accessToken, isAuthenticated, isHydrating, hydrate, rejected, rejectWebAccess])

  if (!accessToken || rejected) {
    return <Navigate to="/login" replace state={{ from: location }} />
  }

  if (!isAuthenticated) {
    // Đang re-validate session sau F5.
    return (
      <div
        role="status"
        aria-live="polite"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: '100%',
          minHeight: '60vh',
          color: '#64748b',
        }}
      >
        Đang xác thực phiên đăng nhập…
      </div>
    )
  }

  return children
}
