import {
  HistoryOutlined,
  LineChartOutlined,
  ReloadOutlined,
} from '@ant-design/icons'
import {
  Alert,
  Button,
  Descriptions,
  Empty,
  Flex,
  Segmented,
  Skeleton,
  Tag,
  Typography,
} from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { useMemo, useState } from 'react'
import { DataTable } from '../../../shared/ui/DataTable'
import { formatMeasurement } from '../../../shared/utils/measurement-format'
import { SESSION_GROWTH_STAGE_DICTIONARY } from '../../../shared/i18n/status/session'
import { statusLabel } from '../../../shared/i18n/status/registry'
import { useSessionEnvironmentReport } from '../hooks/useSessionEnvironmentHistory'
import { filterReportRecords, reportRecords, reportClimatePoints, reportDailyAverages, REPORT_FLOOR_LABEL } from '../utils/session-report.utils'
import {
  useSessionDeviceCycles,
  useSessionFloorMappings,
} from '../hooks/useSessionDeviceActivity'
import type { SessionEnvironmentRecord } from '../types/session-environment-history.types'
import type { CultivationSessionStatus } from '../types/session.types'
import {
  buildFloorLabelMap,
  collectMappedFloorIds,
  filterSessionFloorMappings,
  type SessionFloorKey,
} from '../utils/session-floor-matching.utils'
import {
  resolveSessionChartAnchor,
  type SessionSensorTimeRange,
} from '../utils/session-sensor-aggregation.utils'
import { SessionDeviceCycleTable } from './SessionDeviceCycleTable'
import { SessionMappedFloorList } from './SessionMappedFloorList'
import { SessionSensorChart } from './SessionSensorChart'
import { resolveApiErrorMessage } from '../../../shared/api/error-mapper'

/** Sub-tab bên trong tab "Lịch sử IoT". */
type IoTHistoryView = 'sensors' | 'commands'

/**
 * Số bản ghi tối đa hiển thị trong bảng "Dữ liệu cảm biến chi tiết".
 *
 * ⚠ BE đã **gộp sẵn 10 phút/tầng** ⇒ 1 phiên (15–20 ngày) chỉ có vài nghìn
 *   bản ghi ⇒ không còn rủi ro "hàng trăm nghìn" như khi đọc dữ liệu thô.
 *   Ta vẫn giới hạn ở **200 bản ghi mới nhất** cho bảng để dễ đọc.
 */


const VIEW_OPTIONS: Array<{ value: IoTHistoryView; label: string }> = [
  { value: 'sensors', label: 'Cảm biến' },
  { value: 'commands', label: 'Lệnh thiết bị' },
]

const DATE_TIME_FMT = new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
})

function fmtDateTime(value: string | null | undefined): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return DATE_TIME_FMT.format(date)
}

/**
 * Nhãn tiếng Việt cho giai đoạn canh tác — lấy từ **module trung tâm**
 * (khớp `components/admin-session-status.config.ts`).
 */
const GROWTH_STAGE_LABEL: Record<string, string> = {
  ...Object.fromEntries(
    Object.entries(SESSION_GROWTH_STAGE_DICTIONARY).map(([key, value]) => [
      key,
      value.label,
    ]),
  ),
  UNKNOWN: 'Chưa ghi nhận',
}

/**
 * Nhãn giai đoạn **an toàn** — enum lạ của BE không bao giờ lộ ra UI.
 */
function growthStageLabel(value: string | null | undefined): string {
  if (!value) return '—'
  if (value === 'UNKNOWN') return GROWTH_STAGE_LABEL.UNKNOWN
  return statusLabel(SESSION_GROWTH_STAGE_DICTIONARY, value, GROWTH_STAGE_LABEL[value] ?? value)
}

