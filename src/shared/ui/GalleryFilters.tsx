import { Button, Flex } from 'antd'

import type { GalleryFilterOption } from '../utils/gallery-filters'

export function GalleryFilters({ options, value, onChange }: {
  options: readonly GalleryFilterOption[]
  value: string
  onChange: (value: string) => void
}) {
  return <Flex gap={8} wrap role="group" aria-label="Lọc ảnh theo khay" style={{ marginBottom: 12 }}>
    {options.map(option => <Button key={option.value} size="small" type={value === option.value ? 'primary' : 'default'} aria-pressed={value === option.value} onClick={() => onChange(option.value)}>{option.label}</Button>)}
  </Flex>
}
