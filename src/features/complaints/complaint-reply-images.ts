import type { ComplaintReply } from './complaint.types'

/** Accept the URL arrays and attachment objects used by complaint API variants. */
export function complaintReplyImages(reply: ComplaintReply): string[] {
  const sources = [reply.image_urls, reply.imageUrls, reply.images, reply.attachments, reply.media_url]
  const urls = sources.flatMap(source => Array.isArray(source) ? source : source == null ? [] : [source])
    .map((entry: unknown) => {
      if (typeof entry === 'string') return entry.trim()
      if (!entry || typeof entry !== 'object') return ''
      const attachment = entry as Record<string, unknown>
      const url = attachment.url ?? attachment.image_url ?? attachment.imageUrl ?? attachment.media_url ?? attachment.secure_url
      return typeof url === 'string' ? url.trim() : ''
    })
    .filter(Boolean)
  return [...new Set(urls)]
}
