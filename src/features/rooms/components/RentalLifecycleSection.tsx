import { Progress, Typography } from 'antd'
import { MUSHROOM_GROWTH_PHASE_DICTIONARY } from '../../../shared/i18n/status/session'
import type { TrayRental } from '../../../types/room.types'
import { formatSessionProgress } from '../../sessions/utils/session-progress.utils'
import { resolveSessionPhase } from '../../sessions/utils/session-state.utils'
import type { RentalLifecycleMetrics } from '../utils/tray-rental.utils'
import { formatRentalDate } from '../utils/tray-rental.utils'
import { StatusBadge } from '../../../shared/ui/StatusBadge'

interface RentalLifecycleSectionProps {
  batchId: string | null
  rental: TrayRental
  lifecycle: RentalLifecycleMetrics
  growthStage?: string | null
  growthProgress?: number | null
  sessionStatus?: string
  harvestReady?: boolean
  hideHeading?: boolean
}

export function RentalLifecycleSection({
  batchId,
  rental,
  lifecycle,
  growthStage,
  growthProgress,
  sessionStatus,
  harvestReady = false,
  hideHeading = false,
}: RentalLifecycleSectionProps) {
  const phase = resolveSessionPhase(growthStage, sessionStatus, harvestReady)
  const label = phase ? MUSHROOM_GROWTH_PHASE_DICTIONARY[phase].label : 'Chưa cập nhật'
  const percent = growthProgress ?? null
  const contactText = (value: string | null | undefined) => {
    const text = value?.trim()
    return text && text !== '—' && text !== '-' ? text : null
  }
  const phone = contactText(rental.tenantPhone)
  const address = contactText(rental.tenantAddress)
  const variety = contactText(rental.mushroomVariety)

  return (
    <section
      className="tray-detail-section lifecycle-section"
      aria-labelledby={hideHeading ? undefined : 'rental-lifecycle-heading'}
    >
      {!hideHeading && <div className="tray-section-heading">

        <div>
          <Typography.Title id="rental-lifecycle-heading" level={4}>
            Thông tin mẻ & khách hàng
          </Typography.Title>
          <Typography.Text type="secondary">
            Chu kỳ mẻ trồng {batchId ?? 'chưa định danh'}
          </Typography.Text>
        </div>
      </div>}

      <div className="tenant-detail-block">

        <div className="tenant-detail-copy">
          <span className="tray-detail-label">Khách thuê</span>
          <strong>{rental.tenantName}</strong>
          {phone && <span className="tenant-contact-line">{phone}</span>}
          {address && <span className="tenant-contact-line">{address}</span>}
          {!phone && !address && <Typography.Text type="secondary">Chưa cập nhật thông tin liên hệ</Typography.Text>}
        </div>
      </div>

      <div className="lifecycle-progress-block">
        <div className="lifecycle-progress-copy">
          <span>Giai đoạn sinh trưởng từ Farm OP</span>
          <strong>{label}{percent != null ? ` · ${formatSessionProgress(percent)}` : ''}</strong>
        </div>
        <Progress percent={percent ?? 0} showInfo={false} aria-label={`${label}: ${formatSessionProgress(percent)}`} />
      </div>

      <dl className="rental-detail-grid">
        <div>
          <dt>Loại nấm trồng</dt>
          <dd>
            <strong>{rental.mushroomType}</strong>
            {variety && <span>{variety}</span>}
          </dd>
        </div>
        <div>
          <dt>Thời hạn gói thuê {lifecycle.packageOverdueDays > 0 && <StatusBadge label="Hết hạn gói thuê" tone="warning" />}</dt>
          <dd>
            <strong>
              {lifecycle.packageDurationDays} ngày (
              {formatRentalDate(rental.startDate)} -{' '}
              {formatRentalDate(rental.packageEndDate)})
            </strong>
          </dd>
        </div>
      </dl>
    </section>
  )
}
