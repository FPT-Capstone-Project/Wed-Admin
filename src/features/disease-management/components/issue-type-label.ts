const issueTypeLabels: Record<string, string> = {
  CONTAMINATION: 'Nhiễm khuẩn / Mốc',
  DRY_SUBSTRATE: 'Khô bề mặt phôi',
  TEMPERATURE: 'Nhiệt độ',
  HUMIDITY: 'Độ ẩm',
  DISEASE: 'Bệnh hại',
  PEST: 'Sâu hại',
  PESTS: 'Sâu hại',
  MOLD: 'Nấm mốc',
  SLOW_GROWTH: 'Sinh trưởng chậm',
  POOR_GROWTH: 'Sinh trưởng kém',
  CO2: 'Nồng độ CO₂',
  LIGHT: 'Ánh sáng',
  OTHER: 'Khác',
}

export function issueTypeLabel(value: string | null | undefined): string {
  return value ? issueTypeLabels[value.toUpperCase()] ?? value : 'Chưa ghi nhận'
}
