import type { CSSProperties, ReactNode } from 'react'
import { Card, Flex, Tooltip, Typography } from 'antd'
import { tones, tokens, type SemanticTone } from '../../app/theme/tokens'

export interface StatCardProps {
  /** Nhãn chỉ số. */
  loading?: boolean
  title: ReactNode
  /** Giá trị chính — hiển thị bằng số tabular để không nhảy layout. */
  value: ReactNode
  /** Đơn vị đo, hiển thị cạnh giá trị. */
  suffix?: ReactNode
  /** Compatibility prop; decorative KPI icons are no longer rendered. */
  icon?: ReactNode
  /** Trạng thái ngữ nghĩa — chấm tròn cạnh nhãn, không tô viền card. */
  tone?: SemanticTone
  /** Diễn giải ngắn dưới giá trị. */
  description?: ReactNode
  /** Nội dung bổ sung dưới phần diễn giải (ví dụ biến động so với kỳ trước). */
  extra?: ReactNode
  /** Chú thích khi hover vào giá trị. */
  hint?: string
  className?: string
  style?: CSSProperties
}

/** KPI values stay neutral; tone is reserved for the label dot. */
export function StatCard({
  loading = false,
  title,
  value,
  suffix,
  tone,
  description,
  extra,
  hint,
  className,
  style,
}: StatCardProps) {
  const palette = tones[tone ?? 'muted']
  // Keep existing formatted digits intact; only separate a trailing display unit.
  const parts = suffix == null && typeof value === 'string'
    ? value.match(/^(.+?)(\s*(?:₫|đ|%|kg|khay|lượt|Tr đ|VND|USD))$/u)
    : null
  const displayValue = parts ? parts[1] : value
  const displaySuffix = suffix ?? parts?.[2].trim()

  return (
    <Card
      loading={loading}
      className={['mcms-stat-card', className].filter(Boolean).join(' ')}
      size="small"
      style={{
        position: 'relative',
        overflow: 'hidden',
        borderRadius: tokens.radius.lg,
        boxShadow: tokens.shadow.xs,
        background: tokens.color.surface,
        ...style,
      }}
      styles={{ body: { padding: 'var(--mcms-space-4)' } }}
    >
      <Flex justify="space-between" align="flex-start" gap="var(--mcms-space-2)">
        <Flex vertical gap="var(--mcms-badge-gap)" style={{ minWidth: 0, width: '100%' }}>
          <Flex align="center" gap="var(--mcms-badge-gap)">
            {palette && (
              <span
                aria-hidden="true"
                style={{
                  display: 'inline-block',
                  width: 6,
                  height: 6,
                  flexShrink: 0,
                  borderRadius: '50%',
                  backgroundColor: palette.dot,
                }}
              />
            )}
            <Typography.Text className="mcms-stat-card-label" type="secondary" style={{ fontSize: 12 }}>
              {title}
            </Typography.Text>
          </Flex>

          <Flex wrap align="baseline" gap="var(--mcms-space-1)" style={{ minWidth: 0 }}>
            <Typography.Text
              strong
              className="mcms-stat-card-value"
              style={{
                fontWeight: 700,
                lineHeight: 1.2,
                color: 'var(--mcms-text)',
                fontVariantNumeric: 'tabular-nums',
                fontFamily: 'var(--mcms-font-family)',
              }}
            >
              {displayValue}
            </Typography.Text>
            {displaySuffix && (
              <Typography.Text type="secondary" style={{ fontSize: 13, flexShrink: 0 }}>
                {displaySuffix}
              </Typography.Text>
            )}
          </Flex>

          {description && (
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              {description}
            </Typography.Text>
          )}

          {extra && (
            <div style={{ marginTop: 'var(--mcms-badge-gap)' }}>{extra}</div>
          )}
        </Flex>

      </Flex>

      {hint && (
        <Tooltip title={hint}>
          <Typography.Text
            type="secondary"
            style={{ fontSize: 12, display: 'block', marginTop: 'var(--mcms-space-1)' }}
          >
            {hint}
          </Typography.Text>
        </Tooltip>
      )}
    </Card>
  )
}
