import '../../styles/media-industrial.css'
import { CameraRegistrationButton, CameraRowActions } from '../../features/cameras/components/CameraAdministration'
import { Suspense, useState } from 'react'
import {
  CameraOutlined,
  PlayCircleOutlined,
  ReloadOutlined,
} from '@ant-design/icons'
import { Flex, Skeleton, Space, Typography, Tabs } from 'antd'
import { AutomaticCaptures } from '../../features/cameras/components/AutomaticCaptures'
import type { TableColumnsType } from 'antd'
import { CameraStreamModal } from '../../app/router/lazy-modals'
import { useCameras } from '../../features/cameras/hooks/useCameras'
import { cameraConnectionStatus, useCameraHealthChecks } from '../../features/cameras/hooks/useCameraHealthChecks'
import { useFloorList } from '../../features/devices/hooks/useIoT'
import { cameraFloorLabel, cameraRoomLabel } from '../../features/cameras/utils/camera-location'
import {
  CAMERA_STATUSES,
  type Camera,
  type CameraStatus,
} from '../../types/camera.types'
import {
  ActionButton,
  DataTable,
  MetadataBadge,
  PageHeader,
  StatCard,
  StatusBadge,
} from '../../shared/ui'
import { CAMERA_STATUS_DICTIONARY } from '../../shared/i18n/status/camera'
import { resolveApiErrorMessage } from '../../shared/api/error-mapper'
import { presentStatus, statusLabel } from '../../shared/i18n/status/registry'



export function CameraOverviewPage() {
  const [tab, setTab] = useState('live')
  return <><Tabs activeKey={tab} onChange={setTab} items={[{ key: 'live', label: 'Giám sát trực tiếp' }, { key: 'automatic', label: 'Chụp ảnh tự động' }]} />
    {tab === 'live' && <LiveCameraOverview />}
    {tab === 'automatic' && <AutomaticCaptures />}
  </>
}

