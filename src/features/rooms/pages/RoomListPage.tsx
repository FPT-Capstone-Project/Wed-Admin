import '../rooms-industrial.css'
import { App } from 'antd'
import { useAuthStore } from '../../auth/store/auth.store'
import { TraySpawnConfigBar } from '../components/TraySpawnConfigBar'
import {
  CheckCircleOutlined,
  InboxOutlined,
  ReloadOutlined,
  ToolOutlined,
} from '@ant-design/icons'
import { lazy, Suspense, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import type { Tier, Tray } from '../../../types/room.types'
import { tokens } from '../../../app/theme/tokens'
import { ActionButton, EmptyState, PageHeader, StatCard, StatGrid } from '../../../shared/ui'
import { getApiErrorMessage } from '../../../shared/api/error'
import { RackView } from '../components/RackView'
import { TrayAttentionBanner, type AttentionTray } from '../components/TrayAttentionBanner'
import { TrayDetailDrawer } from '../../../app/router/lazy-modals'
import { TrayStatusLegend } from '../components/TrayStatusLegend'
import { useTiersWithEnvironment } from '../hooks/useTiersWithEnvironment'
import { useTraySessionSummaries } from '../hooks/useTraySessionSummaries'
import { formatRoomLabel, formatTrayCode } from '../../../shared/i18n/terms'
import type { ClimateThresholds } from '../utils/tray-climate.utils'
import type { RoomManagementTarget } from '../hooks/useRoomManagement'

const FloorGridConfigurationModal = lazy(() => import('../components/FloorGridConfigurationModal').then(module => ({ default: module.FloorGridConfigurationModal })))
const RoomManagementModal = lazy(() => import('../components/RoomManagementModal').then(module => ({ default: module.RoomManagementModal })))

// ── Page ─────────────────────────────────────────────────────────────────────
export function RoomListPage() {
  const { message } = App.useApp()
  const [gridConfigurationOpen, setGridConfigurationOpen] = useState(false)
  const [managementTarget, setManagementTarget] = useState<RoomManagementTarget | null>(null)
  const isAdmin = useAuthStore(state => state.user?.role?.toUpperCase() === 'ADMIN')
  const navigate = useNavigate()
  const { id = null } = useParams<{ id: string }>()

  const { tiersWithEnv, floorLayouts, isLoading, isError, error, refetch } =
    useTiersWithEnvironment()
  const sessionSummaries = useTraySessionSummaries()

  const tiers = useMemo(
    () => tiersWithEnv.map((t) => t.tier),
    [tiersWithEnv],
  )

  const tiersError = isError
  const selectedFloorName = useMemo(() => {
    const tray = tiers.flatMap(tier => tier.trays).find(tray => tray.id === id)
    if (!tray) return null
    return floorLayouts.find(floor => floor.floor_id === tray.floorId && floor.room_id === tray.tierId)
      ?.floor_name?.trim() || tray.floorName?.trim() || null
  }, [tiers, floorLayouts, id])

  const tiersErrorMessage: string | null = isError
    ? getApiErrorMessage(error)
    : null

  const summary = useMemo(() => {
    const trays = tiers.flatMap((t) => t.trays)
    return {
      total: trays.length,
      empty: trays.filter((t) => t.status === 'empty').length,
      occupied: trays.filter(
        (t) => t.status === 'rented' || t.status === 'harvesting',
      ).length,
    }
  }, [tiers])

  /**
   * Khay cần người dùng xử lý — đang vệ sinh + chờ thu hoạch.
   * Đây là câu trả lời trực tiếp cho "khay nào cần xử lý".
   *
   * "Chờ thu hoạch" chỉ dựa trên trạng thái thực tế của phiên hoặc khay.
   */
  const attentionTrays = useMemo<AttentionTray[]>(() => {
    const result: AttentionTray[] = []

    for (const tier of tiers) {
      for (const tray of tier.trays) {
        const session = sessionSummaries.get(Number(tray.id))

        if (tray.status === 'maintenance') {
          result.push({
            id: tray.id,
            code: formatTrayCode(tray.code),
            kind: 'maintenance',
            customerName: session?.customerName ?? null,
            expectedHarvestDate: session?.expectedHarvestDate ?? null,
          })
          continue
        }

        if (tray.status === 'harvesting') {
          result.push({
            id: tray.id,
            code: formatTrayCode(tray.code),
            kind: 'harvesting',
            customerName: session?.customerName ?? null,
            expectedHarvestDate: session?.expectedHarvestDate ?? null,
          })
          continue
        }

        if (tray.status === 'rented' && session?.harvestDue) {
          result.push({
            id: tray.id,
            code: formatTrayCode(tray.code),
            kind: 'harvesting',
            customerName: session.customerName,
            expectedHarvestDate: session.expectedHarvestDate,
          })
        }
      }
    }

    // Đang vệ sinh trước, chờ thu hoạch sau.
    return result.sort((a, b) =>
      a.kind === b.kind ? 0 : a.kind === 'maintenance' ? -1 : 1,
    )
  }, [tiers, sessionSummaries])

  /** Ngưỡng canh tác theo tầng — lấy từ BE `/environment`. */
  const thresholdsByTier = useMemo(() => {
    const map = new Map<Tier['tierId'], ClimateThresholds>()
    for (const entry of tiersWithEnv) {
      if (entry.thresholds) map.set(entry.tier.tierId, entry.thresholds)
    }
    return map
  }, [tiersWithEnv])

  /**
   * Số đo môi trường THẬT theo tầng.
   *
   * Không dùng `tier.telemetry` vì giá trị đó fallback về `DEFAULT_TELEMETRY`
   * (24.5°C / 85%RH — số giả). Hiển thị số giả kèm màu cảnh báo khiến người
   * dùng tưởng tầng đang vượt ngưỡng.
   */
  const liveReadings = useMemo(() => {
    const map = new Map<
      Tier['tierId'],
      { temperature: number | null; humidity: number | null }
    >()
    for (const entry of tiersWithEnv) {
      map.set(entry.tier.tierId, {
        temperature: entry.liveTemperature,
        humidity: entry.liveHumidity,
      })
    }
    return map
  }, [tiersWithEnv])

  const floorCount = new Set([
    ...floorLayouts.map(floor => floor.floor_id),
    ...tiers.flatMap(tier => tier.trays.map(tray => tray.floorId)),
  ].filter((id): id is number => id != null && Number.isSafeInteger(id) && id > 0)).size

  const handleSelectTray = (tray: Tray) => navigate(`/rooms/${tray.id}`)
  const handleDeleteRoom = (room: Tier) => {
    if (floorLayouts.some(floor => floor.room_id === room.tierId) || room.trays.some(tray => tray.floorId != null)) {
      void message.warning('Phòng vẫn còn tầng. Vui lòng xóa từng tầng trước khi xóa phòng.')
      return
    }
    setManagementTarget({ kind: 'delete-room', roomId: room.tierId,
      label: formatRoomLabel(room.name, room.roomCode, room.tierId) })
  }

  return (
    <div className="mcms-rooms-view" style={{ display: 'flex', flexDirection: 'column', gap: tokens.space['4'] }}>

      {/* ── Page header ──────────────────────────────────────────────── */}

      <PageHeader
        title="Quản lý khay nấm"
        description={`${floorCount} tầng nuôi · ${summary.total} khay`}
        actions={isAdmin && <ActionButton icon={<ToolOutlined />} label="Cấu hình tầng & khay"
          variant="primary" size="middle" onClick={() => setGridConfigurationOpen(true)} />}
      />

      {isAdmin && gridConfigurationOpen && <Suspense fallback={null}>
        <FloorGridConfigurationModal trays={tiers.flatMap(tier => tier.trays)} onClose={() => setGridConfigurationOpen(false)} />
      </Suspense>}
      {isAdmin && managementTarget && <Suspense fallback={null}>
        <RoomManagementModal target={managementTarget} onClose={() => setManagementTarget(null)} />
      </Suspense>}

      {/* ── Legend nhỏ — chú thích trạng thái, không phải nút bấm ───── */}
      {isAdmin && <TraySpawnConfigBar />}
      <TrayStatusLegend />

      {/* ── Dải cảnh báo: khay cần xử lý ────────────────────────────── */}
      {!isLoading && (
        <TrayAttentionBanner
          trays={attentionTrays}
          onSelectTray={(trayId) => navigate(`/rooms/${trayId}`)}
        />
      )}

      {/* ── Stat cards (bỏ "Cần chú ý" — đã lên dải cảnh báo) ───────── */}
      <StatGrid columns={3}>
        <StatCard
          title="Tổng khay"
          value={summary.total}
          suffix="khay"
          tone="neutral"
          icon={<ToolOutlined />}
          description="Toàn bộ khay của các tầng nuôi"
        />
        <StatCard
          title="Đang thuê"
          value={summary.occupied}
          suffix="khay"
          tone="ok"
          icon={<CheckCircleOutlined />}
          description="Đang có đơn canh tác chạy"
        />
        <StatCard
          title="Còn trống"
          value={summary.empty}
          suffix="khay"
          tone="muted"
          icon={<InboxOutlined />}
          description="Sẵn sàng gán cho vụ thuê mới"
        />
      </StatGrid>

      {/* ── Rack / Error ──────────────────────────────────────────────── */}
      {tiersError ? (
        <EmptyState
          title="Không tải được dữ liệu kệ nấm"
          description={tiersErrorMessage ?? 'Lỗi không xác định.'}
          action={
            <ActionButton
              icon={<ReloadOutlined />}
              label="Thử lại"
              description="Tải lại danh sách kệ nấm từ máy chủ."
              variant="primary"
              size="middle"
              onClick={() => void refetch()}
            />
          }
        />
      ) : (
        <RackView
          tiers={tiers}
          floorLayouts={floorLayouts}
          selectedTrayId={id}
          onSelectTray={handleSelectTray}
          thresholdsByTier={thresholdsByTier}
          sessionSummaries={sessionSummaries}
          liveReadings={liveReadings}
          onEditRoom={isAdmin ? room => setManagementTarget({ kind: 'edit-room', roomId: room.tierId,
            label: formatRoomLabel(room.name, room.roomCode, room.tierId) }) : undefined}
          onDeleteRoom={isAdmin ? handleDeleteRoom : undefined}
          onRenameFloor={isAdmin ? (floorId, label) => setManagementTarget({ kind: 'rename-floor', floorId, label }) : undefined}
          onDeleteFloor={isAdmin ? (floorId, label) => setManagementTarget({ kind: 'delete-floor', floorId, label }) : undefined}
        />
      )}

      {/* ── Drawer ───────────────────────────────────────────────────── */}
            <Suspense fallback={null}>
              <TrayDetailDrawer
              trayId={id}
              floorName={selectedFloorName}
              onClose={() => navigate('/rooms', { replace: true })}
              />
            </Suspense>
    </div>
  )
}
