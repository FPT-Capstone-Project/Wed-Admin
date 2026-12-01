import {
LoadingOutlined
} from '@ant-design/icons'
import {
Alert,
Descriptions,
Drawer,
Empty,
Flex,
Spin,
Typography,
} from 'antd'
import { useMemo } from 'react'
import { useResourceRoom } from '../../../shared/realtime/use-resource-room'
import { TrayQrPanel } from './TrayQrPanel'
import { tokens } from '../../../app/theme/tokens'
import { PAYMENT_STATUS_DICTIONARY, ORDER_STATUS_DICTIONARY } from '../../../shared/i18n/status/order'
import { useOrderDetail } from '../../orders/hooks/useOrders'
import { presentStatus } from '../../../shared/i18n/status/registry'
import { EmptyState,MetadataBadge } from '../../../shared/ui'
import { LoadErrorAlert } from '../../../shared/ui/LoadErrorAlert'
import { StatusBadge } from '../../../shared/ui/StatusBadge'
import { formatDate, isValidDateValue } from '../../../shared/utils/date'
import { TrayInfoCard as InfoCard } from './TrayInfoCard'
import { SpawnInspectionList } from '../../farm/components/SpawnInspectionList'
import { useSpawnInspections } from '../../farm/hooks/useFarm'
import { DailyInspectionList } from '../../sessions/components/DailyInspectionList'
import { SessionStatusTag } from '../../sessions/components/SessionStatusTag'
import { useTrayDailyInspections } from '../../sessions/hooks/useSessionInspections'
import { useTraySessionSummaries } from '../hooks/useTraySessionSummaries'
import { useAdminCultivationSession } from '../../sessions/hooks/useAdminCultivationSessions'
import { toCultivationSession } from '../../sessions/api/admin-session-mapper'

import { useAllUiTrays } from '../hooks/useCultivation'
import '../rooms-industrial.css'
import {
calculateRentalLifecycle,
sessionToTrayRental,
} from '../utils/tray-rental.utils'
import { RentalLifecycleSection } from './RentalLifecycleSection'
import { TrayStatusTag } from './TrayStatusTag'

interface TrayDetailDrawerProps {
  trayId: string | null
  onClose: () => void
  currentDate?: Date
}


/**
 * Drawer chi tiết khay — **100% READ-ONLY**.
 *
 * ⚠ Giai đoạn 1: chuyển từ nguồn `/api/rentals/admin` (module `features/rentals`
 *   đã bị gỡ) sang `GET /api/farm/sessions`.
 *
 * ⚠ KHÔNG có thao tác ghi: ghi nhật nhật ký chăm sóc, thu hoạch sớm, tiêu hủy
 *   mẻ, xuất hóa đơn… đều do **nhân viên (staff)** thực hiện trên app.
 */
