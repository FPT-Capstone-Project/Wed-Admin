/**
 * EnvironmentMetricCard — thẻ chỉ số môi trường (Nhiệt độ / Độ ẩm).
 *
 * Refactor dùng `StatCard` từ shared/ui để đảm bảo nhất quán phân cấp thị giác
 * và không hardcode màu.
 *
 * `tone` giữ tương thích với nơi gọi; `statusTone` biểu diễn trạng thái
 * vận hành độc lập với loại chỉ số (nhiệt độ, độ ẩm, CO₂, ánh sáng).
 */
import { Tooltip } from 'antd'
import { StatCard, StatusBadge } from '../../../shared/ui'
import type { SemanticTone } from '../../../app/theme/tokens'
import { formatDecimal } from '../../../shared/utils/number-format'

type EnvironmentTone = 'coral' | 'teal'

interface EnvironmentMetricCardProps {
  title: string
  value: number | null
  unit: string
  tone: EnvironmentTone
  /** Operational health is independent of the telemetry category. */
  statusTone?: SemanticTone
  /** Nhãn trạng thái ngắn — "Ổn định", "Tối ưu", "An toàn". */
  status?: string
  /** Ngưỡng mục tiêu hiển thị dưới giá trị. */
  target?: string
  precision?: number
}

export function EnvironmentMetricCard({
  title,
  value,
  unit,
  tone,
  statusTone = 'neutral',
  status,
  target,
}: EnvironmentMetricCardProps) {
  const formattedValue = formatDecimal(value)
  const explanation = [title, `${formattedValue}${value == null ? '' : unit}`, status,
    target].filter(Boolean).join('. ')

  return (
    <Tooltip title={explanation} trigger={['hover', 'focus']}>
    <div className={`dashboard-environment-metric${status ? '' : ' dashboard-environment-reading'}`} tabIndex={0} aria-label={explanation} style={{ height: '100%' }}>
    <StatCard
      title={title}
      value={formattedValue}
      suffix={unit}
      tone={status ? statusTone : tone === 'coral' ? 'warning' : 'info'}
      description={
          status ? <StatusBadge tone={statusTone} label={status} /> : target
      }
    />
    </div>
    </Tooltip>
  )
}
