import { useEffect, useId, useState } from 'react'
import { isAxiosError } from 'axios'
import { Alert, Button, Flex, Image, Spin, Typography } from 'antd'
import { DownloadOutlined } from '@ant-design/icons'
import { apiClient } from '../../../shared/api/client'
import { tokens } from '../../../app/theme/tokens'
import { TrayInfoCard } from './TrayInfoCard'

export function QrImage({ trayId, trayCode }: { trayId: number; trayCode: string }) {
  const [url, setUrl] = useState<string>()
  const [error, setError] = useState<string>()
  useEffect(() => {
    const controller = new AbortController()
    let objectUrl: string | undefined
    void apiClient.get<Blob>(`/api/cultivation-trays/${trayId}/qr`, { responseType: 'blob', signal: controller.signal }).then(response => {
      if (controller.signal.aborted) return
      if (!response.data.type.startsWith('image/')) throw new Error('Invalid image')
      objectUrl = URL.createObjectURL(response.data)
      setUrl(objectUrl)
    }).catch(error => {
      if (controller.signal.aborted) return
      const status = isAxiosError(error) ? error.response?.status : undefined
      setError(status === 409 ? 'Khay chưa có mã QR.' : status === 404 ? 'Không tìm thấy khay.' : 'Không tải được mã QR. Vui lòng thử lại sau.')
    })
    return () => { controller.abort(); if (objectUrl) URL.revokeObjectURL(objectUrl) }
  }, [trayId])
  if (error) return <Alert type="info" title={error} />
  if (!url) return <Flex justify="center" style={{ padding: tokens.space['4'] }}><Spin size="small" aria-label="Đang tải mã QR" /></Flex>
  const safeCode = [...trayCode.trim()].map(char => char.charCodeAt(0) < 32 || '<>:"/\\|?*'.includes(char) ? '-' : char).join('')
  const filename = `${safeCode || `khay-${trayId}`}-qr.png`
  return <Flex vertical align="center" gap={12} style={{ textAlign: 'center' }}>
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 186, height: 186, padding: 12, boxSizing: 'border-box', borderRadius: 6, border: `1px solid ${tokens.color.borderSoft}`, background: tokens.color.surface }}>
      <Image src={url} alt={`Mã QR khay ${trayCode}`} width={160} height={160} preview={false} />
    </div>
    <Flex vertical align="center" gap={4}>
      <Typography.Text strong>{trayCode}</Typography.Text>
      <Typography.Text type="secondary" style={{ fontSize: 'var(--mcms-font-small)' }}>In tem dán lên khay để nhân viên quét trên ứng dụng</Typography.Text>
    </Flex>
    <Button size="small" icon={<DownloadOutlined />} href={url} download={filename}>Tải mã QR</Button>
  </Flex>
}
export function TrayQrPanel({ trayId, trayCode }: { trayId: number; trayCode: string }) {
  const [open, setOpen] = useState(false)
  const contentId = useId()
  return <TrayInfoCard title="Mã QR định danh khay" extra={<Button type="text" size="small" aria-expanded={open} aria-controls={contentId} onClick={() => setOpen(value => !value)} style={{ flexShrink: 0 }}>{open ? 'Thu gọn' : 'Xem mã QR'}</Button>}>
    {open && <div id={contentId}><QrImage trayId={trayId} trayCode={trayCode} /></div>}
  </TrayInfoCard>
}
