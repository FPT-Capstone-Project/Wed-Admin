export interface GalleryFilterOption {
  value: string
  label: string
}

export function galleryGroup(trayCode: string | null | undefined): string {
  return trayCode?.trim() ? `tray:${trayCode.trim()}` : 'spawn'
}

export function buildGalleryFilters(groups: readonly string[]): GalleryFilterOption[] {
  const counts = new Map<string, number>()
  for (const group of groups) counts.set(group, (counts.get(group) ?? 0) + 1)
  const options = [{ value: 'all', label: `Tất cả (${groups.length})` }]
  if (counts.has('spawn')) options.push({ value: 'spawn', label: `Kiểm tra phôi (${counts.get('spawn')})` })
  for (const group of [...counts.keys()].filter(key => key.startsWith('tray:')).sort((a, b) => a.localeCompare(b, 'vi', { numeric: true }))) {
    options.push({ value: group, label: `Khay ${group.slice(5)} (${counts.get(group)})` })
  }
  return options
}

