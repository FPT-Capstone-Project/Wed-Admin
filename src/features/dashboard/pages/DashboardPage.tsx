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
import { Alert, Button, Col, Row, Skeleton, Typography } from 'antd'
import { useMemo } from 'react'
import { PageHeader, StatusBadge } from '../../../shared/ui'
import { getApiErrorMessage } from '../../../shared/api/error'
import { useDashboardMetrics } from '../hooks/useDashboardMetrics'
import { useFarmStructure } from '../hooks/useFarmStructure'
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
  // ── KPI tổng quan: một request duy nhất ──────────────────────────────
  const metricsQuery = useDashboardMetrics()
  const metrics = metricsQuery.data

  // ── Cơ cấu trang trại: 4 request song song, không N+1 ─────────────────
  const structureQuery = useFarmStructure()
  const structure = structureQuery.structure

  // ── Môi trường theo tầng: một request cho mọi tầng ───────────────────
  const environmentQuery = useEnvironmentHistory({ background: false })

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
      ...(environmentQuery.data?.floors ?? []).map(floor => floor.floorId),
    ])].filter(id => Number.isSafeInteger(id) && id > 0).sort((a, b) => a - b),
    [structureQuery.floors, environmentQuery.data],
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
    () => toChartFloors(environmentQuery.data, fallbackTemperatureBounds),
    [environmentQuery.data, fallbackTemperatureBounds],
  )
  const latestEnvironment = useLiveFloorSummary(chartFloors)
  const latestReadingAt = Math.max(...latestEnvironment.map(floor => floor.receivedAt ? Date.parse(floor.receivedAt) : 0).filter(Number.isFinite), 0)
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
        activeAlerts={alertsQuery.data?.counts.total ?? 0}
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
              Cập nhật lúc {new Date(latestReadingAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' })}
            </Typography.Text></div>}
          </div>
          <StatusBadge
            tone={structure.devices.offline > 0 ? 'warning' : 'ok'}
            label={
              structure.devices.total > 0
                ? `${structure.devices.online}/${structure.devices.total} bộ điều khiển trực tuyến`
                : 'Chưa có dữ liệu thiết bị'
            }
          />
        </div>

        {structureErrorMessage && (
          <Typography.Paragraph type="warning">
            Không tải được cơ cấu trang trại: {structureErrorMessage}
          </Typography.Paragraph>
        )}

        <Row gutter={[12, 12]}>
          <Col xs={24} sm={12} xl={8}>
            {environmentQuery.isPending && !environmentQuery.data ? <Skeleton active paragraph={{ rows: 2 }} /> : <EnvironmentMetricCard
              title="Nhiệt độ trung bình"
              value={temperatureSummary.value}
              unit="°C"
              precision={1}
              tone="coral"
              statusTone={temperatureSummary.tone}
              status={temperatureSummary.label}
              details={temperatureSummary.details}
              target={temperatureSummary.coverageNote}
            />}
          </Col>

          <Col xs={24} sm={12} xl={8}>
            {environmentQuery.isPending && !environmentQuery.data ? <Skeleton active paragraph={{ rows: 2 }} /> : <EnvironmentMetricCard
              title="Độ ẩm trung bình"
              value={humiditySummary.value}
              unit="%"
              precision={1}
              tone="teal"
              statusTone={humiditySummary.tone}
              status={humiditySummary.label}
              details={humiditySummary.details}
              target={humiditySummary.coverageNote}
            />}
          </Col>

          <Col xs={24} xl={8}>
            <EnvironmentMetricCard
              title="Tỷ lệ lấp đầy khay"
              value={summary.occupancyRate}
              unit="%"
              precision={1}
              tone="coral"
              statusTone="ok"
              status={
                summary.occupancyRate >= 50
                  ? 'Đang khai thác'
                  : 'Còn dư công suất'
              }
              target={`${summary.activeInUseTrays}/${summary.totalTrays} khay đang thuê`}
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
          {environmentQuery.isPending && !environmentQuery.data ? (
            <Skeleton active paragraph={{ rows: 6 }} />
          ) : environmentQuery.data ? (
            <EnvironmentChart
              data={chartFloors}
              from={environmentQuery.data?.from}
              to={environmentQuery.data?.to}
              bucketMs={environmentQuery.data?.bucketMs}
            />
          ) : null}
        </div>
      </section>

      {/* ── Cảnh báo gần đây ──────────────────────────────────────────── */}
      <RecentAlertsTable />
    </div>
  )
}
