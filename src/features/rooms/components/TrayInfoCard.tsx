import type { ReactNode } from 'react'
import { Flex, Typography } from 'antd'
import { tokens } from '../../../app/theme/tokens'

interface TrayInfoCardProps { title: string; subtitle?: string; extra?: ReactNode; children?: ReactNode }

export function TrayInfoCard({ title, subtitle, extra, children }: TrayInfoCardProps) {
  const hasBody = children != null && children !== false
  return <section aria-label={title} style={{ backgroundColor: tokens.color.surface, border: `1px solid ${tokens.color.borderSoft}`, borderRadius: tokens.radius.md, overflow: 'hidden', boxShadow: tokens.shadow.xs }}>
    <Flex justify="space-between" align="center" gap={12} style={{ padding: `${tokens.space['3']} ${tokens.space['4']}`, borderBottom: hasBody ? `1px solid ${tokens.color.borderSoft}` : undefined, backgroundColor: tokens.color.surfaceMuted }}>
      <div style={{ minWidth: 0 }}>
        <Typography.Title level={5} style={{ margin: 0, fontSize: 13, color: tokens.color.text }}>{title}</Typography.Title>
        {subtitle && <Typography.Text style={{ fontSize: 'var(--mcms-font-small)', color: tokens.color.textMuted }}>{subtitle}</Typography.Text>}
      </div>
      {extra}
    </Flex>
    {hasBody && <div style={{ padding: `${tokens.space['3']} ${tokens.space['4']}` }}>{children}</div>}
  </section>
}
