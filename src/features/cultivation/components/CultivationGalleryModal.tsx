import { GalleryFilters } from '../../../shared/ui/GalleryFilters'
import { useQuery } from '@tanstack/react-query'
import { orderAuditApi } from '../../orders/api/order-audit.api'
import { QueryFeedback } from '../../../shared/ui/QueryFeedback'
import type { CultivationPhoto } from '../types/cultivation.types'
import { buildGalleryFilters, galleryGroup } from '../../../shared/utils/gallery-filters'
import { LeftOutlined,RightOutlined } from '@ant-design/icons'
import { Button,Empty,Modal,Typography } from 'antd'
import dayjs from 'dayjs'
import { useEffect,useRef,useState } from 'react'
import { MetadataBadge } from '../../../shared/ui'
import type { CultivationBatch } from '../types/cultivation.types'
import { GrowthSnapshotThumbnail } from './GrowthSnapshotThumbnail'

interface CultivationGalleryModalProps {
  batch: CultivationBatch | null
  open: boolean
  onCancel: () => void
}

/**
 * Thư viện ảnh kiểm tra phôi — **read-only**.
 *
 * Ảnh từ lịch sử kiểm tra phôi và kiểm tra khay, dùng chung timeline với KPI.
 *   Không có nút upload / xoá / ghi chú.
 */