export interface SessionIoTHistoryTabProps {
  sessionId: number | null
  /** Tầng của các khay được gán — nguồn chuẩn của các tầng thuộc phiên. */
  fallbackFloorIds: number[]
  /** Đầu phiên (ISO 8601) — dùng lọc nhật ký thiết bị theo đúng khoảng phiên. */
  sessionStart?: string | null
  /** Cuối phiên (ISO 8601) — `null` nghĩa là phiên đang chạy. */
  sessionEnd?: string | null
  /**
   * Trạng thái phiên — dùng để biết phiên đã kết thúc hay chưa.
   *
   * ⚠ **Quan trọng**: phiên đã kết thúc thì biểu đồ phải neo về **cuối
   *   phiên** thay vì `now` (xem `resolveSessionChartAnchor`).
   */
  sessionStatus?: CultivationSessionStatus | null
  /**
   * Khoá tầng của phiên — dùng để khớp với danh sách tầng của BE.
   *
   * ⚠ Khi BE **không** trả `floor_id` trong `/api/iot/floors`, ta cần thêm
   *   `room_id` + `floor_number` + `floor_name` để khớp tầng (xem
   *   `utils/session-floor-matching.utils.ts`).
   */
  floorKeys?: SessionFloorKey[]
}

/**
 * Tab "Lịch sử IoT" của phiên canh tác — **100% READ-ONLY**.
 *
 * ## Phân tách trách nhiệm 2 API
 *
 * | Sub-tab           | Endpoint                                       | Nội dung                       |
 * |-------------------|------------------------------------------------|--------------------------------|
 * | **Cảm biến**     | `GET /api/environment-history/sessions/{id}`    | Nhiệt độ + độ ẩm (biểu đồ + bảng) |
 * | **Lệnh thiết bị** | `GET /api/iot/floors/{floorId}/auto-control/logs` | Nhật ký chu kỳ bật/tắt thiết bị |
 *
 * ⚠ **Vì sao đổi API?**
 *   BE đã **gỡ bỏ** nhóm `/api/cultivation-sessions/admin/{sessionId}/iot-history`
 *   (commit `4e136253` — "xóa xem lịch sử iot của từng phiên trồng") ⇒ cả
 *   `/iot-history` lẫn `/iot-history/sensors` đều trả **404**.
 *
 *   - Dữ liệu cảm biến nay nằm ở nhóm **Environment History**
 *     (`/api/environment-history/sessions/{sessionId}`), đã **gộp sẵn 10
 *     phút/tầng** bởi BE ⇒ 1 request phủ trọn cửa sổ thay vì hàng trăm
 *     trang dữ liệu thô.
 *   - Nhật ký lệnh thiết bị nay nằm ở `iot_auto_control_logs`, đọc **theo
 *     tầng** ⇒ ta gộp log của các tầng thuộc phiên rồi lọc theo khoảng thời
 *     gian của phiên.
 *
 * ⚠ Chỉ gọi API của sub-tab đang mở ⇒ không tải thừa khi user vừa mở drawer.
 */
