import { ChartFrame, ChartLegend, ChartTooltipSurface } from '../../../shared/ui/charts/ChartPrimitives'
import { chartTickStyle } from '../../../shared/ui/charts/chart-styles'
import { memo, useMemo, useState } from 'react'
import { Card, Col, Empty, Row, Segmented, Typography } from 'antd'
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { chartSeries, tones } from '../../../app/theme/tokens'
import { formatMeasurement } from '../../../shared/utils/measurement-format'
import type { EnvironmentChartFloor } from '../utils/environment-history.utils'
import { groupEnvironmentFloorsByRoom, roomMasterIdentifiers } from '../utils/environment-chart-groups.utils'
import type { EnvironmentFloorRoom, EnvironmentRoom } from '../utils/environment-chart-groups.utils'
import type { IotMaster } from '../../../types/iot'
import { formatRoomLabel } from '../../../shared/i18n/terms'
import { resolveEnvironmentDomain } from '../utils/environment-history.utils.ts'
import { climateAxis } from '../utils/climate-axis.utils'

/**
 * EnvironmentChart — biểu đồ giám sát môi trường theo tầng.
 *
 * ⚠ Nguồn dữ liệu: `GET /api/analytics/dashboard/environment-history`
 *   (một request cho **mọi** tầng) — xem `useEnvironmentHistory`.
 *
 * Mỗi tầng là **một** biểu đồ đường:
 *   - Trục tung **trái**  = nhiệt độ (°C) — đường liền, **đỏ**.
 *   - Trục tung **phải** = độ ẩm (%RH) — đường **đứt**, **xanh dương**.
 *   - Trục hoành        = thời gian (bucket 15 phút), nhãn `HH:mm` kiểu vi-VN.
 *
 * ⚠ Màu chữ trong tooltip **theo đúng màu đường** (`chartSeries`) ⇒ nhận diện
 *   chỉ số bằng màu giống hệt đường vẽ, không dùng màu tone trạng thái
 *   (xanh lá "ổn") vốn dễ gây nhầm với màu đường.
 *
 * Mỗi metric được gộp theo bucket **bởi BE** (trung bình theo cảm biến rồi
 * trung bình đều giữa các cảm biến) ⇒ FE không cần gom lại lần nữa.
 */

/** Bucket mặc định của BE (15 phút) — dùng khi BE không trả kích thước bucket. */
const DEFAULT_BUCKET_MS = 15 * 60_000

const timeLabel = (value: number) => new Date(value).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })

export interface EnvironmentChartProps {
  /** Các tầng đã sẵn sàng để vẽ. */
  data?: EnvironmentChartFloor[]
  /** Đầu cửa sổ (epoch ms) do BE trả — domain trục hoành. */
  from?: number
  /** Cuối cửa sổ **exclusive** (epoch ms) do BE trả — domain trục hoành. */
  to?: number
  /**
   * Kích thước bucket (ms) do BE trả — mặc định 15 phút.
   *
   * ⚠ Dùng giá trị thật của BE để domain tính đúng bề rộng bucket cuối
   *   (BE có thể đổi bucket theo cấu hình ⇒ hardcode 15 phút sẽ lệch).
   */
  bucketMs?: number
  rooms?: EnvironmentRoom[]
  floorRooms?: EnvironmentFloorRoom[]
  masters?: IotMaster[]
}

export const EnvironmentChart = memo(function EnvironmentChart({ data = [], from, to, bucketMs, rooms = [], floorRooms = [], masters = [] }: EnvironmentChartProps) {
  const [selectedRoom, setSelectedRoom] = useState<number | null>(null)
  const groups = useMemo(() => groupEnvironmentFloorsByRoom(data, rooms, floorRooms), [data, rooms, floorRooms])
  const visibleGroups = selectedRoom == null ? groups : groups.filter(group => group.roomId === selectedRoom)
  if (!data.length) return <Empty description="Chưa có dữ liệu tầng" />
  return <>
    {groups.length > 1 && <div style={{ marginBottom: 16, overflowX: 'auto' }}>
      <Segmented<number | null> aria-label="Lọc biểu đồ theo phòng nuôi" value={selectedRoom}
        onChange={setSelectedRoom} options={[{ label: 'Tất cả phòng', value: null }, ...groups.map(group => ({ label: formatRoomLabel(group.roomName, null, group.roomId), value: group.roomId }))]} />
    </div>}
    {!visibleGroups.length ? <Empty description="Phòng này chưa có dữ liệu tầng" /> : visibleGroups.map(group =>
      <section key={group.roomId ?? 'unknown-room'} aria-label={group.roomName} style={{ marginBottom: 24 }}>
        <Typography.Title level={4} style={{ marginBottom: 12 }}>
          {formatRoomLabel(group.roomName, null, group.roomId)}{roomMasterIdentifiers(group.roomId, masters).map(identifier => ` (${identifier})`).join('')}
        </Typography.Title>
        <Row gutter={[12, 12]}>
          {group.floors.map(floor => <Col xs={24} lg={12} key={floor.floorId}>
            <FloorChart floor={floor} from={from} to={to} bucketMs={bucketMs} />
          </Col>)}
        </Row>
      </section>,
    )}
  </>
})

