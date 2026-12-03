import { useEffect, useState } from 'react'
import { isAxiosError } from 'axios'
import { Alert, App, Button, Flex, Image, Modal, Popconfirm, Spin, Tooltip, Typography } from 'antd'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { DownloadOutlined, QrcodeOutlined } from '@ant-design/icons'
import { cultivationTrayApi } from '../api/cultivation-tray.api'
import { cultivationKeys } from '../hooks/useCultivation'
import { tokens } from '../../../app/theme/tokens'

function qrError(error: unknown): string {
  const status = isAxiosError(error) ? error.response?.status : undefined
  switch (status) {
    case 400: return 'Yêu cầu QR không hợp lệ. Vui lòng kiểm tra lại khay.'
    case 401: return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.'
    case 403: return 'Bạn không có quyền quản lý mã QR.'
    case 404: return 'Không tìm thấy khay hoặc chức năng QR chưa khả dụng.'
    case 409: return 'Khay chưa có mã QR. Hãy tạo lại mã QR.'
    default: return 'Không thể xử lý mã QR. Vui lòng thử lại.'
  }
}

export function QrImage({ trayId, trayCode }: { trayId: number; trayCode: string }) {
  const { message } = App.useApp()
  const [url, setUrl] = useState<string>()
  const [error, setError] = useState<string>()
  useEffect(() => {
    const controller = new AbortController()
    let objectUrl: string | undefined
    void cultivationTrayApi.getTrayQrImage(trayId, controller.signal).then(blob => {
      if (controller.signal.aborted) return
      objectUrl = URL.createObjectURL(blob)
      setUrl(objectUrl)
    }).catch(error => {
      if (controller.signal.aborted) return
      const text = qrError(error)
      setError(text)
      void message.error(text)
    })
    return () => { controller.abort(); if (objectUrl) URL.revokeObjectURL(objectUrl) }
  }, [trayId, message])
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
  const [revision, setRevision] = useState(0)
  const { message } = App.useApp()
  const queryClient = useQueryClient()
  const regenerate = useMutation({
    mutationFn: () => cultivationTrayApi.regenerateTrayQr(trayId),
    onSuccess: () => {
      setRevision(value => value + 1)
      void message.success('Đã đổi mã QR. Hãy tải và thay tem QR mới trên khay.')
      void queryClient.invalidateQueries({ queryKey: cultivationKeys.trays() })
      void queryClient.invalidateQueries({ queryKey: cultivationKeys.tiers() })
    },
    onError: (error) => { void message.error(qrError(error)) },
  })
  return <>
    <Tooltip title="Xem mã QR định danh khay">
      <Button size="small" icon={<QrcodeOutlined />} aria-label="Xem mã QR định danh khay" onClick={() => setOpen(true)}>Xem QR</Button>
    </Tooltip>
    <Modal title="Mã QR định danh khay" open={open} onCancel={() => setOpen(false)} footer={null} destroyOnHidden width={360}>
      {open && <Flex vertical gap={16}>
        {!regenerate.isPending && <QrImage key={`${trayId}-${revision}`} trayId={trayId} trayCode={trayCode} />}
        <Popconfirm
          title="Đổi mã QR của khay?"
          description="Mã QR cũ dán trên khay sẽ không còn hiệu lực. Bạn cần in và dán mã mới."
          okText="Đổi mã QR" cancelText="Hủy"
          disabled={regenerate.isPending}
          onConfirm={() => regenerate.mutateAsync().catch(() => undefined)}
        >
          <Button danger loading={regenerate.isPending}>Đổi mã QR</Button>
        </Popconfirm>
      </Flex>}
    </Modal>
  </>
}
