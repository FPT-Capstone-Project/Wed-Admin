import '../../../styles/media-industrial.css'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Alert, Button, Modal, Radio, Space, Spin, Typography } from 'antd'
import { ReloadOutlined } from '@ant-design/icons'
import { useImouPlayerToken } from '../hooks/useCameras'
import { resolveApiErrorMessage } from '../../../shared/api/error-mapper'
import { ActionButton, EmptyState } from '../../../shared/ui'
import type { Camera } from '../../../types/camera.types'
import { cameraFloorLabel, cameraRoomLabel } from '../utils/camera-location'
import {
  IMOU_API_DOMAIN,
  IMOU_PLAYER_DOM_ID,
  IMOU_WASM_LIB_PATH,
  describeImouPlayerError,
  isImouDeviceOffline,
  loadImouPlayerSdk,
  readImouPlayerMessage,
  type ImouPlayerInstance,
  type ImouPlayerOptions,
} from '../utils/imou-player.sdk'

interface CameraStreamModalProps {
  open: boolean
  /** Camera đang xem; null → modal đóng. */
  camera: Camera | null
  onClose: () => void
  /**
   * Tiêu đề tuỳ chọn — ghi đè tiêu đề mặc định.
   *
   * Dùng khi modal được mở từ ngữ cảnh khác (vd trang "Thiết bị IoT" mở
   * camera theo tầng với tên tầng thật từ API).
   */
  title?: ReactNode
}

/** Channel mặc định: channel 0 */
const DEFAULT_CHANNEL_ID = '0'
const HD_STREAM_ID = 0
const SD_STREAM_ID = 1

/** Tăng timeout lên 30s giống file index.html để Wasm kịp nạp luồng từ Singapore */
const BOOT_TIMEOUT_MS = 30_000
const FRAME_TIMEOUT_MS = 10_000

