/** Ask Cloudinary to deliver HEIC/HEIF sources as browser-compatible JPEGs. */
export function browserImageUrl(src: string): string {
  try {
    const url = new URL(src)
    if (url.protocol !== 'https:' || url.hostname !== 'res.cloudinary.com') return src
    if (!/\.(heic|heif)$/i.test(url.pathname)) return src
    const marker = '/image/upload/'
    const index = url.pathname.indexOf(marker)
    if (index < 0) return src
    const insertAt = index + marker.length
    // Signed delivery URLs cannot be changed without generating a new signature.
    if (url.pathname.slice(insertAt).startsWith('s--')) return src
    return src.replace(marker, `${marker}f_jpg/`)
  } catch {
    return src
  }
}
