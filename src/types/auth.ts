import { rolePermissionsFor, type Permission } from '../features/auth/permissions'

/**
 * Authentication DTOs — khớp 100% với Swagger schema.
 *
 * Auth backend dùng JWT (`bearerAuth`) và trả về User có snake_case.
 * Quy ước mapping trong codebase MCMS:
 *   - Giữ nguyên snake_case cho field do backend trả (vd: `user_id`).
 *   - Chuẩn hoá Role về UPPERCASE ('ADMIN' | 'OPERATOR' | 'CUSTOMER')
 *     để đồng bộ với `RoleGuard`.
 */

// ─── POST /api/auth/login ─────────────────────────────────────────────────

export interface LoginRequest {
  email: string
  password: string
}

/** User trả về bởi /api/auth/login (AuthResponse.user) — giữ snake_case. */
export interface BackendUser {
  role_name?: string
  user_id: number
  role_id: number
  email: string
  full_name: string
  phone: string | null
  address: string | null
  status: 'ACTIVE' | 'INACTIVE' | string
  created_at: string
  updated_at: string
}

/**
 * Wrapper response của POST /api/auth/login.
 *
 * ⚠ **2 shape** được chấp nhận (BE đang trong quá trình chuyển sang token
 *   rotation):
 *   - Shape mới (khớp `AuthResponse` trong `api-schema.d.ts`):
 *     `{ accessToken, refreshToken, tokenType, expiresIn }`.
 *   - Shape cũ: `{ token }` — JWT thuần (xem `Backend/src/services/auth.service.js`).
 *
 * → Dùng `accessToken ?? token` ở nơi đọc (xem `extractAccessToken` trong
 *   `shared/api/token-refresh.ts`).
 */
export interface LoginResponse {
  message: string
  /** Access token (shape mới). */
  accessToken?: string
  /** Refresh token (shape mới) — dùng để xoay vòng khi access token hết hạn. */
  refreshToken?: string
  /** Loại token (vd `'Bearer'`). */
  tokenType?: string
  /** Thời hạn access token (vd `'15m'`). */
  expiresIn?: string
  /** Access token (shape cũ). */
  token?: string
  user: BackendUser
}

// ─── POST /api/auth/refresh ───────────────────────────────────────────────

/** Body cho /api/auth/refresh. */
export interface RefreshRequest {
  refreshToken: string
  /** Tên thiết bị — BE dùng để quản lý "family" refresh token. */
  deviceName?: string
}

/**
 * Response của POST /api/auth/refresh.
 *
 * ⚠ BE **xoay vòng** ⇒ trả cả access token mới lẫn refresh token mới; refresh
 *   token cũ bị vô hiệu. Nếu BE không trả `refreshToken` thì phải **giữ lại**
 *   refresh token cũ (không xoá).
 */
export interface RefreshResponse {
  accessToken?: string
  refreshToken?: string
  tokenType?: string
  expiresIn?: string
  /** Shape cũ (fallback). */
  token?: string
  message?: string
}

// ─── GET /api/users/me ────────────────────────────────────────────────────

/** Response shape của /api/users/me — bọc User trong object. */
export interface MeResponse {
  user: BackendUser
}

// ─── Chuẩn hoá Role (cho store / RoleGuard) ───────────────────────────────

/**
 * Role mà UI dùng xuyên suốt. Đồng bộ với:
 *   - src/types/user.types.ts: USER_ROLES = ['ADMIN','OPERATOR','CUSTOMER']
 *   - src/routes/RoleGuard.tsx: normalizeRole() map theo cùng role_id
 *
 * Mapping role_id → role (ĐÃ VERIFY thực nghiệm với BE, 2026-10-22):
 *   - role_id === 1 → 'ADMIN'        (Quản trị viên)
 *   - role_id === 2 → 'OPERATOR'     (Vận hành trang trại — farm operator)
 *   - role_id === 3 → 'CUSTOMER'     (Khách thuê khay / user)
 *
 * Bằng chứng (BE `https://backend-75e1.onrender.com`):
 *   - `POST /api/rentals/admin/{id}/cancel` (chỉ Admin) → role_id 1 qua guard
 *     (400 "reason is required"), role_id 2 & 3 → 403.
 *   - `GET  /api/rentals/admin` (Admin + Farm Operator) → role_id 1, 2 → 200,
 *     role_id 3 → 403.
 *
 * ⚠ LƯU Ý: mô tả `roleId` trong Swagger schema `RegisterRequest` đang SAI
 * ("1 = Farm Operator, 2 = Admin") — đã báo BE sửa. Xem
 * `docs/backend-mock-gap-report.md` § "MISMATCH: role_id".
 *
 * Nếu backend sau này trả thẳng `role_name` thì chỉ cần đổi mapper.
 */
export type UserRole = 'ADMIN' | 'OPERATOR' | 'CUSTOMER' | 'EXPERT'

/** UI-friendly User — dùng trong auth.store, RoleGuard, layout. */
export interface User {
  id: number
  email: string
  fullName: string
  phone: string | null
  address: string | null
  role: UserRole
  roleId: number
  status: string
  /**
   * Quyền của tài khoản.
   *
   * ⚠ `GET /api/auth/me` **không** trả field này (chỉ `{ user: User }`), và
   * BE check quyền server-side qua bảng `role_permissions`. FE chỉ dùng để
   * ẩn/disable nút nhằm tránh gọi vào endpoint chắc chắn 403.
   * Giá trị được suy ra từ `roleId` — xem `features/auth/permissions.ts`.
   */
  permissions: Permission[]
}

export function backendRoleIdToUiRole(roleId: number): UserRole {
  switch (roleId) {
    case 1:
      return 'ADMIN'
    case 2:
      return 'OPERATOR'
    case 3:
    default:
      return 'CUSTOMER'
  }
}

export function backendUserToUiUser(backend: BackendUser): User {
  return {
    id: backend.user_id,
    email: backend.email,
    fullName: backend.full_name,
    phone: backend.phone,
    address: backend.address,
    roleId: backend.role_id,
    role: backend.role_name?.toLowerCase().includes('expert') ? 'EXPERT' : backendRoleIdToUiRole(backend.role_id),
    status: backend.status,
    permissions: [...rolePermissionsFor(backend.role_id)],
  }
}

// ─── Legacy types (FE cũ vẫn dùng cho LoginForm / AuthGuard) ─────────────

export interface LoginCredentials {
  email: string
  password: string
  rememberMe?: boolean
}

// ─── POST /api/auth/forgot-password + /api/auth/reset-password-otp ──────

/** Body cho /api/auth/forgot-password — chỉ cần email. */
export interface ForgotPasswordRequest {
  email: string
}

/** Body cho /api/auth/reset-password-otp. */
export interface ResetPasswordRequest {
  email: string
  otp: string
  new_password: string
}

// ─── POST /api/auth/request-change-password-otp ────────────────────────
// ─── PUT  /api/auth/change-password-otp ───────────────────────────────

/**
 * Body cho /api/auth/change-password-otp.
 *
 * Lưu ý: endpoint này KHÔNG cần `email` — user được xác định từ JWT
 * (`bearerAuth`), BE tự gửi OTP về email đăng ký của tài khoản đang đăng nhập.
 */
export interface ChangePasswordOtpRequest {
  otp: string
  new_password: string
}
