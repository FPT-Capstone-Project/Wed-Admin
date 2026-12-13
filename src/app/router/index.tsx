import { LegacySessionRedirect } from '../../features/orders/components/LegacySessionRedirect'
import { ADMIN_AND_EXPERT, WEB_ROLES } from '../../routes/access-policy'
import { ExpertScope } from './guards/ExpertScope'
import { KnowledgeBasePage } from './lazy-pages'
import { Suspense, type ReactElement } from 'react'
import { Navigate, createBrowserRouter } from 'react-router-dom'
import { LoginPage } from '../../features/auth/pages/LoginPage'
import { AdminLayout } from '../layouts/AdminLayout'
import { AuthGuard } from './guards/AuthGuard'
import { RoleGuard } from '../../routes/RoleGuard'
import {
  ADMIN_AND_OPERATOR,
  ADMIN_ONLY,
} from '../../routes/access-policy'
import { PageFallback } from './PageFallback'
import { AppErrorBoundary } from '../../shared/ui/AppErrorBoundary'
import {
  IssueManagementPage,
  SpawnInventoryPage,
  HarvestManagementPage,
  HarvestRequestManagementPage,
  AlertCenterPage,
  CameraOverviewPage,
  ChangePasswordPage,
  CultivationManagementPage,
  DashboardPage,
  DeviceManagementPage,
  ForgotPasswordPage,
  OrderManagementPage,
  PackageManagementPage,
  ReportsAnalyticsPage,
  ReportsErrorBoundary,
  RoomListPage,
  SettingsPage,
  StyleGuidePage,
  UnauthorizedPage,
  UserManagementPage,
} from './lazy-pages'

/** Bọc một element với Suspense fallback (full-screen PageFallback). */
function withSuspense(node: ReactElement) {
  return (
    <AppErrorBoundary>
      <Suspense fallback={<PageFallback />}>{node}</Suspense>
    </AppErrorBoundary>
  )
}

