import { useState } from 'react'
import { Flex, Image, Typography } from 'antd'
import type { HarvestImage } from '../api/harvest.api'
import { browserImageUrl } from '../../../shared/utils/image-url'

const unavailableImage = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="104" height="104"><rect width="100%" height="100%" fill="#F8FAFC"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" font-size="12" fill="#475569">Lỗi tải ảnh</text></svg>')}`

export function HarvestImageGallery({ images }: { images?: HarvestImage[] | null }) {
  const [current, setCurrent] = useState(0)
  const [open, setOpen] = useState(false)
  const photos = (Array.isArray(images) ? images : []).filter(
    image => typeof image?.url === 'string' && image.url.trim().length > 0,
  )

  if (!photos.length) return <Typography.Text type="secondary">Chưa có ảnh cân đo / thu hoạch</Typography.Text>

  return (
    <Image.PreviewGroup
      items={photos.map(image => browserImageUrl(image.url))}
      preview={{ open, current, onOpenChange: setOpen, onChange: setCurrent }}
    >
      <Flex gap={8} wrap>
        {photos.map((image, index) => (
          <button
            key={`${image.url}-${index}`}
            type="button"
            aria-label={`Xem ảnh cân đo / thu hoạch ${index + 1}`}
            onClick={() => { setCurrent(index); setOpen(true) }}
            style={{ padding: 0, border: '1px solid var(--mcms-border-soft)', borderRadius: 4, overflow: 'hidden', cursor: 'pointer', background: 'transparent' }}
          >
            <Image
              src={browserImageUrl(image.url)}
              alt={`Ảnh cân đo / thu hoạch ${index + 1}`}
              width={104}
              height={104}
              loading="lazy"
              preview={false}
              fallback={unavailableImage}
              style={{ objectFit: 'cover' }}
            />
          </button>
        ))}
      </Flex>
    </Image.PreviewGroup>
  )
}
