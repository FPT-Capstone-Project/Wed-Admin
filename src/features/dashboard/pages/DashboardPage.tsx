import { summarizeFarmClimate } from '../../rooms/utils/farm-climate.utils'
/**
 * DashboardPage — Trang tổng quan trang trại MCMS.
 *
 * ⚠ 100% READ-ONLY — dữ liệu ban đầu từ REST, số đo live từ Socket.IO.
 *
 * ## Nguồn số liệu (đã refactor)
 *
 * **KPI tổng quan** — `GET /api/analytics/dashboard` (một request duy nhất):
 *   - `revenue` → doanh thu
 *   - `trays_used` → số khay đã sử dụng
 *   - `harvest_quality.usable_rate` / `waste_rate` → tỷ lệ đạt / hao hụt
 *
 * **Cơ cấu trang trại** — 4 endpoint danh sách, gọi song song, **không** có
 *   vòng lặp N+1 (xem `useFarmStructure`):
 *   - `/api/cultivation-rooms`, `/api/cultivation-trays`
 *   - `/api/iot/floors`, `/api/iot/masters`
 *
 * **Môi trường theo tầng** — `GET /api/analytics/dashboard/environment-history`
 *   (một request cho **mọi** tầng): trả sẵn cửa sổ thời gian, kích thước
 *   bucket, nhịp làm mới đề xuất, ngưỡng hiện tại và chuỗi điểm đã gộp.
 *
 *   → Trước đây trang này gom dữ liệu **từ nhiều nơi**: `/api/iot/floors` +
 *   `/api/iot/masters` + `/api/iot/floors/{id}/environment` (× tầng) +
 *   `/api/iot/masters/{m}/nodes/{n}/sensors/{s}/history` (× tầng × cảm biến,
 *   có phân trang `limit/offset` tay) ⇒ hàng chục request cho 2 biểu đồ.
 *   Lỗi ở đây **không** chặn trang — biểu đồ hiện thông báo + nút "Thử lại".
 *
 * → KHÔNG dùng `useRoomStore` / `useAlertStore` / `useOrderStore` (mock).
 */
import { CalendarOutlined } from '@ant-design/icons'
import { Alert, Button, Col, Row, Segmented, Skeleton, Typography } from 'antd'
import { useEffect, useMemo, useRef, useState } from 'react'
import { readOverviewEnvironmentCache, saveOverviewEnvironmentCache } from '../utils/overview-environment-cache'
import { environmentSessionRevision } from '../utils/environment-history-snapshot'
import { PageHeader, StatusBadge } from '../../../shared/ui'
import { getApiErrorMessage } from '../../../shared/api/error'
import { useDashboardMetrics } from '../hooks/useDashboardMetrics'
import { useFarmStructure } from '../hooks/useFarmStructure'
import { useCultivationRooms } from '../../rooms/hooks/useCultivation'
import { useMasterList } from '../../devices/hooks/useIoT'
import { useLiveFloorSummary } from '../hooks/useLiveFloorSummary'
import {
  toChartFloors,
  useEnvironmentHistory,
} from '../hooks/useEnvironmentHistory'
import { useDashboardAlerts } from '../hooks/useDashboardAlerts'
import { useFloorTemperatureThresholds } from '../hooks/useFloorTemperatureThresholds'
import { EnvironmentChart } from '../components/EnvironmentChart'
import { EnvironmentMetricCard } from '../components/EnvironmentMetricCard'
import { QuickSummaryStats } from '../components/QuickSummaryStats'
import { RecentAlertsTable } from '../components/RecentAlertsTable'
import type { DashboardAnalyticsData } from '../../../types/dashboard'
import '../dashboard.css'
import { formatRoomLabel } from '../../../shared/i18n/terms'
import { roomFloorIds, roomTrayOccupancy } from '../utils/room-overview.utils'