function LiveCameraOverview() {
  const [statusFilter, setStatusFilter] = useState<CameraStatus | undefined>()
  const [streamingCamera, setStreamingCamera] = useState<Camera | null>(null)

  const camerasQuery = useCameras({}, { refetchInterval: 45_000 })
  const floorsQuery = useFloorList()

  const { data: rawCameras = [], isLoading, isFetching, isError, error, refetch } =
    camerasQuery
  const floorsById = new Map(floorsQuery.data?.map(floor => [floor.floor_id, floor]))
  const cameras = rawCameras.map(camera => {
    const floor = camera.floorId == null ? undefined : floorsById.get(camera.floorId)
    return floor && floor.room_id === camera.roomId
      ? { ...camera, floorName: floor.floor_name, floorNumber: floor.floor_number }
      : camera
  })
  const healthQueries = useCameraHealthChecks(cameras)
  const healthById = new Map(cameras.map((camera, index) => [camera.id, healthQueries[index]]))
  const checkingHealth = healthQueries.some(query => query.isFetching)
  const reload = () => {
    void refetch()
    void floorsQuery.refetch()
    healthQueries.forEach(query => { if (!query.isFetching) void query.refetch() })
  }

  const columns: TableColumnsType<Camera> = [
      {
        title: 'Tên camera',
        dataIndex: 'cameraName',
        key: 'cameraName',
        width: 150,
        ellipsis: true,
        render: (name: string) => name || '—',
      },
      {
        title: 'Imou device ID',
        dataIndex: 'cameraCode',
        key: 'cameraCode',
        width: 140,
        render: (code: string) => (
          <Typography.Text code style={{ fontSize: 12 }}>
            {code || '—'}
          </Typography.Text>
        ),
      },
      {
        title: 'Phòng',
        dataIndex: 'roomId',
        key: 'roomId',
        width: 80,
        render: (_: unknown, camera: Camera) => cameraRoomLabel(camera),
      },
      {
        title: 'Tầng',
        key: 'floor',
        width: 100,
        render: (_: unknown, camera: Camera) => {
          return <MetadataBadge style={{ fontSize: 13, padding: '2px 8px' }} label={cameraFloorLabel(camera)} />
        },
      },
      {
        title: 'Stream URL',
        dataIndex: 'streamUrl',
        key: 'streamUrl',
        width: 120,
        ellipsis: true,
        render: (url: string | null) =>
          url ? (
            <Typography.Text ellipsis={{ tooltip: url }} style={{ fontSize: 12 }}>
              {url}
            </Typography.Text>
          ) : (
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              Chưa cấu hình
            </Typography.Text>
          ),
      },
      {
        title: 'Kết nối',
        dataIndex: 'status',
        key: 'status',
        width: 130,
        render: (_: unknown, camera: Camera) => {
          const query = healthById.get(camera.id)
          const status = query?.isError ? undefined : cameraConnectionStatus(query?.data)
          return <Space size={2} direction="vertical">
            <StatusBadge
              {...(status ? presentStatus(CAMERA_STATUS_DICTIONARY, status) : {
                tone: 'muted' as const,
                label: query?.isFetching ? 'Đang kiểm tra' : 'Chưa xác định',
              })}
              title={query?.isError ? resolveApiErrorMessage(query.error, 'kiểm tra kết nối camera')
                : query?.data ? `Kiểm tra lúc ${new Date(query.data.checkedAt).toLocaleString('vi-VN')}` : 'Chưa có kết quả kiểm tra kết nối'}
              style={{ whiteSpace: 'nowrap' }}
            />
            <ActionButton icon={<ReloadOutlined />} label="Kiểm tra lại" variant="text" size="small"
              description={`Kiểm tra kết nối ${camera.cameraName || camera.cameraCode}`}
              loading={query?.isFetching} disabled={camera.id <= 0}
              onClick={() => void query?.refetch()} />
          </Space>
        },
      },
      {
        title: 'Hành động',
        key: 'actions',
        width: 120,
        align: 'right',
        render: (_: unknown, camera: Camera) => (
          <Space size={4} wrap>
            <CameraRowActions camera={camera} />
            <ActionButton
              icon={<PlayCircleOutlined />}
              label="Xem trực tiếp"
              description={`Xem trực tiếp ${camera.cameraName || camera.cameraCode}`}
              variant="text"
              hideLabel
              onClick={() => setStreamingCamera(camera)}
            />
          </Space>
        ),
      },
    ]

  const statusCounts: Record<CameraStatus, number> = {
      ONLINE: 0,
      INACTIVE: 0,
      OFFLINE: 0,
  }
  cameras.forEach(camera => {
    const query = healthById.get(camera.id)
    const status = query?.isError ? undefined : cameraConnectionStatus(query?.data)
    if (status) statusCounts[status] += 1
  })

  return (
    <div>
      <PageHeader
        title="Camera toàn cảnh"
        description="Giám sát trực tiếp góc nhìn bao quát các tầng kệ nuôi trong phòng"
        actions={
          <Space size={8} wrap align="center">
            <CameraRegistrationButton />
            <ActionButton
              icon={<ReloadOutlined />}
              label="Tải lại"
              description="Tải lại danh sách và kiểm tra kết nối thực tế của camera."
              variant="default"
              loading={(isFetching && !isLoading) || checkingHealth}
              onClick={reload}
            />
          </Space>
        }
      />

      <Flex gap={12} wrap style={{ marginBottom: 'var(--mcms-space-5)' }}>
        <StatCard
          title="Tổng camera"
          value={cameras.length}
          tone="neutral"
          icon={<CameraOutlined />}
          description="Camera đã đăng ký trong hệ thống"
        />
        <StatCard
          title="Hoạt động"
          value={statusCounts.ONLINE}
          tone="ok"
          description="Camera được kích hoạt và Imou Cloud báo online"
        />
        <StatCard
          title="Ngừng"
          value={statusCounts.INACTIVE}
          tone="muted"
          description="Camera tạm ngưng sử dụng"
        />
        <StatCard
          title="Mất kết nối"
          value={statusCounts.OFFLINE}
          tone="danger"
          description="Camera không phản hồi từ Imou cloud"
        />
      </Flex>

      <Flex gap={8} wrap style={{ marginBottom: 'var(--mcms-space-4)' }}>
        <ActionButton
          icon={<CameraOutlined />}
          label="Tất cả"
          variant={statusFilter === undefined ? 'primary' : 'default'}
          size="middle"
          onClick={() => setStatusFilter(undefined)}
        />
        {CAMERA_STATUSES.map((status) => (
          <ActionButton
            key={status}
            icon={<CameraOutlined />}
            label={statusLabel(CAMERA_STATUS_DICTIONARY, status)}
            variant={statusFilter === status ? 'primary' : 'default'}
            size="middle"
            onClick={() => setStatusFilter(status)}
          />
        ))}
      </Flex>

      {isLoading && !camerasQuery.data ? <Skeleton active paragraph={{ rows: 8 }} /> : <DataTable<Camera>
        rowKey={(record) =>
          `cam-${record.id || record.cameraCode || 'unknown'}`
        }
        columns={columns}
        dataSource={statusFilter ? cameras.filter(camera => {
          const query = healthById.get(camera.id)
          return !query?.isError && cameraConnectionStatus(query?.data) === statusFilter
        }) : cameras}
        loading={isLoading}
        isFetching={isFetching}
        error={
          isError
            ? {
                message: resolveApiErrorMessage(
                  error,
                  'tải danh sách camera',
                ),
              }
            : null
        }
        onRetry={() => void refetch()}
        scrollX={940}
        tableLayout="fixed"
        emptyTitle={
          statusFilter
            ? `Không có camera ${statusLabel(CAMERA_STATUS_DICTIONARY, statusFilter).toLowerCase()}`
            : 'Chưa đăng ký camera nào'
        }
        emptyDescription={
          statusFilter
            ? 'Thử chọn trạng thái khác hoặc tải lại danh sách camera.'
            : 'Đăng ký camera Imou để theo dõi toàn cảnh nhà trồng.'
        }
      />}

      {/*
        ⚠ `CameraStreamModal` được lazy-load (xem `app/router/lazy-modals.ts`)
        ⇒ code modal + ImouPlayer SDK chỉ nạp khi modal mở lần đầu.
        `Suspense` bọc quanh vì component là `React.lazy`.
      */}
      <Suspense fallback={null}>
        <CameraStreamModal
          open={streamingCamera !== null}
          camera={streamingCamera}
          onClose={() => setStreamingCamera(null)}
        />
      </Suspense>
    </div>
  )
}