export const router = createBrowserRouter([
  {
    path: '/login',
    element: withSuspense(<LoginPage />),
  },
  {
    path: '/forgot-password',
    element: withSuspense(<ForgotPasswordPage />),
  },
  {
    path: '/',
    element: (
      <AuthGuard>
        {/*
          ⚠ Route CHA phải cho phép CẢ ADMIN lẫn OPERATOR.
          Trước đây route cha chỉ mở `['ADMIN']` ⇒ Farm Operator bị chặn
          ngay ở cổng vào dù các route con (devices,
          sessions) đã cho phép OPERATOR ⇒ không bao giờ tới được.
          → Route con tự quyết định quyền (xem `RoleGuard` bên dưới).
        */}
        <RoleGuard
          allowedRoles={WEB_ROLES}
          unauthorizedBehavior="inline"
        >
          <ExpertScope><AdminLayout /></ExpertScope>
        </RoleGuard>
      </AuthGuard>
    ),
    children: [
      { path: 'knowledge-base', element: <RoleGuard allowedRoles={ADMIN_AND_EXPERT}>{withSuspense(<KnowledgeBasePage />)}</RoleGuard> },
      {
        path: 'inventory',
        element: <RoleGuard allowedRoles={ADMIN_AND_OPERATOR}>{withSuspense(<SpawnInventoryPage />)}</RoleGuard>,
      },
      // ── ADMIN ONLY ────────────────────────────────────────────────────
      // Quản lý sự cố & bệnh hại (gán chuyên gia, đóng hồ sơ) — chỉ Admin.
      {
        path: 'issues',
        element: (
          <RoleGuard allowedRoles={ADMIN_ONLY}>
            {withSuspense(<IssueManagementPage />)}
          </RoleGuard>
        ),
      },
      // Quản lý thu hoạch — chỉ Admin.
      {
        path: 'harvests',
        element: (
          <RoleGuard allowedRoles={ADMIN_ONLY}>
            {withSuspense(<HarvestManagementPage />)}
          </RoleGuard>
        ),
      },
      /*
       * **Yêu cầu nhận nấm** (WF-04) — `GET /api/harvest-requests/admin`.
       *
       * ⚠ BE yêu cầu role Admin (1) **hoặc** Farm Operator (2) ⇒ route cho
       *   phép cả hai (Farm Operator cần xem lịch hẹn khách đến nhận nấm).
       */
      {
        path: 'harvest-requests',
        element: (
          <RoleGuard allowedRoles={ADMIN_AND_OPERATOR}>
            {withSuspense(<HarvestRequestManagementPage />)}
          </RoleGuard>
        ),
      },
      // Quản lý tài khoản & phân quyền — chỉ Admin.
      {
        path: 'users',
        element: (
          <RoleGuard allowedRoles={ADMIN_ONLY}>
            {withSuspense(<UserManagementPage />)}
          </RoleGuard>
        ),
      },
      // Cài đặt hệ thống / hồ sơ vi khí hậu — chỉ Admin.
      {
        path: 'settings',
        element: (
          <RoleGuard allowedRoles={ADMIN_ONLY}>
            {withSuspense(<SettingsPage />)}
          </RoleGuard>
        ),
      },
      // Danh sách camera: BE `GET /api/cameras` yêu cầu `authorizeRoles(1)`
      // ⇒ OPERATOR sẽ nhận 403 từ BE ⇒ chặn sớm ở FE.
      {
        path: 'camera',
        element: (
          <RoleGuard allowedRoles={ADMIN_ONLY}>
            {withSuspense(<CameraOverviewPage />)}
          </RoleGuard>
        ),
      },
      // ── ADMIN + OPERATOR ─────────────────────────────────────────────
      {
        index: true,
        element: withSuspense(<DashboardPage />),
      },
      {
        path: 'dashboard',
        element: withSuspense(<DashboardPage />),
      },
      {
        path: 'rooms',
        element: withSuspense(<RoomListPage />),
      },
      {
        path: 'rooms/:id',
        element: withSuspense(<RoomListPage />),
      },
      {
        path: 'trays',
        element: <Navigate to="/rooms" replace />,
      },
      {
        path: 'devices',
        element: (
          <RoleGuard allowedRoles={ADMIN_AND_OPERATOR}>
            {withSuspense(<DeviceManagementPage />)}
          </RoleGuard>
        ),
      },
      {
        path: 'packages',
        element: withSuspense(<PackageManagementPage />),
      },
      {
        path: 'orders/:id?',
        element: withSuspense(<OrderManagementPage />),
      },
      {
        // Phiên canh tác: BE yêu cầu role_id 1 (Admin) hoặc 2 (Farm Operator).
        // Customer không được truy cập — RoleGuard chặn trước khi gọi API.
        path: 'sessions/:sessionId?',
        element: (
          <RoleGuard allowedRoles={ADMIN_AND_OPERATOR}>
            <LegacySessionRedirect />
          </RoleGuard>
        ),
      },
      {
        // Redirect cũ: `/rentals` → `/sessions` (đổi tên luồng "vụ thuê" →
        // "phiên canh tác").
        path: 'rentals',
        element: <Navigate to="/orders" replace />,
      },
      {
        path: 'cultivation',
        element: withSuspense(<CultivationManagementPage />),
      },
      {
        /**
         * Trung tâm **"Cảnh báo & Thông báo"** — gộp 2 phân hệ cũ
         * (`/alerts` + `/notifications`) vào 1 trang có 2 tab.
         *
         * ⚠ Mọi role đã đăng nhập (Admin + Farm Operator) đều xem được —
         *   giữ nguyên như 2 route cũ (cả hai đều không có RoleGuard riêng).
         */
        path: 'alerts',
        element: withSuspense(<AlertCenterPage />),
      },
      {
        /**
         * Redirect cũ: `/notifications` → `/alerts?tab=notifications`.
         *
         * ⚠ Giữ nguyên để **không gãy** các liên kết điều hướng cũ:
         *   - Quả chuông trên Header (`NotificationBell` → "Xem tất cả").
         *   - Bookmark / link được gửi từ email hoặc trang khác.
         *
         * `replace` để không đẩy entry vào lịch sử (user không bị "back"
         * mãi về trang redirect).
         */
        path: 'notifications',
        element: <Navigate to="/alerts?tab=notifications" replace />,
      },
      {
        path: 'reports',
        element: withSuspense(
          <ReportsErrorBoundary moduleName="Báo cáo & Phân tích">
            <ReportsAnalyticsPage />
          </ReportsErrorBoundary>,
        ),
      },
      {
        // Yêu cầu token (bearerAuth) — nằm trong AuthGuard nên chỉ render
        // khi user đã đăng nhập.
        path: 'change-password',
        element: withSuspense(<ChangePasswordPage />),
      },
      {
        /**
         * 403 — user đã đăng nhập nhưng không đủ quyền truy cập trang được
         * yêu cầu (`RoleGuard` ở route con chuyển hướng tới đây).
         *
         * ⚠ Nằm trong route cha `/` ⇒ hiển thị **kèm sidebar + header** giữa
         *   lúc user đang đăng nhập ở khu vực quản trị (giữ nguyên ngữ cảnh
         *   điều hướng, không mất menu).
         *   Route cha dùng `unauthorizedBehavior="inline"` ⇒ CUSTOMER bị chặn
         *   ngay tại route cha (render 403 tại chỗ) ⇒ **không** có vòng lặp
         *   redirect vô hạn.
         */
        path: 'unauthorized',
        element: withSuspense(<UnauthorizedPage />),
      },
      // ──────────────────────────────────────────────────────────────────────
      // Cẩm nang giao diện — CHỈ có ở môi trường dev.
      // ⚠ `import.meta.env.DEV` là false ở build production → route bị Vite
      // loại bỏ hoàn toàn khỏi bundle (dead-code elimination).
      ...(import.meta.env.DEV
        ? [
            {
              path: 'dev/style-guide',
              element: withSuspense(<StyleGuidePage />),
            },
          ]
        : []),
      // 404: redirect tất cả URL không khớp về dashboard
      {
        path: '*',
        element: <Navigate to="/" replace />,
      },
    ],
  },
])