function getFormattedToday() {
  const formattedDate = new Intl.DateTimeFormat('vi-VN', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(new Date())

  return formattedDate.charAt(0).toUpperCase() + formattedDate.slice(1)
}

/** Chip ngày — hiển thị ở góc phải PageHeader. */
function TodayChip() {
  const today = getFormattedToday()
  return (
    <div className="dashboard-date" aria-label={`Hôm nay, ${today}`}>
      <CalendarOutlined aria-hidden="true" />
      <span>
        <small>Hôm nay</small>
        <strong>{today}</strong>
      </span>
    </div>
  )
}

/** Fallback khi query chưa có dữ liệu (không bao giờ render `NaN`). */
const EMPTY_METRICS: DashboardAnalyticsData = {
  revenue: { value: 0, currency: 'VND' },
  trays_used: 0,
  harvest_quality: { usable_rate: 0, waste_rate: 0 },
}

export function DashboardPage() {
  const [selectedRoom, setSelectedRoom] = useState<number | null>(null)
  // ── KPI tổng quan: một request duy nhất ──────────────────────────────
  const metricsQuery = useDashboardMetrics()
  const metrics = metricsQuery.data

  // ── Cơ cấu trang trại: 4 request song song, không N+1 ─────────────────
  const structureQuery = useFarmStructure()
  const structure = structureQuery.structure
  const roomsQuery = useCultivationRooms({}, { staleTime: 60_000 })
  const mastersQuery = useMasterList({ staleTime: 60_000 })

  // ── Môi trường theo tầng: một request cho mọi tầng ───────────────────
  const environmentQuery = useEnvironmentHistory({ background: false })
  const [cachedEnvironment] = useState(readOverviewEnvironmentCache)
  const [revision] = useState(environmentSessionRevision)
  const environmentData = environmentQuery.data ?? cachedEnvironment?.history
  const pending = useRef<ReturnType<typeof readOverviewEnvironmentCache>>(undefined)

  // ── Cảnh báo vận hành (dùng chung query key với RecentAlertsTable) ────
  const alertsQuery = useDashboardAlerts()

  const summary = useMemo(
    () => ({
      totalTrays: structure.trays.total,
      activeInUseTrays: structure.trays.occupied,
      availableTrays: structure.trays.available,
      maintenanceTrays: structure.trays.maintenance,
      totalRooms: structure.totalRooms,
      totalFloors: structure.totalFloors,
      occupancyRate: structure.trays.occupancyRate,
    }),
    [structure],
  )

  /**
   * Nhiệt độ / độ ẩm trung bình toàn trang trại — tính từ các tầng có
   * dữ liệu cảm biến hợp lệ.
   */
  const floorIds = useMemo(
    () => [...new Set([
      ...(structureQuery.floors ?? []).map(floor => floor.floor_id),
      ...(environmentData?.floors ?? []).map(floor => floor.floorId),
    ])].filter(id => Number.isSafeInteger(id) && id > 0).sort((a, b) => a - b),
    [structureQuery.floors, environmentData],
  )

  /**
   * Ngưỡng nhiệt độ fallback — suy ra 100% ở FE từ
   * `GET /api/iot/floors/{floorId}/auto-control` (read-only).
   *
   * ⚠ Cần vì BE chỉ trả `temperature_min/max` khi cấu hình tầng bật làm mát
   *   ⇒ thiếu ngưỡng nhiệt độ ⇒ tooltip không báo vượt/thấp ngưỡng nhiệt độ.
   */
  const fallbackTemperatureBounds = useFloorTemperatureThresholds(floorIds)

  const chartFloors = useMemo(
    () => toChartFloors(environmentData, fallbackTemperatureBounds, structureQuery.floors),
    [environmentData, fallbackTemperatureBounds, structureQuery.floors],
  )
  const latestEnvironment = useLiveFloorSummary(chartFloors)
  const liveReadingAt = Math.max(...latestEnvironment.map(floor => floor.receivedAt ? Date.parse(floor.receivedAt) : 0).filter(Number.isFinite), 0)
  const temperatureSummary = useMemo(
    () => summarizeFarmClimate(latestEnvironment, 'temperature'),
    [latestEnvironment],
  )
  const humiditySummary = useMemo(
    () => summarizeFarmClimate(latestEnvironment, 'humidity'),
    [latestEnvironment],
  )

  /**
   * Giữ tầng thiếu số đo để biểu đồ không che giấu khoảng trống dữ liệu.
   */

  const syncing = !!cachedEnvironment && liveReadingAt === 0
  const latestReadingAt = liveReadingAt || cachedEnvironment?.lastUpdated || 0
  const avgTemp = syncing ? cachedEnvironment.avgTemp : temperatureSummary.value
  const avgHumidity = syncing ? cachedEnvironment.avgHumidity : humiditySummary.value
  const tempRange = syncing ? cachedEnvironment.tempRange : latestEnvironment[0]?.temperatureRange
  const humidityRange = syncing ? cachedEnvironment.humidityRange : latestEnvironment[0]?.humidityRange
  const selectedRoomName = (roomsQuery.data ?? []).find(room => Number(room.room_id) === selectedRoom)?.room_name
  const scopeLabel = selectedRoom == null ? 'Trung bình toàn trang trại' : `Trung bình ${formatRoomLabel(selectedRoomName, null, selectedRoom)}`
  const scopedFloorIds = useMemo(() => selectedRoom == null ? null : roomFloorIds(selectedRoom, chartFloors, structureQuery.floors ?? []), [selectedRoom, chartFloors, structureQuery.floors])
  const scopedEnvironment = latestEnvironment.filter(floor => scopedFloorIds == null || scopedFloorIds.has(floor.floorId))
  const scopedTemp = selectedRoom == null ? avgTemp : summarizeFarmClimate(scopedEnvironment, 'temperature').value
  const scopedHumidity = selectedRoom == null ? avgHumidity : summarizeFarmClimate(scopedEnvironment, 'humidity').value
  const occupancy = selectedRoom == null ? structure.trays : roomTrayOccupancy(structureQuery.trays ?? [], selectedRoom, scopedFloorIds!)
  const scopedMasters = (mastersQuery.data ?? []).filter(master => selectedRoom == null || Number(master.cultivationRoomId) === selectedRoom)
  const onlineMasters = scopedMasters.filter(master => master.reportedStatus === 'online').length

  useEffect(() => {
    if (!environmentData || syncing) return
    pending.current = { cachedAt: Date.now(), lastUpdated: latestReadingAt,
      avgTemp, avgHumidity, tempRange: tempRange ?? '', humidityRange: humidityRange ?? '', history: environmentData }
  }, [environmentData, syncing, latestReadingAt, avgTemp, avgHumidity, tempRange, humidityRange])

  useEffect(() => {
    const flush = () => {
      if (!pending.current || revision !== environmentSessionRevision()) return
      saveOverviewEnvironmentCache(pending.current)
      pending.current = undefined
    }
    const timer = window.setInterval(flush, 3000)
    window.addEventListener('pagehide', flush)
    return () => { window.clearInterval(timer); window.removeEventListener('pagehide', flush); flush() }
  }, [revision])

  // KPI loads independently so restored environment charts are never hidden by other requests.
  const isInitialLoading =
    metricsQuery.isLoading || structureQuery.isLoading

  // An error in summary metrics must not hide environment history.
  const isBlockingError = metricsQuery.isError

  // Lỗi cơ cấu trang trại (không chặn KPI) → hiển thị chú thích, không vỡ trang.
  const structureErrorMessage = structureQuery.isError
    ? getApiErrorMessage(structureQuery.error)
    : null

  return (
    <div className="dashboard-page">
      {/* ── Header ─────────────────────────────────────────────────────── */}
      <PageHeader
        title="Tổng quan trang trại"
        description="Theo dõi công suất khay và điều kiện vi khí hậu trong một màn hình."
        actions={<TodayChip />}
      />

      {/* ── KPI Row ─────────────────────────────────────────────────────── */}
      {isInitialLoading ? <Skeleton active paragraph={{ rows: 3 }} /> : isBlockingError && !metrics ? (
        <Alert type="warning" title="Không tải được số liệu tổng quan" description={getApiErrorMessage(metricsQuery.error)} action={<Button onClick={() => void metricsQuery.refetch()}>Thử lại</Button>} />
      ) : <QuickSummaryStats
        metrics={metrics ?? EMPTY_METRICS}
        totalTrays={summary.totalTrays}
        activeInUseTrays={summary.activeInUseTrays}
        maintenanceTrays={summary.maintenanceTrays}
        activeAlerts={alertsQuery.pendingCount}
      />}

      {/* ── Cơ cấu trang trại ───────────────────────────────────────────── */}
      <section className="dashboard-section" aria-labelledby="structure-heading">
        <div className="section-heading-row">
          <div>
            <Typography.Title
              id="structure-heading"
              level={2}
              style={{ fontSize: 15 }}
            >
              Môi trường
            </Typography.Title>
            <Typography.Text type="secondary">
              {summary.totalRooms} phòng · {summary.totalFloors} tầng ·{' '}
              {summary.totalTrays} khay
            </Typography.Text>
            {latestReadingAt > 0 && <div><Typography.Text type="secondary" style={{ fontSize: 12 }}>
              Cập nhật lúc {new Date(latestReadingAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' })}{syncing && ' • Đang đồng bộ...'}
            </Typography.Text></div>}
          </div>
          <StatusBadge
            tone={scopedMasters.length > onlineMasters ? 'warning' : 'ok'}
            label={
              scopedMasters.length > 0
                ? `${onlineMasters}/${scopedMasters.length} bộ điều khiển trực tuyến`
                : 'Chưa có dữ liệu thiết bị'
            }
          />
        </div>

        {structureErrorMessage && (
          <Typography.Paragraph type="warning">
            Không tải được cơ cấu trang trại: {structureErrorMessage}
          </Typography.Paragraph>
        )}

        <div style={{ marginBottom: 16, overflowX: 'auto' }}>
          <Segmented<number | null> aria-label="Lọc môi trường theo phòng nuôi" value={selectedRoom} onChange={setSelectedRoom}
            options={[{ label: 'Tất cả phòng', value: null }, ...(roomsQuery.data ?? []).map(room => ({ label: formatRoomLabel(room.room_name, null, Number(room.room_id)), value: Number(room.room_id) }))]} />
        </div>
        <Row gutter={[12, 12]}>
          <Col xs={24} sm={12} xl={8}>
            {environmentQuery.isPending && !environmentData ? <Skeleton active paragraph={{ rows: 2 }} /> : <EnvironmentMetricCard
              title="Nhiệt độ trung bình"
              target={scopeLabel}
              value={scopedTemp}
              unit="°C"
              precision={1}
              tone="coral"
            />}
          </Col>

          <Col xs={24} sm={12} xl={8}>
            {environmentQuery.isPending && !environmentData ? <Skeleton active paragraph={{ rows: 2 }} /> : <EnvironmentMetricCard
              title="Độ ẩm trung bình"
              target={scopeLabel}
              value={scopedHumidity}
              unit="%"
              precision={1}
              tone="teal"
            />}
          </Col>

          <Col xs={24} xl={8}>
            <EnvironmentMetricCard
              title="Tỷ lệ lấp đầy khay"
              value={occupancy.occupancyRate}
              unit="%"
              precision={1}
              tone="coral"
              statusTone="ok"
              status={
                occupancy.occupancyRate >= 50
                  ? 'Đang khai thác'
                  : 'Còn dư công suất'
              }
              target={`${occupancy.occupied}/${occupancy.total} khay đang thuê`}
            />
          </Col>
        </Row>

        <div className="dashboard-chart-wrap">
          {environmentQuery.isError && (
            <Alert
              type="warning"
              showIcon
              title="Không tải được lịch sử môi trường"
              description={getApiErrorMessage(environmentQuery.error)}
              action={
                <Button onClick={() => void environmentQuery.refetch()}>
                  Thử lại
                </Button>
              }
            />
          )}
          {environmentQuery.isPending && !environmentData && !chartFloors.length ? (
            <Skeleton active paragraph={{ rows: 6 }} />
          ) : environmentData || chartFloors.length ? (
            <EnvironmentChart
              selectedRoom={selectedRoom}
              data={chartFloors}
              rooms={(roomsQuery.data ?? []).map(room => ({ roomId: Number(room.room_id), roomName: room.room_name }))}
              floorRooms={(structureQuery.floors ?? []).map(floor => ({ floorId: Number(floor.floor_id), roomId: Number(floor.room_id) }))}
              masters={mastersQuery.data ?? []}
              from={environmentData?.from}
              to={environmentData?.to}
              bucketMs={environmentData?.bucketMs}
            />
          ) : null}
        </div>
      </section>

      {/* ── Cảnh báo gần đây ──────────────────────────────────────────── */}
      <RecentAlertsTable />
    </div>
  )
}