export function TrayDetailDrawer({
  trayId,
  onClose,
  currentDate,
}: TrayDetailDrawerProps) {
  // API lookup
  const { data: apiTrays = [], isLoading: traysLoading } = useAllUiTrays()
  const apiTray = useMemo(
    () => (trayId ? apiTrays.find((t) => t.id === trayId) : undefined),
    [apiTrays, trayId],
  )

  useResourceRoom('room', apiTray ? Number(apiTray.tierId) : null, Boolean(trayId))
  const trayNumericId = useMemo(() => {
    const parsed = Number(trayId)
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null
  }, [trayId])

  // Phiên canh tác đang gán cho khay — nguồn duy nhất.
  const summaries = useTraySessionSummaries()
  const summary = trayNumericId == null ? undefined : summaries.get(trayNumericId)
  const { data: sessionDetail, isLoading: sessionsLoading, isError: sessionsError, error: sessionError, refetch: refetchSessions } = useAdminCultivationSession(summary?.sessionId ?? null)
  const session = useMemo(() => sessionDetail ? toCultivationSession(sessionDetail) : summary?.session ?? null, [sessionDetail, summary])
  const { data: order } = useOrderDetail(session?.order_id ?? null)

  useResourceRoom('session', session?.session_id, Boolean(trayId))
  const { data: inspections, isLoading: inspectionsLoading, isError: inspectionsError, error: inspectionError, refetch: refetchInspections } =
    useSpawnInspections(session?.session_id ?? null)

  /**
   * `session_tray_id` của khay này trong phiên.
   *
   * ⚠ **Khoá khác nhau**:
   *   - `tray_id` → `cultivation_trays.tray_id` (khay **vật lý**).
   *   - `session_tray_id` → `cultivation_session_trays.session_tray_id`
   *     (lần **gán khay vào phiên**).
   *
   *   Endpoint kiểm tra khay dùng `session_tray_id` ⇒ phải tra theo `tray_id`
   *   trong `session.trays[]` để lấy khoá đúng.
   */
  const sessionTrayId = useMemo(() => {
    if (!session) return null
    const match = session.trays.find((tray) => tray.tray_id === trayNumericId)
    return match?.session_tray_id ?? null
  }, [session, trayNumericId])

  /**
   * Lịch sử kiểm tra **chỉ của khay này** (giai đoạn 2) + ảnh.
   *
   * ⚠ Nguồn:
   *   `GET /api/cultivation-sessions/{sessionId}/trays/{sessionTrayId}/daily-inspections`
   *
   * ⚠ Nghiệp vụ chỉ quan tâm ảnh **từ lúc phôi được gán lên khay** ⇒ BE
   *   đã lọc theo `session_tray_id` nên mọi lần kiểm tra trả về đều nằm
   *   trong khoảng thời gian phôi nằm trên khay này.
   */
  const {
    data: dailyInspections,
    isLoading: dailyInspectionsLoading,
    isError: dailyInspectionsError,
    error: dailyInspectionsErrorDetail,
    refetch: refetchDailyInspections,
  } = useTrayDailyInspections(session?.session_id ?? null, sessionTrayId)

  /**
   * Ngày dùng để tính vòng đời canh tác.
   *
   * Bọc trong `useMemo` để identity ổn định giữa các render — nếu không,
   * `useMemo` bên dưới sẽ tính lại mỗi lần render (cảnh báo
   * `react-hooks/exhaustive-deps`).
   */
  const effectiveCurrentDate = useMemo(
    () => currentDate ?? new Date(),
    [currentDate],
  )

  const trayRental = useMemo(
    () => (session ? sessionToTrayRental(session) : null),
    [session],
  )
  const lifecycle = useMemo(
    () =>
      trayRental
        ? calculateRentalLifecycle(trayRental, effectiveCurrentDate)
        : null,
    [trayRental, effectiveCurrentDate],
  )

  const drawerTitle = useMemo(() => {
    if (apiTray) return `${apiTray.code} · Tầng ${apiTray.tierId}`
    if (trayId) return `Khay ${trayId}`
    return 'Thông tin vận hành'
  }, [apiTray, trayId])

  const isOpen = Boolean(trayId && apiTray)

  // ── Render content ──────────────────────────────────────────────────────
  const renderContent = () => {
    if (!apiTray) {
      return (
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description="Không tìm thấy thông tin khay."
        />
      )
    }

    const occupiedNotice = <Alert type="info" showIcon title="Khay đang trong chu kỳ nuôi trồng" description="Hệ thống đã ghi nhận khay được phân bổ. Dữ liệu tiến độ đơn canh tác chi tiết đang được cập nhật từ máy chủ." />
    const isLoadingAny = traysLoading || sessionsLoading

    if (isLoadingAny) {
      return (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: tokens.space['4'],
            padding: tokens.space['4'],
          }}
        >
          <InfoCard

            title="Thông tin khay"
            subtitle={`Tầng ${apiTray.tierId} · ${apiTray.code}`}
          >
            <Flex align="center" gap={8}>
              <TrayStatusTag status={apiTray.status} />
            </Flex>
          </InfoCard>
          {apiTray.status === 'rented' && !session && occupiedNotice}
          <div
            style={{
              display: 'flex',
              justifyContent: 'center',
              padding: tokens.space['7'],
            }}
          >
            <Spin
              indicator={<LoadingOutlined style={{ fontSize: 32 }} />}
              tip="Đang tải thông tin đơn canh tác..."
            />
          </div>
        </div>
      )
    }

    // ── Có phiên canh tác ─────────────────────────────────────────────
    if (session && trayRental && lifecycle) {
      return (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: tokens.space['4'],
            padding: tokens.space['4'],
          }}
        >
          {/* Khay + trạng thái */}
          <InfoCard

            title="Thông tin khay"
            subtitle={`Tầng ${apiTray.tierId} · ${apiTray.code}`}
          >
            <Flex align="center" gap={8} wrap>
              <TrayStatusTag status={apiTray.status} />
              <SessionStatusTag status={session.status} />
              {order && <StatusBadge {...presentStatus(ORDER_STATUS_DICTIONARY, order.status)} />}
              {(order?.payment_status ?? session.payment_status) && (
                <StatusBadge
                  {...presentStatus(
                    PAYMENT_STATUS_DICTIONARY,
                    order?.payment_status ?? session.payment_status,
                  )}
                />
              )}
            </Flex>
          </InfoCard>

          {/* Vòng đời canh tác */}
          <InfoCard

            title="Thông tin mẻ & khách hàng"
            subtitle={`Chu kỳ mẻ trồng Đơn canh tác`}
          >
            <RentalLifecycleSection
              hideHeading
              batchId={session.order_id ? `Đơn #${session.order_id}` : 'Đơn canh tác'}
              rental={trayRental}
              lifecycle={lifecycle}
              growthStage={session.current_stage ?? session.growth_status}
              growthProgress={session.progress_percent}
              sessionStatus={session.status}
              harvestReady={session.harvest_ready === true || session.harvest_status === 'HARVEST_READY'}
            />
          </InfoCard>

          {/* Chi tiết đơn canh tác từ BE */}
          <InfoCard

            title={`Chi tiết Đơn canh tác`}
            subtitle="Dữ liệu đồng bộ từ hệ thống quản lý"
          >
            <Descriptions
              size="small"
              column={{ xs: 1, sm: 2 }}
              styles={{ label: { fontWeight: 500, color: tokens.color.textMuted } }}
            >
              <Descriptions.Item
                label={
                  <>
                     Khách thuê
                  </>
                }
                span={2}
              >
                <strong>{session.customer_name ?? '—'}</strong>
                {session.customer_phone && (
                  <span style={{ marginLeft: 8, color: tokens.color.textMuted }}>
                    · {session.customer_phone}
                  </span>
                )}
              </Descriptions.Item>

              <Descriptions.Item label="Email">
                {session.customer_email ?? '—'}
              </Descriptions.Item>

              <Descriptions.Item label="Loại nấm">
                <strong>{session.mushroom_name ?? '—'}</strong>
              </Descriptions.Item>

              <Descriptions.Item label="Gói thuê">
                {session.package_name ?? '—'}
              </Descriptions.Item>

              <Descriptions.Item label={<> Phôi đã cấp</>}>
                {session.trays.some((t) => (t.spawn_quantity ?? 0) > 0)
                  ? `${session.trays.reduce((sum, t) => sum + (t.spawn_quantity ?? 0), 0)} đơn vị`
                  : '—'}
              </Descriptions.Item>

              <Descriptions.Item label={<> Bắt đầu</>}>
                {formatDate(session.start_date)}
              </Descriptions.Item>

              <Descriptions.Item label="Kết thúc gói thuê">
                {formatDate(trayRental.packageEndDate)}
              </Descriptions.Item>

              <Descriptions.Item label="Phòng / Tầng" span={2}>
                {session.trays[0]?.room_name ?? session.trays[0]?.room_code ?? '—'}
                {session.trays[0]?.floor_name &&
                  ` · ${session.trays[0].floor_name}`}
              </Descriptions.Item>

              <Descriptions.Item label="Mã đơn" span={2}>
                {session.order_id ? (
                  <MetadataBadge
                    className="mcms-rental-mono"
                    label={`#${session.order_id}`}
                  />
                ) : (
                  '—'
                )}
              </Descriptions.Item>
            </Descriptions>
          </InfoCard>

          {/* Lịch sử kiểm tra phôi */}
          <InfoCard

            title="Lịch sử kiểm tra phôi"
          >
            {inspectionsLoading ? (
              <Spin tip="Đang tải lịch sử kiểm tra phôi..." />
            ) : inspectionsError ? (
              <LoadErrorAlert error={inspectionError} resource="lịch sử kiểm tra phôi" onRetry={refetchInspections} />
            ) : (
              <SpawnInspectionList inspections={inspections?.inspections ?? []} />
            )}
          </InfoCard>

          {/*
            * ⚠ Lịch sử kiểm tra **trên khay này** (giai đoạn 2) + ảnh.
            *
            *   Nguồn: `GET /api/cultivation-sessions/{sessionId}/trays/{sessionTrayId}/daily-inspections`
            *
            * ⚠ Chỉ hiện khi tra được `session_tray_id` (khoá gán khay trong
            *   phiên) — `useSessions` (luồng farm) **không** trả khoá này nên
            *   nếu thiếu thì bỏ qua card thay vì gọi sai endpoint.
            */}
          {sessionTrayId !== null && (
            <InfoCard

              title="Lịch sử kiểm tra trên khay"
              subtitle={`Chỉ ảnh kiểm tra phát sinh từ khi phôi được gán lên khay này · ${
                dailyInspections?.pagination.total ?? 0
              } lần kiểm tra`}
            >
              {dailyInspectionsLoading ? (
                <Spin tip="Đang tải lịch sử kiểm tra khay..." />
              ) : dailyInspectionsError ? (
                <LoadErrorAlert
                  error={dailyInspectionsErrorDetail}
                  resource="lịch sử kiểm tra khay"
                  onRetry={refetchDailyInspections}
                />
              ) : (
                <DailyInspectionList
                  inspections={dailyInspections?.inspections ?? []}
                  emptyDescription="Chưa có lần kiểm tra nào trên khay này."
                />
              )}
            </InfoCard>
          )}
        </div>
      )
    }

    // ── Không có phiên ─────────────────────────────────────────────
    return (
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: tokens.space['4'],
          padding: tokens.space['4'],
        }}
      >
        <InfoCard

          title="Thông tin khay"
          subtitle={`Tầng ${apiTray.tierId} · ${apiTray.code}`}
        >
          <Flex align="center" gap={8}>
            <TrayStatusTag status={apiTray.status} />
          </Flex>
        </InfoCard>
        {isValidDateValue(apiTray.lastCleanedAt) && <Typography.Text type="secondary">Vệ sinh gần nhất: {formatDate(apiTray.lastCleanedAt)}</Typography.Text>}
        {!sessionsError && apiTray.status === 'rented' && occupiedNotice}
        {!sessionsError && apiTray.status !== 'rented' && <EmptyState title="Khay hiện chưa được gán cho đơn canh tác nào" description={apiTray.status === 'maintenance' ? 'Khay đang chờ nhân viên quét mã hoàn tất vệ sinh trên ứng dụng trước khi gán đơn canh tác mới.' : undefined} />}
        {sessionsError && <LoadErrorAlert error={sessionError} resource="dữ liệu đơn canh tác của khay" onRetry={refetchSessions} />}
      </div>
    )
  }

  return (
    <Drawer
      rootClassName="tray-detail-drawer"
      title={
        <Flex className="tray-qr-header-title" align="center" gap={8}>
          <span
            style={{
              fontWeight: tokens.typography.weightBold,
              color: tokens.color.text,
            }}
          >
            Chi tiết khay nấm
          </span>
          <span
            style={{
              fontSize: 'var(--mcms-font-small)',
              color: tokens.color.textMuted,
              fontWeight: tokens.typography.weightMedium,
              backgroundColor: tokens.color.surfaceMuted,
              border: `1px solid ${tokens.color.border}`,
              borderRadius: tokens.radius.md,
              padding: '1px 8px',
            }}
          >
            {drawerTitle}
          </span>
        </Flex>
      }
      extra={isOpen && trayNumericId && apiTray ? <TrayQrPanel key={trayNumericId} trayId={trayNumericId} trayCode={apiTray.code} /> : undefined}
      size={680}
      open={isOpen}
      onClose={onClose}
      destroyOnHidden
      styles={{
        body: { padding: 0, backgroundColor: tokens.color.surface },
        header: {
          borderBottom: `1px solid ${tokens.color.border}`,
          backgroundColor: tokens.color.surface,
        },
      }}
    >
      {renderContent()}
    </Drawer>
  )
}