export function SessionIoTHistoryTab({
  sessionId,
  fallbackFloorIds,
  sessionStart,
  sessionEnd,
  sessionStatus = null,
  floorKeys = [],
}: SessionIoTHistoryTabProps) {
  const [view, setView] = useState<IoTHistoryView>('sensors')

  /**
   * Khoảng thời gian của biểu đồ — **mặc định 1 giờ**.
   *
   * ⚠ State nằm ở component cha (không phải trong `SessionSensorChart`) vì mốc
   *   thời gian quyết định **dữ liệu nào được kéo từ API** ⇒ đổi mốc phải
   *   kích hoạt fetch lại, không chỉ re-render.
   */
  const [rangeSelection, setRangeSelection] = useState<{ sessionId: number | null; range: SessionSensorTimeRange | 'session' } | null>(null)

  /**
   * ⚠ Phiên đã **kết thúc** hay chưa?
   *
   *   `COMPLETED` / `CANCELLED` ⇒ dữ liệu nằm trong quá khứ ⇒ biểu đồ phải
   *   neo về cuối phiên thay vì `now`.
   */
  const sessionEnded =
    sessionStatus === 'COMPLETED' || sessionStatus === 'CANCELLED'
  const timeRange = rangeSelection?.sessionId === sessionId ? rangeSelection.range : sessionEnded ? 'session' : '24h'
  const setTimeRange = (range: SessionSensorTimeRange | 'session') => setRangeSelection({ sessionId, range })
  const reportQuery = useSessionEnvironmentReport(sessionId, view === 'sensors')

  /**
   * ⚠ **Tầng dùng cho biểu đồ** — lấy từ `trays[].floor_id` của endpoint quản
   *   trị (nguồn chuẩn của phiên).
   *
   *   Endpoint `environment-history` **đã giới hạn theo phiên** ⇒ trả về đúng
   *   các tầng thuộc phiên ⇒ không cần lọc thêm.
   *
   *   Ta vẫn giữ danh sách này để (1) gắn **nhãn tầng** cho tooltip biểu đồ và
   *   (2) làm căn cứ lấy nhật ký thiết bị ở sub-tab "Lệnh thiết bị".
   */

  // ─── Tầng đã map của hệ thống ──────────────────────────────────────────
  /*
   * ⚠ Danh sách tầng (`GET /api/iot/floors`) được dùng cho **cả 2** sub-tab:
   *   - "Cảm biến": gắn nhãn tầng cho tooltip biểu đồ.
   *   - "Lệnh thiết bị": lọc tầng **thuộc phiên** + lấy `floor_id` để gọi
   *     `GET /api/iot/floors/{floorId}/auto-control/logs`.
   *
   *   ⇒ Gọi **1 lần** cho cả tab (danh sách tầng rất nhỏ) ⇒ không tải thừa.
   */
  const {
    data: floorMappings,
    isLoading: mappingLoading,
  } = useSessionFloorMappings()

  /**
   * Nhãn tầng — tra theo `floor_id` để hiển thị "Tầng 1" (số tầng **thực tế**)
   * thay vì "Tầng #1" / ID database.
   *
   * ⚠ **Vì sao gộp 2 nguồn?**
   *   - BE map (`/api/iot/floors`): có `floor_number` + `floor_name` chuẩn,
   *     nhưng có thể **thiếu** `floor_id` (Swagger không khai báo cột này).
   *   - `trays[]` của phiên (`floorKeys`): có `floor_id` + `floor_number`,
   *     luôn có sẵn trong dữ liệu phiên.
   *   ⇒ Gộp cả hai ⇒ **luôn** map được `floor_id` → `floor_number` ⇒ không
   *     bao giờ rơi vào nhánh fallback in ID database.
   */
  const floorLabels = useMemo(() => {
    const labels = buildFloorLabelMap([
      ...(floorMappings ?? []),
      ...floorKeys,
    ])

    return labels
  }, [floorMappings, floorKeys])

  // A single report supplies all sensor views. Range changes only select cached buckets.
  const allRecords = useMemo(() => reportRecords(reportQuery.data), [reportQuery.data])
  const latestRecord = allRecords.find(record => record.temperature_avg != null || record.humidity_avg != null) ?? allRecords[0] ?? null
  const chartAnchorEnd = useMemo(() => resolveSessionChartAnchor({ sessionEnded, sessionEnd, latestRecord }), [sessionEnded, sessionEnd, latestRecord])
  const newestLoading = reportQuery.isLoading
  const newestFailed = reportQuery.isError
  const newestError = reportQuery.error
  const chartLoading = reportQuery.isLoading
  const chartFetching = reportQuery.isFetching
  const chartFailed = reportQuery.isError
  const chartError = reportQuery.error
  const chartReady = !reportQuery.isPending
  const selectedRecords = useMemo(() => filterReportRecords(allRecords, timeRange, chartAnchorEnd, new Date()), [allRecords, timeRange, chartAnchorEnd])
  const chartPoints = useMemo(() => reportClimatePoints(selectedRecords), [selectedRecords])
  const dailyData = useMemo(() => reportDailyAverages(sessionId ?? -1, allRecords), [sessionId, allRecords])

  const [sensorPage, setSensorPage] = useState(1)
  const sensorPageSize = 10

  // ─── Lệnh thiết bị (nhật ký theo tầng — lọc client-side) ─────────────
  const sessionWindow = useMemo(() => {
    const from = sessionStart ? Date.parse(sessionStart) : undefined
    /*
     * ⚠ **Không** dùng `Date.now()` trong render (React purity rule).
     *   Phiên chưa có `end_date` (đang canh tác) ⇒ không chặn trên ⇒ log tới
     *   hiện tại vẫn được lấy (đúng ý nghĩa "từ lúc bắt đầu phiên").
     */
    const parsedEnd = sessionEnd ? Date.parse(sessionEnd) : undefined
    // A terminal session without an end marker must fail closed; never use Date.now().
    const to = Number.isFinite(parsedEnd) ? parsedEnd : (sessionEnded ? from : undefined)
    return {
      from: Number.isFinite(from) ? from : undefined,
      to: Number.isFinite(to) ? to : undefined,
    }
  }, [sessionStart, sessionEnd])

  /**
   * ⚠ **Tầng đã map thuộc phiên** — khớp theo `floor_id` trước, fallback sang
   *   `room_id` + `floor_number` / thiết bị / tên khi BE không trả `floor_id`.
   *
   *   Xem `utils/session-floor-matching.utils.ts` để hiểu thứ tự ưu tiên.
   */
  const mappedFloors = useMemo(
    () => filterSessionFloorMappings(floorKeys, floorMappings ?? []),
    [floorKeys, floorMappings],
  )

  /**
   * ⚠ **Nhãn tầng cho bảng nhật ký thiết bị.**
   *
   *   ⚠ **Vì sao cần?**
   *     `floor_id` là khoá kỹ thuật trong DB (`cultivation_floors.floor_id` là
   *     SERIAL, đánh số theo thứ tự tạo — **không** theo thứ tự tầng).
   *     ⇒ Tầng "Tầng 2" có thể có `floor_id = 3` ⇒ in trực tiếp `floor_id`
   *       sẽ hiện "Tầng 3" ⇒ **sai**, lệch với thẻ tầng ở trên.
   *
   *   ⚠ Gộp **cả** tầng BE map (`mappedFloors`) lẫn tầng của các khay được
   *     gán (`floorKeys`) ⇒ luôn map được `floor_id` → `floor_number`, kể cả
   *     khi BE map thiếu `floor_id` hoặc thiếu `floor_number`.
   */
  const deviceFloorLabels = useMemo(
    () => buildFloorLabelMap([...mappedFloors, ...floorKeys]),
    [mappedFloors, floorKeys],
  )
  const deviceFloorBadgeLabels = useMemo(() => {
    const labels = new Map(deviceFloorLabels)
    for (const floor of mappedFloors) {
      if (floor.floorId == null) continue
      const base = labels.get(floor.floorId) ?? `Tầng ${floor.floorId}`
      labels.set(
        floor.floorId,
        `${base} · Master ${floor.masterId ?? '—'} · Node ${floor.nodeAddress ?? '—'}`,
      )
    }
    return labels
  }, [deviceFloorLabels, mappedFloors])

  /**
   * ⚠ **Tầng dùng để gọi endpoint nhật ký thiết bị.**
   *
   *   Ưu tiên `floor_id` mà BE map trong `/iot/floors` (đây mới là định danh
   *   đúng của tầng — `room_id` chỉ là phòng chứa tầng).
   *
   *   Fallback về `trays[].floor_id` của endpoint quản trị khi BE map không
   *   khớp được tầng nào (thiếu `floor_id` trong response `/api/iot/floors`).
   */
  const deviceFloorIds = useMemo(() => {
    const ids = collectMappedFloorIds(mappedFloors)
    if (ids.length > 0) return ids
    return fallbackFloorIds
  }, [mappedFloors, fallbackFloorIds])

  const {
    data: deviceCycles,
    isLoading: deviceLoading,
    isError: deviceFailed,
    error: deviceError,
    notes: deviceNotes,
    refetch: refetchDevices,
  } = useSessionDeviceCycles(
    view === 'commands' ? deviceFloorIds : [],
    sessionWindow,
    {
      enabled: view === 'commands',
      floorLabels: deviceFloorBadgeLabels,
    },
  )

  /**
   * ⚠ **Bản ghi cho bảng "Dữ liệu cảm biến chi tiết"**.
   *
   *   ⚠ Đã **lọc** theo đúng tầng của phiên (loại bản ghi của tầng khác) và
   *     **sort giảm dần** theo thời gian ⇒ dòng đầu tiên là bản ghi **MỚI
   *     NHẤT** ⇒ khớp với hộp "Chỉ số môi trường mới nhất" và biểu đồ.
   */
  const records = useMemo(
    () => selectedRecords,
    [selectedRecords],
  )

  // Session thresholds are independent of floor identity.
  const thresholdsByFloor = useMemo(() => new Map(), [])
  const reportThresholds = reportQuery.data?.thresholds
  const sharedThresholds = reportThresholds ? {
    tempMin: reportThresholds.temperatureMin, tempMax: reportThresholds.temperatureMax,
    humidityMin: reportThresholds.humidityMin, humidityMax: reportThresholds.humidityMax,
  } : null

  const recordColumns: ColumnsType<SessionEnvironmentRecord> = [
    {
      title: 'Khoảng thời gian',
      key: 'period',
      width: 170,
      render: (_, row) => (
        <Flex vertical gap={2}>
          <Typography.Text className="mcms-session-mono" style={{ fontSize: 12 }}>
            {fmtDateTime(row.period_start)}
          </Typography.Text>
          <Typography.Text
            className="mcms-session-mono"
            type="secondary"
            style={{ fontSize: 11 }}
          >
            → {fmtDateTime(row.period_end)}
          </Typography.Text>
        </Flex>
      ),
    },
    {
      title: 'Tầng',
      dataIndex: 'floor_id',
      key: 'floor_id',
      width: 110,
      /*
       * ⚠ **Dùng map `floorLabels`** để hiển thị **số tầng thực tế**
       *   (`Tầng ${floor_number}`) thay vì in trực tiếp `row.floor_id`.
       *
       *   `floor_id` là khoá kỹ thuật trong DB (SERIAL) ⇒ có thể khác số tầng
       *   (tầng "Tầng 2" có `floor_id = 3`) ⇒ in thẳng sẽ hiện "Tầng 3" ⇒ sai.
       */
      render: (value: number | null) => (
        <Typography.Text style={{ fontSize: 12 }}>
          {value != null
            ? (floorLabels.get(value) ?? `Tầng ${value}`)
            : REPORT_FLOOR_LABEL}
        </Typography.Text>
      ),
    },
    {
      title: 'Giai đoạn',
      dataIndex: 'growth_stage',
      key: 'growth_stage',
      width: 150,
      render: (value: string | null) => (
        <Tag color={value === 'UNKNOWN' ? 'default' : 'blue'} style={{ fontSize: 11 }}>
          {growthStageLabel(value)}
        </Tag>
      ),
    },
    {
      title: 'Nhiệt độ TB',
      dataIndex: 'temperature_avg',
      key: 'temperature_avg',
      width: 120,
      align: 'right',
      render: (value: number | null) => (
        <Typography.Text strong>
          {value != null ? `${formatMeasurement(value)}°C` : '—'}
        </Typography.Text>
      ),
    },
    {
      title: 'Độ ẩm TB',
      dataIndex: 'humidity_avg',
      key: 'humidity_avg',
      width: 120,
      align: 'right',
      render: (value: number | null) => (
        <Typography.Text strong>
          {value != null ? `${formatMeasurement(value)}%RH` : '—'}
        </Typography.Text>
      ),
    },
  ]

  const sensorsContent = (
    <Flex vertical gap={16}>
      {import.meta.env.DEV && reportQuery.data && (
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          DEV: Session #{sessionId}: {reportQuery.data.points.length} buckets (summary: {reportQuery.data.summary.bucketCount});
          first: {allRecords.at(-1)?.period_start ?? '-'}; last: {allRecords[0]?.period_end ?? '-'}.
        </Typography.Text>
      )}
      {chartFailed && (
        <Alert
          type="warning"
          showIcon
          title="Không tải được lịch sử cảm biến."
          description={resolveApiErrorMessage(
            chartError,
            'tải lịch sử cảm biến',
          )}
        />
      )}
        <>
          <SessionSensorChart
            key={sessionId}
            dailyData={dailyData}
            sharedReportThresholds={sharedThresholds}
            points={chartPoints ?? []}
            thresholdsByFloor={thresholdsByFloor}
            timeRange={timeRange}
            anchorEnd={chartAnchorEnd}
            onTimeRangeChange={setTimeRange}
            loading={chartFetching || !chartReady}
          />

          {/* ── Chỉ số mới nhất ─────────────────────────────────────── */}
          {latestRecord && (
            <Descriptions
              size="small"
              bordered
              column={{ xs: 1, sm: 2, lg: 4 }}
              title="Chỉ số môi trường mới nhất"
              items={[
                {
                  key: 'time',
                  label: 'Thời điểm',
                  children: (
                    <Typography.Text
                      className="mcms-session-mono"
                      style={{ fontSize: 12 }}
                    >
                      {fmtDateTime(latestRecord.period_start)}
                    </Typography.Text>
                  ),
                },
                {
                  key: 'floor',
                  label: 'Tầng',
                  /*
                   * ⚠ Dùng map `floorLabels` để hiện **số tầng thực tế**
                   *   ("Tầng 2") thay vì `floor_id` kỹ thuật ("Tầng 3") ⇒
                   *   khớp đúng với thẻ tầng ở tab "Tổng quan".
                   */
                  children:
                    latestRecord.floor_id != null
                      ? (floorLabels.get(latestRecord.floor_id) ??
                        `Tầng ${latestRecord.floor_id}`)
                      : REPORT_FLOOR_LABEL,
                },
                {
                  key: 'temp',
                  label: 'Nhiệt độ TB',
                  /*
                   * ⚠ `whiteSpace: 'nowrap'` ⇒ đơn vị "°C" / "%RH" không bị
                   *   rớt xuống dòng (chữ "C" / "H" nằm lọt dưới).
                   */
                  children:
                    latestRecord.temperature_avg != null ? (
                      <Typography.Text style={{ whiteSpace: 'nowrap' }}>
                        {formatMeasurement(latestRecord.temperature_avg)}°C
                      </Typography.Text>
                    ) : (
                      '—'
                    ),
                },
                {
                  key: 'humidity',
                  label: 'Độ ẩm TB',
                  children:
                    latestRecord.humidity_avg != null ? (
                      <Typography.Text style={{ whiteSpace: 'nowrap' }}>
                        {formatMeasurement(latestRecord.humidity_avg)}%RH
                      </Typography.Text>
                    ) : (
                      '—'
                    ),
                },
              ]}
            />
          )}

          {newestFailed && (
            <Alert
              type="warning"
              showIcon
              title="Không tải được bảng dữ liệu cảm biến."
              description={resolveApiErrorMessage(
                newestError,
                'tải bảng dữ liệu cảm biến',
              )}
            />
          )}
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {REPORT_FLOOR_LABEL}. Bucket: 10 phút. Bảng lọc theo khung thời gian đang chọn.
          </Typography.Text>
          {/*
            ⚠ **Đơn canh tác đã kết thúc** — biểu đồ neo về cuối đơn canh tác thay vì `now`
              ⇒ ghi chú lại để Admin không tưởng là lỗi hiển thị sai.
          */}
          {sessionEnded && (
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              Đơn canh tác đã kết thúc nên biểu đồ được neo về thời điểm dữ liệu cuối
              cùng
              {chartAnchorEnd
                ? ` (${fmtDateTime(new Date(chartAnchorEnd).toISOString())})`
                : ''}
              , không phải thời điểm hiện tại.
            </Typography.Text>
          )}
          <DataTable<SessionEnvironmentRecord>
            rowKey={(row) =>
              `${row.session_id ?? ''}-${row.floor_id ?? ''}-${row.period_start ?? ''}`
            }
            title="Dữ liệu cảm biến chi tiết"
            description={REPORT_FLOOR_LABEL}
            columns={recordColumns}
            dataSource={records}
            loading={newestLoading}
            pagination={{
              current: sensorPage,
              pageSize: sensorPageSize,
              /*
               * ⚠ **Phân trang client-side** trên lô bản ghi đã lọc theo tầng.
               *
               *   ⇒ Dòng đầu tiên của trang 1 **luôn là** bản ghi mới nhất ⇒
               *     khớp với hộp "Chỉ số môi trường mới nhất".
               */
              total: records.length,
              showSizeChanger: false,
              showTotal: (total) => `Tổng ${total} bản ghi`,
              onChange: setSensorPage,
            }}
            scroll={{ x: 720 }}
            emptyTitle="Chưa có dữ liệu cảm biến"
            emptyDescription="Đơn canh tác này chưa ghi nhận bản ghi môi trường nào. Dữ liệu được tổng hợp mỗi 10 phút khi thiết bị hoạt động trong suốt đơn canh tác."
          />
        </>
    </Flex>
  )

  const commandsContent = (
    <Flex vertical gap={16}>
      {sessionEnded && !sessionEnd && (
        <Alert
          type="warning"
          showIcon
          title="Thiếu mốc kết thúc phiên"
          description="Phiên đã hoàn thành nhưng API không trả sessionEnd/endAt hợp lệ; nhật ký thiết bị không được thả trôi sang các phiên sau."
        />
      )}
      {deviceFailed ? (
        <Alert
          type="warning"
          showIcon
          title="Không tải được nhật ký thiết bị."
          description={resolveApiErrorMessage(
            deviceError,
            'tải nhật ký thiết bị',
          )}
        />
      ) : deviceLoading && !deviceCycles ? (
        <Skeleton active paragraph={{ rows: 6 }} />
      ) : (
        <>
          <SessionMappedFloorList floors={mappedFloors} />
          <SessionDeviceCycleTable
            cycles={deviceCycles ?? []}
            loading={deviceLoading || mappingLoading}
            notes={deviceNotes}
          />
        </>
      )}
    </Flex>
  )

  return (
    <Flex vertical gap={16}>
      <Flex justify="space-between" align="center" gap={12} wrap>
        <Segmented<IoTHistoryView>
          value={view}
          onChange={(next) => {
            setView(next)
            setSensorPage(1)
          }}
          options={VIEW_OPTIONS.map((option) => ({
            value: option.value,
            label: (
              <span>
                {option.value === 'sensors' ? (
                  <LineChartOutlined aria-hidden="true" />
                ) : (
                  <HistoryOutlined aria-hidden="true" />
                )}{' '}
                {option.label}
              </span>
            ),
          }))}
        />
        <Button
          type="text"
          size="small"
          icon={<ReloadOutlined />}
          loading={chartFetching || deviceLoading}
          onClick={() => {
            if (view === 'sensors') {
              void reportQuery.refetch()
            } else {
              void refetchDevices()
            }
          }}
        >
          Tải lại
        </Button>
      </Flex>

      {view === 'sensors' ? sensorsContent : commandsContent}

      {view === 'sensors' &&
        !chartLoading &&
        !chartFailed &&
        chartReady &&
        (chartPoints?.length ?? 0) === 0 && (
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description={
              sessionEnded
                ? 'Đơn canh tác này không có dữ liệu cảm biến trong khoảng thời gian đã chọn. Dữ liệu môi trường được tổng hợp mỗi 10 phút khi thiết bị hoạt động trong suốt đơn canh tác.'
                : 'Đơn canh tác này chưa có lịch sử cảm biến. Dữ liệu môi trường được tổng hợp mỗi 10 phút khi thiết bị hoạt động trong suốt đơn canh tác.'
            }
          />
        )}
    </Flex>
  )
}