function ClimateHistoryTooltip({ active, payload }: {
  active?: boolean
  payload?: ReadonlyArray<{ payload?: { timestamp: number; temperature: number | null; humidity: number | null } }>
}) {
  const point = payload?.[0]?.payload
  if (!active || !point) return null
  return <ChartTooltipSurface>
    <strong>{timeLabel(point.timestamp)}</strong>
    {(['temperature', 'humidity'] as const).map(metric => {
      const unit = metric === 'temperature' ? '°C' : '%RH'
      const value = point[metric]

      return <div key={metric}>
        <span style={{ color: value == null ? tones.muted.text : chartSeries[metric] }}>
          {metric === 'temperature' ? 'Nhiệt độ' : 'Độ ẩm'}: {formatMeasurement(value)}{value != null && unit}
        </span>
      </div>
    })}
  </ChartTooltipSurface>
}

const FloorChart = memo(function FloorChart({ floor, from, to, bucketMs }: { floor: EnvironmentChartFloor; from?: number; to?: number; bucketMs?: number }) {
  const points = floor.points
  const hasData = points.some(point => point.temperature != null || point.humidity != null)

  // Domain trục Y suy ra từ dữ liệu thật (bước 1/2/5×10ⁿ) — không hardcode.
  const temperatureAxis = useMemo(() => climateAxis(points.map(point => point.temperature)), [points])
  const humidityAxis = useMemo(() => climateAxis(points.map(point => point.humidity)), [points])

  /**
   * Trục hoành là thang số thực (epoch ms).
   *
   * ⚠ Domain được **hợp nhất** giữa cửa sổ BE (`from`/`to`) và dữ liệu thực
   *   tế (điểm đầu / điểm cuối) — xem `resolveEnvironmentDomain`.
   *
   *   - Nhờ vậy đường biểu diễn trải hết bề ngang, kể cả bucket cuối không
   *     có dữ liệu (trục không bị co lại theo dữ liệu).
   *   - Và khi BE trả **điểm mới hơn mốc `to`** (đọc trễ, cache BE, lệch đồng
   *     hồ server) ⇒ điểm đó **không bị cắt** ra ngoài trục ⇒ chart tự kéo
   *     dài thay vì đứng hình ở mốc cũ.
   */
  const xDomain = useMemo<[number, number]>(
    () =>
      resolveEnvironmentDomain(
        from,
        to,
        bucketMs ?? DEFAULT_BUCKET_MS,
        points,
      ),
    [from, to, bucketMs, points],
  )

  return <Card size="small" className="environment-chart-card" style={{ height: '100%' }} title={floor.floorName}>
    {!hasData && <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có dữ liệu cảm biến" />}
    {<ChartFrame empty={!hasData} label={`${floor.floorName}: nhiệt độ và độ ẩm trong 24 giờ, trung bình mỗi 15 phút; đường đứt là độ ẩm, khoảng trống là thiếu dữ liệu.`}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={points} margin={{ top: 12, right: 4, bottom: 4, left: 0 }}>
            <CartesianGrid stroke="var(--mcms-border)" strokeDasharray="3 3" />
            <XAxis dataKey="timestamp" type="number" domain={xDomain} tickFormatter={timeLabel} minTickGap={45} tick={chartTickStyle} />
            <YAxis yAxisId="temperature" {...temperatureAxis} width={48} tickFormatter={formatMeasurement} unit="°C" tick={chartTickStyle} />
            <YAxis yAxisId="humidity" {...humidityAxis} orientation="right" width={64} tickFormatter={formatMeasurement} unit="%RH" tick={chartTickStyle} />
            <Tooltip content={props => <ClimateHistoryTooltip active={props.active} payload={props.payload} />} />
            <Legend content={() => <ChartLegend items={[
                { key: 'temperature', label: 'Nhiệt độ (°C)', color: chartSeries.temperature },
                { key: 'humidity', label: 'Độ ẩm (%RH)', color: chartSeries.humidity, dashed: true },
              ]} />} />
            <Line
              yAxisId="temperature"
              dataKey="temperature"
              name="Nhiệt độ (°C)"
              stroke={chartSeries.temperature}
              type="monotone"
              dot={false}
              activeDot={{ r: 4 }}
              strokeWidth={2}
              connectNulls={false}
              isAnimationActive={false}
            />
            <Line
              yAxisId="humidity"
              dataKey="humidity"
              name="Độ ẩm (%RH)"
              stroke={chartSeries.humidity}
              strokeDasharray="4 4"
              type="monotone"
              dot={false}
              activeDot={{ r: 4 }}
              strokeWidth={2}
              connectNulls={false}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </ChartFrame>}
  </Card>
})
