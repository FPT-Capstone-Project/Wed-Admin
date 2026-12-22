import '../../../styles/media-industrial.css'
import { useState } from 'react'
import { PictureOutlined } from '@ant-design/icons'
import { tokens } from '../../../app/theme/tokens'
import { browserImageUrl } from '../../../shared/utils/image-url'

interface GrowthSnapshotThumbnailProps {
  /** URL ảnh thực tế trên Cloudinary hoặc rỗng (khi chưa tới ngày chụp) */
  src: string
  /** Alt text hiển thị khi ảnh tải xong hoặc fallback */
  alt: string
  /** CSS class tùy chỉnh cho phần tử <img> — phối hợp với CultivationBatchCard / BatchDailyPhotosModal */
  className?: string
  /** Gợi ý tải: lazy = true cho dải 7 thumbnail, eager = true cho ảnh chính */
  loading?: 'lazy' | 'eager'
  decoding?: 'async' | 'sync' | 'auto'
}

/**
 * Component thumbnail ảnh sinh trưởng có 3 tầng fallback:
 * 1. Nếu `src` rỗng → placeholder icon "Chưa chụp".
 * 2. Nếu `src` lỗi (Cloudinary 404, mạng chậm) → tự động chuyển sang placeholder xám sạch.
 * 3. Nếu `src` hợp lệ → render <img> bình thường.
 *
 * Tách thành component riêng để dùng chung giữa:
 *  - CultivationBatchCard (ảnh chính + dải 7 ngày)
 *  - BatchDailyPhotosModal (viewer chính + thumbnail strip)
 *  - BatchPlaybackModal (gallery filter)
 */
export function GrowthSnapshotThumbnail({
  src,
  alt,
  className,
  loading = 'lazy',
  decoding = 'async',
}: GrowthSnapshotThumbnailProps) {
  const imageSrc = browserImageUrl(src)
  const [failedSrc, setFailedSrc] = useState<string | null>(null)

  // Ảnh rỗng (chưa tới ngày) → render placeholder, không cần <img>
  if (!src) {
    return (
      <div className="growth-snapshot-placeholder" role="img" aria-label={`${alt} — Chưa có ảnh phôi`}
        style={{ color: tokens.color.textMuted, background: tokens.color.surfaceMuted }}>
        <PictureOutlined aria-hidden="true" />
        <span className="growth-snapshot-placeholder-label">Chưa có ảnh phôi</span>
      </div>
    )
  }

  // Ảnh đã lỗi (Cloudinary 404 hoặc network error) → placeholder xám
  if (failedSrc === imageSrc) {
    return (
      <div
        className={['growth-snapshot-placeholder', 'is-error', className]
          .filter(Boolean)
          .join(' ')}
        role="img"
        aria-label={`${alt} (không tải được ảnh)`}
        style={{ color: tokens.tone.danger.text, background: tokens.tone.danger.bg }}
      >
        <PictureOutlined aria-hidden="true" />
        <span className="growth-snapshot-placeholder-label">Ảnh lỗi tải</span>
      </div>
    )
  }

  return (
    <img
      key={imageSrc}
      src={imageSrc}
      alt={alt}
      className={['mcms-growth-snapshot', className].filter(Boolean).join(' ')}
      loading={loading}
      decoding={decoding}
      onError={() => setFailedSrc(imageSrc)}
    />
  )
}