export function CameraStreamModal({
  open,
  camera,
  onClose,
  title,
}: CameraStreamModalProps) {
  const hostRef = useRef<HTMLDivElement | null>(null)
  const playerRef = useRef<ImouPlayerInstance | null>(null)
  const [playerError, setPlayerError] = useState<string | null>(null)
  const [isPlayerBooting, setPlayerBooting] = useState(false)
  const [isConnectionLost, setConnectionLost] = useState(false)
  const [playerGeneration, setPlayerGeneration] = useState(0)

  // State chọn luồng HD (0) hoặc SD (1)
  const [selectedStreamId, setSelectedStreamId] = useState<number>(HD_STREAM_ID)

  const cameraId = open ? (camera?.id ?? null) : null

  // Truyền selectedStreamId vào API lấy KitToken
  const {
    data: tokenPayload,
    isLoading: isLoadingToken,
    isFetching: isFetchingToken,
    isError: isTokenError,
    error: tokenError,
    refetch: refetchToken,
  } = useImouPlayerToken(cameraId, {
    channelId: DEFAULT_CHANNEL_ID,
    streamId: selectedStreamId,
  })

  const kitToken = tokenPayload?.kitToken?.trim() || null
  const deviceId =
    tokenPayload?.deviceId?.trim() || camera?.cameraCode?.trim() || ''
  const channelId = tokenPayload?.channelId?.trim() || DEFAULT_CHANNEL_ID
  const currentStreamId = tokenPayload?.streamId ?? selectedStreamId

  /** Lấy token mới + dựng lại player */
  const handleRefreshToken = useCallback(() => {
    setConnectionLost(false)
    setPlayerGeneration((generation) => generation + 1)
    void refetchToken()
  }, [refetchToken])

  useEffect(() => {
    if (!open || !kitToken || !deviceId) {
      return
    }

    let disposed = false
    let bootTimer: number | null = null
    let frameTimer: number | null = null
    let lastFrameAt: number | null = null
    let connectionLost = false
    let playbackError = false
    const host = hostRef.current

    const markError = (message: string) => {
      if (disposed) return
      playbackError = true
      setPlayerBooting(false)
      setPlayerError(message)
      if (bootTimer !== null) {
        window.clearTimeout(bootTimer)
        bootTimer = null
      }
    }

    const markFrame = () => {
      if (disposed) return
      const firstFrame = lastFrameAt === null
      lastFrameAt = performance.now()
      if (firstFrame) setPlayerBooting(false)
      if (bootTimer !== null) {
        window.clearTimeout(bootTimer)
        bootTimer = null
      }
      if (connectionLost) {
        connectionLost = false
        setConnectionLost(false)
      }
      if (playbackError) {
        playbackError = false
        setPlayerError(null)
      }
    }

    const boot = async () => {
      setPlayerError(null)
      setConnectionLost(false)
      setPlayerBooting(true)

      try {
        const ImouPlayer = await loadImouPlayerSdk()
        if (disposed) return

        if (!host) {
          setPlayerError('Không tìm thấy khung phát camera.')
          setPlayerBooting(false)
          return
        }

        // Đợi layout xong trước khi đo kích thước khung
        await new Promise<void>((resolve) => {
          window.requestAnimationFrame(() => resolve())
        })
        if (disposed) return

        host.replaceChildren()
        const mount = document.createElement('div')
        mount.id = IMOU_PLAYER_DOM_ID
        mount.className = 'camera-stream-modal-player-root'
        host.appendChild(mount)

        const width = Math.max(host.clientWidth || 0, 320)
        const height = Math.max(Math.round((width * 9) / 16), 180)

        // Cấu hình chuẩn theo file index.html
        const playerConfig: ImouPlayerOptions = {
          id: IMOU_PLAYER_DOM_ID,
          width,
          height,
          deviceId,
          channelId,
          token: kitToken,
          type: 1,
          streamId: currentStreamId,
          recordType: 'cloud',
          muted: false,
         
          title: camera?.cameraName || camera?.cameraCode || 'Camera',
          domain: IMOU_API_DOMAIN,
          WasmLibPath: IMOU_WASM_LIB_PATH,
          dpr: window.devicePixelRatio || 0,
          handleError: (err) => {
            markError(describeImouPlayerError(err))
          },
          handleCallBack: (event) => {
            if (disposed) return
            if (event?.type === 'offline' || isImouDeviceOffline(event?.errMsg || event?.message || '')) {
              markError('Camera mất kết nối. Vui lòng kiểm tra nguồn điện và mạng của thiết bị.')
              return
            }
            // Tắt trạng thái booting ngay khi nhận được frame đầu tiên
            if (event?.type === 'playStart') {
              markFrame()
            }
          },
          handlePerf: (event) => {
            if (event.type === 'videoFrame' || event.type === 'videoFrameSecond') {
              markFrame()
            }
          },
        }

        const player = new ImouPlayer(playerConfig)

        if (disposed) {
          player.destroy()
          return
        }

        playerRef.current = player
        frameTimer = window.setInterval(() => {
          if (disposed) return
          // Some SDK failures only update status.message and never call handleError.
          const sdkMessage = readImouPlayerMessage(player)
          if (!playbackError && isImouDeviceOffline(sdkMessage)) {
            markError('Camera mất kết nối. Vui lòng kiểm tra nguồn điện và mạng của thiết bị.')
          }
          if (disposed || lastFrameAt === null || connectionLost) return
          if (performance.now() - lastFrameAt > FRAME_TIMEOUT_MS) {
            connectionLost = true
            setConnectionLost(true)
            setPlayerBooting(false)
          }
        }, 250)

        // Hết 30 giây không phát được mới báo lỗi
        if (lastFrameAt === null && !playbackError) bootTimer = window.setTimeout(() => {
          if (disposed) return
          setPlayerBooting(false)
          const sdkMessage = readImouPlayerMessage(player)
          setPlayerError(
            sdkMessage
              ? `Imou không cấp được địa chỉ phát: ${sdkMessage}`
              : 'Player không phát được luồng. Kiểm tra thiết bị Imou hoặc đổi sang luồng SD.',
          )
        }, BOOT_TIMEOUT_MS)
      } catch (error: unknown) {
        if (disposed) return
        setPlayerError(
          resolveApiErrorMessage(error, 'khởi tạo trình phát ImouPlayer'),
        )
        setPlayerBooting(false)
      }
    }

    void boot()

    return () => {
      disposed = true
      if (bootTimer !== null) window.clearTimeout(bootTimer)
      if (frameTimer !== null) window.clearInterval(frameTimer)
      const player = playerRef.current
      playerRef.current = null
      try {
        player?.stop()
      } catch {
        /* ignore */
      }
      try {
        player?.destroy()
      } catch {
        /* ignore */
      }
      host?.replaceChildren()
    }
  }, [
    open,
    kitToken,
    deviceId,
    channelId,
    currentStreamId,
    playerGeneration,
    camera?.cameraName,
    camera?.cameraCode,
  ])

  const apiErrorMessage = isTokenError
    ? resolveApiErrorMessage(tokenError, 'lấy token phát trực tiếp')
    : null
  const missingToken =
    open && !isLoadingToken && !isTokenError && cameraId !== null && !kitToken
  const missingDevice =
    open && Boolean(kitToken) && !deviceId
      ? 'Thiếu Imou device ID (camera code) — không gắn được KitToken vào player.'
      : null

  const errorMessage =
    playerError ??
    apiErrorMessage ??
    (missingToken
      ? 'Máy chủ không trả về KitToken. Không thể mở luồng live.'
      : null) ??
    missingDevice

  const isLoading =
    open &&
    !errorMessage &&
    !isConnectionLost &&
    (isLoadingToken || isFetchingToken || (Boolean(kitToken) && isPlayerBooting))

  return (
    <Modal className="mcms-camera-stream-modal"
      title={
        title ?? (
          <span>
            Live — {camera?.cameraName || camera?.cameraCode || 'Camera'}
            {camera ? ` · ${cameraRoomLabel(camera)} · ${cameraFloorLabel(camera)}` : ''}
          </span>
        )
      }
      open={open}
      onCancel={onClose}
      footer={
        <Button type="text" onClick={onClose}>
          Đóng
        </Button>
      }
      width={880}
      destroyOnHidden
      styles={{ body: { paddingTop: 8 } }}
    >
      <div className="camera-stream-modal">
        {errorMessage ? (
          <Alert
            type="error"
            showIcon
            title="Không xem được luồng live."
            description={errorMessage}
            action={
              <button
                type="button"
                className="camera-stream-modal-retry"
                onClick={handleRefreshToken}
              >
                Thử lại
              </button>
            }
          />
        ) : null}

        <div className="camera-stream-modal-stage">
          {isLoading ? (
            <div className="camera-stream-modal-loading">
              <Spin
                size="large"
                description="Đang nạp ImouPlayer và kết nối luồng live…"
              />
            </div>
          ) : null}

          <div ref={hostRef} className="camera-stream-modal-player" />

          {isConnectionLost && !isLoading ? (
            <div className="camera-stream-modal-disconnected" role="alert">
              <Typography.Paragraph style={{ color: 'inherit', marginBottom: 0 }}>
                Đang mất kết nối luồng camera. Vui lòng kiểm tra thiết bị hoặc thử kết nối lại
              </Typography.Paragraph>
              <Button type="primary" icon={<ReloadOutlined />} onClick={handleRefreshToken} loading={isFetchingToken}>
                Kết nối lại
              </Button>
            </div>
          ) : null}

          {missingToken && !isLoading ? (
            <div className="camera-stream-modal-empty">
              <EmptyState
                title="Không có KitToken cho camera này"
                description="Backend chưa cấp token ImouPlayer, hoặc camera chưa được cấu hình trên Imou cloud."
                action={
                  <ActionButton
                    icon={<ReloadOutlined />}
                    label="Lấy lại KitToken"
                    variant="primary"
                    onClick={handleRefreshToken}
                  />
                }
              />
            </div>
          ) : null}
        </div>

        {kitToken ? (
          <div className="camera-stream-modal-meta">
            <Space size={12} wrap align="center">
              {/* Nút bấm chuyển đổi trực tiếp giữa HD (0) và SD (1) */}
              <Radio.Group
                size="small"
                value={selectedStreamId}
                onChange={(e) => {
                  setSelectedStreamId(e.target.value)
                  setPlayerGeneration((gen) => gen + 1)
                }}
                optionType="button"
                buttonStyle="outline"
              >
                <Radio.Button value={HD_STREAM_ID}>HD (Luồng 0)</Radio.Button>
                <Radio.Button value={SD_STREAM_ID}>SD (Luồng 1)</Radio.Button>
              </Radio.Group>

              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                Channel: {channelId}
              </Typography.Text>
              {deviceId ? (
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  Device: {deviceId}
                </Typography.Text>
              ) : null}
              <ActionButton
                icon={<ReloadOutlined />}
                label="Lấy lại token"
                description="KitToken có thời hạn — lấy token mới nếu video dừng hoặc báo lỗi."
                variant="text"
                size="small"
                loading={isFetchingToken}
                onClick={handleRefreshToken}
              />
            </Space>
          </div>
        ) : null}
      </div>
    </Modal>
  )
}