export function CultivationGalleryModal({
  batch,
  open,
  onCancel,
}: CultivationGalleryModalProps) {
  const orderId = batch?.orderId
  const harvestQuery = useQuery({
    queryKey: ['orders', orderId, 'harvest-history'],
    queryFn: () => orderAuditApi.harvests(orderId!),
    enabled: open && orderId != null && orderId > 0,
    staleTime: 30_000,
  })
  const harvestPhotos: CultivationPhoto[] = (harvestQuery.data?.harvests ?? [])
    .filter(entry => entry.session_id === batch?.id)
    .flatMap(entry => {
      const harvest = entry.harvest
      if (!harvest || !Array.isArray(harvest.images)) return []
      return harvest.images.flatMap((image, index) => {
        if (typeof image?.url !== 'string' || !image.url.trim()) return []
        return [{
          id: `harvest-${harvest.harvest_id}-${index}`,
          source: 'harvest' as const,
          url: image.url,
          timestamp: image.uploaded_at && dayjs(image.uploaded_at).isValid() ? image.uploaded_at : null,
          caption: `Thu hoạch · Đợt #${harvest.harvest_id}`,
          growthStage: null,
          trayCode: null,
        }]
      })
    })
  const allPhotos = [...(batch?.photos ?? []), ...harvestPhotos]
  const photoGroup = (photo: CultivationPhoto) => photo.source === 'harvest' ? 'harvest' : galleryGroup(photo.trayCode)
  const [groupFilter, setGroupFilter] = useState('all')
  const photos = allPhotos.filter(photo => groupFilter === 'all' || photoGroup(photo) === groupFilter)
  const filterOptions = buildGalleryFilters(allPhotos.map(photoGroup))
  if (harvestPhotos.length) filterOptions.push({ value: 'harvest', label: `Ảnh thu hoạch (${harvestPhotos.length})` })
  const viewerRef = useRef<HTMLDivElement>(null)

  const [activeIndex, setActiveIndex] = useState(0)

  const batchId = batch?.id ?? null

  // Reset về ảnh đầu tiên khi đổi mẻ — so sánh trong render để tránh
  // setState trong effect (cascading render).
  const [prevState, setPrevState] = useState({ open, batchId })
  if (prevState.open !== open || prevState.batchId !== batchId) {
    setPrevState({ open, batchId })
    if (open) {
      setActiveIndex(0)
      setGroupFilter('all')
    }
  }

  useEffect(() => {
    if (!open) return
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'ArrowLeft') {
        setActiveIndex((index) => Math.max(0, index - 1))
      }
      if (event.key === 'ArrowRight') {
        setActiveIndex((index) => Math.min(photos.length - 1, index + 1))
      }
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [open, photos.length])

  const safeIndex = Math.max(0, Math.min(activeIndex, Math.max(0, photos.length - 1)))
  const activePhoto = photos[safeIndex]

  return (
    <Modal
      className="batch-daily-photos-modal"
      open={open}
      onCancel={onCancel}
      footer={null}
      width={760}
      centered
      destroyOnHidden
      title={
        <span className="batch-daily-modal-title">

          Thư viện ảnh mẻ nấm
        </span>
      }
    >
      {batch && (
        <div className="batch-daily-modal-context">
          <div>
            <Typography.Text strong style={{ fontSize: 15 }}>
              Mẻ {batch.batchCode}
            </Typography.Text>
            <Typography.Text type="secondary">
              {' '}
              · {batch.mushroomType} · Khách: {batch.tenantName}
            </Typography.Text>
          </div>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {photos.length} ảnh kiểm tra phôi, khay và thu hoạch
          </Typography.Text>
        </div>
      )}

      <GalleryFilters options={filterOptions} value={groupFilter} onChange={value => { setGroupFilter(value); setActiveIndex(0) }} />
      {open && orderId != null && orderId > 0 && <QueryFeedback query={harvestQuery} />}
      {photos.length === 0 ? (
        <Empty description="Chưa có ảnh trong nhóm này." />
      ) : (
        <>
          <div className="batch-daily-viewer" ref={viewerRef}>
            <GrowthSnapshotThumbnail
              key={activePhoto?.id}
              src={activePhoto?.url ?? ''}
              alt={activePhoto?.caption || `Ảnh mẻ nấm ${photos.length - safeIndex}`}
              loading="eager"
              className="batch-daily-main-image"
            />

            <div className="batch-daily-viewer-label">
              <MetadataBadge label={activePhoto?.caption ?? ''} />
              <strong>
                Ảnh {photos.length - safeIndex} / {photos.length}
                {activePhoto?.timestamp
                  ? ` — ${dayjs(activePhoto.timestamp).format('DD/MM/YYYY HH:mm')}`
                  : ''}
              </strong>
            </div>

            <Button
              type="text"
              className="batch-daily-nav batch-daily-nav--prev"
              icon={<LeftOutlined />}
              disabled={safeIndex === 0}
              onClick={() => setActiveIndex((index) => Math.max(0, index - 1))}
              aria-label="Ảnh trước"
            />
            <Button
              type="text"
              className="batch-daily-nav batch-daily-nav--next"
              icon={<RightOutlined />}
              disabled={safeIndex >= photos.length - 1}
              onClick={() =>
                setActiveIndex((index) => Math.min(photos.length - 1, index + 1))
              }
              aria-label="Ảnh sau"
            />
          </div>

          <div
            className="batch-daily-thumbs"
            role="list"
            aria-label="Chọn ảnh mẻ nấm"
          >
            {photos.map((photo, index) => (
              <button
                key={photo.id}
                type="button"
                role="listitem"
                className={`batch-daily-thumb ${index === safeIndex ? 'is-active' : ''}`}
                onClick={() => {
                  setActiveIndex(index)
                  requestAnimationFrame(() =>
                    viewerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
                  )
                }}
                aria-label={photo.caption || `Ảnh mẻ nấm ${photos.length - index}`}
                aria-pressed={index === safeIndex}
              >
                <GrowthSnapshotThumbnail
                  src={photo.url}
                  alt={photo.caption || `Ảnh mẻ nấm ${photos.length - index}`}
                />
                <span className="batch-daily-thumb-label">
                  <strong>Ảnh {photos.length - index}</strong>
                  <small>
                    {photo.timestamp
                      ? dayjs(photo.timestamp).format('DD/MM')
                      : '—'}
                  </small>
                  <small style={{ overflowWrap: 'anywhere' }}>{photo.source === 'harvest' ? photo.caption : photo.trayCode || 'Phôi'}</small>
                </span>
              </button>
            ))}
          </div>
        </>
      )}
    </Modal>
  )
}
