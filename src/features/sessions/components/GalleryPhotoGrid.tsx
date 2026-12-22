import { GalleryFilters } from '../../../shared/ui/GalleryFilters'
import { buildGalleryFilters, galleryGroup } from '../../../shared/utils/gallery-filters'
import { useState } from 'react'
import { Flex, Image, Tooltip } from 'antd'
import dayjs from 'dayjs'
import { tokens } from '../../../app/theme/tokens'
import type { SessionGalleryPhoto } from '../types/session-gallery.types'
import { browserImageUrl } from '../../../shared/utils/image-url'

interface GalleryPhotoGridProps {
  photos: readonly SessionGalleryPhoto[]
  /** Bấm vào ảnh — dùng để mở modal xem đầy đủ. */
  onSelect?: (photo: SessionGalleryPhoto, group: string) => void
}

/**
 * Lưới thumbnail ảnh kiểm tra — **read-only**.
 *
 * ⚠ Dùng cho tab "Thư viện ảnh" của màn Phiên (tóm tắt nhanh), modal
 *   `SessionGalleryModal` mới là nơi xem đầy đủ (có phân trang/kếo).
 */
export function GalleryPhotoGrid({
  photos,
  onSelect,
}: GalleryPhotoGridProps) {
  const [group, setGroup] = useState('all')
  const options = buildGalleryFilters(photos.map(photo => galleryGroup(photo.trayLabel)))
  const visible = photos.filter(photo => group === 'all' || galleryGroup(photo.trayLabel) === group)
  return (
    <div>
    <GalleryFilters options={options} value={group} onChange={setGroup} />
    <Flex gap={8} wrap>
      {visible.map((photo) => {
        const title = [
          photo.takenAt
            ? dayjs(photo.takenAt).format('DD/MM/YYYY HH:mm')
            : null,
          photo.trayLabel ? `Khay ${photo.trayLabel}` : null,
          photo.caption,
        ]
          .filter(Boolean)
          .join(' · ')

        const content = (
          <Image
            src={browserImageUrl(photo.url)}
            alt={title || 'Ảnh kiểm tra'}
            width={84}
            height={84}
            loading="lazy"
            preview={false}
            style={{ objectFit: 'cover', borderRadius: tokens.radius.sm }}
          />
        )

        return (
          <Tooltip key={photo.sourceUrl} title={title}>
            <span
              role={onSelect ? 'button' : undefined}
              tabIndex={onSelect ? 0 : undefined}
              onClick={onSelect ? () => onSelect(photo, group) : undefined}
              onKeyDown={
                onSelect
                  ? (event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault()
                        onSelect(photo, group)
                      }
                    }
                  : undefined
              }
              style={{
                display: 'inline-block',
                borderRadius: tokens.radius.sm,
                overflow: 'hidden',
                border: '1px solid var(--mcms-border-soft)',
                cursor: onSelect ? 'pointer' : 'default',
              }}
            >
              {content}
              <span style={{ display: 'block', width: 84, padding: 4, fontSize: 11, overflowWrap: 'anywhere' }}>
                <span style={{ display: 'block' }}>{photo.takenAt ? dayjs(photo.takenAt).format('DD/MM/YYYY') : '—'}</span>
                {photo.trayLabel || 'Phôi'}
              </span>
            </span>
          </Tooltip>
        )
      })}
    </Flex>
    </div>
  )
}
