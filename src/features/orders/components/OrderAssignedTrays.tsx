import { useState } from 'react'
import { Link } from 'react-router-dom'
import { QrcodeOutlined } from '@ant-design/icons'
import { Button, Flex, Modal, Typography } from 'antd'
import { QrImage } from '../../rooms/components/TrayQrPanel'
import type { AdminSessionTray } from '../../sessions/types/admin-session.types'

export function OrderAssignedTrays({ trays }: { trays: AdminSessionTray[] }) {
  const [selected, setSelected] = useState<AdminSessionTray | null>(null)
  const unique = Array.from(new Map(trays.map((tray, index) => [tray.tray_id ?? `unknown-${index}`, tray])).values())
  return <section>
    <Flex justify="space-between" align="center" gap={12} wrap style={{ marginBottom: 12 }}>
      <Typography.Title level={5} style={{ margin: 0 }}>Khay được gán</Typography.Title>
      {unique.length > 0 && <Link to="/rooms">Mở trang Quản lý khay</Link>}
    </Flex>
    {unique.length ? <Flex vertical gap={8}>{unique.map((tray, index) => <Flex key={tray.tray_id ?? index} justify="space-between" align="center" gap={12} style={{ padding: 12, border: '1px solid var(--mcms-border)', borderRadius: 4 }}>
      <Flex vertical gap={4} style={{ minWidth: 0 }}><Typography.Text strong style={{ overflowWrap: 'anywhere' }}>{tray.tray_code ?? tray.tray_name ?? 'Khay chưa có mã'}</Typography.Text><Typography.Text type="secondary">{[tray.room_name, tray.floor_name || (tray.floor_number != null ? `Tầng ${tray.floor_number}` : '')].filter(Boolean).join(' · ') || 'Chưa ghi nhận vị trí'}</Typography.Text></Flex>
      <Button size="small" icon={<QrcodeOutlined />} disabled={tray.tray_id == null} onClick={() => setSelected(tray)} aria-label={`Xem QR ${tray.tray_code ?? 'khay'}`}>Xem QR</Button>
    </Flex>)}</Flex> : <Typography.Text type="secondary">Chưa gán khay</Typography.Text>}
    <Modal title={`Mã QR · ${selected?.tray_code ?? 'Khay'}`} open={selected !== null} onCancel={() => setSelected(null)} footer={null} destroyOnHidden width={360}>
      {selected?.tray_id != null && <QrImage key={selected.tray_id} trayId={selected.tray_id} trayCode={selected.tray_code ?? `Khay #${selected.tray_id}`} />}
    </Modal>
  </section>
}
