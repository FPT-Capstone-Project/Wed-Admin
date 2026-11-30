import { OrderAssignedTrays } from '../../features/orders/components/OrderAssignedTrays'
import { useParams, useNavigate } from 'react-router-dom'
import { pickRepresentativeSession } from '../../features/orders/utils/derive-order-status'
import { resolveSessionHarvestStatus } from '../../shared/i18n/status/session'
import { resolveSessionPhase } from '../../features/sessions/utils/session-state.utils'
import { MUSHROOM_GROWTH_PHASE_DICTIONARY } from '../../shared/i18n/status/session'
import { formatVND } from '../../shared/utils/currency'
import { LoadErrorAlert } from '../../shared/ui/LoadErrorAlert'
import { formatSessionProgress } from '../../features/sessions/utils/session-progress.utils'
import { formatDate, isValidDateValue } from '../../shared/utils/date'
import { OrderAuditTabs } from '../../features/orders/components/OrderAuditTabs'
import '../../features/sessions/sessions-industrial.css'
import { useCallback, useMemo, useState } from 'react'
import {
  CreditCardOutlined,
  EyeOutlined,
  SearchOutlined,
  ShoppingCartOutlined,
} from '@ant-design/icons'
import {
  Descriptions,
  Drawer,
  Flex,
  Input,
  Segmented,
  Select,
  Progress,
  Skeleton,
  Space,
  Tooltip,
  Typography,
} from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { useAdminOrders } from '../../features/orders/hooks/useAdminOrders'
import { SessionStatusTag } from '../../features/sessions/components/SessionStatusTag'
import type { AdminOrderRow, AdminOrderStatus } from '../../features/orders/types/admin-order.types'
import {
  ActionButton,
  DataTable,
  EmptyState,
  PageHeader,
  StatCard,
  StatGrid,
  StatusBadge,
  MetadataBadge,
  UserAvatar,
} from '../../shared/ui'
import {
  ORDER_STATUS_DICTIONARY,
  PAYMENT_STATUS_DICTIONARY,
} from '../../shared/i18n/status/order'
import { SESSION_PROGRESS_STAGE_DICTIONARY } from '../../shared/i18n/status/session'
import { resolveApiErrorMessage } from '../../shared/api/error-mapper'
import { presentStatus, statusLabel } from '../../shared/i18n/status/registry'

/**
 * Trang Quản lý Đơn hàng — **100% READ-ONLY**.
 *
 * ⚠ KHÔNG có nút "Tạo vụ thuê từ đơn", không có nút thao tác trạng thái.
 *   Mọi hành động ghi (tạo phiên, ghi tiến độ, thu hoạch, huỷ, thông báo)
 *   do **nhân viên (staff)** thực hiện trên app.
 *
 * ⚠ Nguồn dữ liệu: `GET /api/orders/admin` — danh sách đơn của **toàn bộ
 *   khách hàng** (roles 1 = Admin, 2 = Farm Operator), có phân trang
 *   server-side. Trước đây trang này phải hợp nhất 3 nguồn vì
 *   `GET /api/orders` chỉ trả đơn của chính user đăng nhập.
 */

type OrderTab = 'ALL' | AdminOrderStatus

/** Bộ lọc tab khớp **đúng 5 trạng thái** của BE (`orders.status`). */
const TAB_OPTIONS: Array<{ value: OrderTab; label: string }> = [
  { value: 'ALL', label: 'Tất cả' },
  { value: 'PENDING', label: 'Chờ xử lý' },
  { value: 'CONFIRMED', label: 'Đã xác nhận' },
  { value: 'PROCESSING', label: 'Đang canh tác' },
  { value: 'COMPLETED', label: 'Đã hoàn thành' },
  { value: 'CANCELLED', label: 'Đã hủy' },
]

export function OrderManagementPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [stageFilter, setStageFilter] = useState('ALL')
  const [searchText, setSearchText] = useState('')
  const [activeTab, setActiveTab] = useState<OrderTab>('ALL')
  const [selectedOrderId, setSelectedOrderId] = useState<number | null>(null)

  // ── Data from API (read-only) ──────────────────────────────────────────
  const {
    orders,
    paidRevenue,
    sessions,
    isLoading,
    isFetching,
    isError,
    error,
    refetch,
    sourceErrors,
  } = useAdminOrders()

  const detailOrder = orders.find(order => order.orderId === (id ? Number(id) : selectedOrderId)) ?? null
  const setDetailOrder = (order: AdminOrderRow | null) => { setSelectedOrderId(order?.orderId ?? null); if (!order && id) navigate('/orders', { replace: true }) }
  const linked = useCallback((order: AdminOrderRow) => sessions.filter(item => item.order_id === order.orderId), [sessions])
  const phase = useCallback((order: AdminOrderRow) => {
    const item = pickRepresentativeSession(linked(order))
    if (order.status === 'COMPLETED') return 'COMPLETED'
    return item ? resolveSessionPhase(item.current_stage ?? item.growth_status, item.status, item.harvest_ready) ?? 'UNSTARTED' : 'UNSTARTED'
  }, [linked])
  const session = detailOrder ? pickRepresentativeSession(linked(detailOrder)) : null
  const cultivationSummary = session ? {
    status: session.status,
    growth_stage: session.current_stage ?? session.growth_status,
    progress_percent: detailOrder?.status === 'COMPLETED' || session.status === 'COMPLETED' ? 100 : session.progress_percent,
    expected_harvest_date: isValidDateValue(session.harvest_date) ? session.harvest_date : session.end_at,
  } : null

  const filteredOrders = useMemo(() => {
    const q = searchText.trim().toLowerCase()
    return orders.filter((order) => {
      const matchesSearch = q
        ? [
            `#${order.orderId}`,
            ...sessions.filter(item => item.order_id === order.orderId).flatMap(item => item.trays.map(tray => tray.tray_code ?? '')),
            order.customerName,
            order.customerEmail,
            order.packageName,
            order.mushroomName,
          ].some((v) => v.toLowerCase().includes(q))
        : true

      const matchesTab = activeTab === 'ALL' || order.status === activeTab

      return matchesSearch && matchesTab && (stageFilter === 'ALL' || phase(order) === stageFilter)
    })
  }, [activeTab, orders, searchText, stageFilter, sessions, phase])

  const tabCounts = useMemo(() => {
    const counts: Record<string, number> = { ALL: orders.length }
    orders.forEach((order) => {
      counts[order.status] = (counts[order.status] ?? 0) + 1
    })
    return counts
  }, [orders])

  const summary = useMemo(
    () => ({
      total: orders.length,
      pending: tabCounts['PENDING'] ?? 0,
      processing: tabCounts['PROCESSING'] ?? 0,
    }),
    [orders, tabCounts],
  )

  const columns: ColumnsType<AdminOrderRow> = [
    {
      title: 'Mã đơn',
      dataIndex: 'orderCode',
      key: 'orderCode',
      className: 'mcms-session-mono',
      width: 130,
      render: (_, record) => (
        <Typography.Text code style={{ fontSize: 13 }}>
          {`#${record.orderId}`}
        </Typography.Text>
      ),
    },
    {
      title: 'Khách hàng',
      key: 'tenant',
      width: 190,
      render: (_, record) => (
        <Flex align="center" gap={8}>
          <UserAvatar name={record.customerName} size={32} />
          <Flex vertical gap={0} style={{ minWidth: 0 }}>
            <Typography.Text strong ellipsis={{ tooltip: record.customerName }}>
              {record.customerName}
            </Typography.Text>
            <Typography.Text
              type="secondary"
              style={{ fontSize: 12 }}
              ellipsis={{ tooltip: record.customerEmail }}
            >
              {record.customerEmail}
            </Typography.Text>
          </Flex>
        </Flex>
      ),
    },
    {
      title: 'Gói / Dịch vụ & Khay',
      key: 'package',
      width: 170,
      render: (_, record) => (
        <Flex vertical gap={4} style={{ minWidth: 0 }}>
          <Typography.Text ellipsis={{ tooltip: record.packageName }}>
            {record.packageName}
          </Typography.Text>
          <Typography.Text
            type="secondary"
            style={{ fontSize: 12 }}
            ellipsis={{ tooltip: record.mushroomName }}
          >
            {record.mushroomName}
          </Typography.Text>
          {(record.quantity != null || linked(record).some(item => item.trays.length > 0)) && (
            <Typography.Text type="secondary" style={{ fontSize: 11 }}>
              {[`${linked(record).flatMap(item => item.trays).length || record.quantity} khay`, Array.from(new Set(linked(record).flatMap(item => item.trays).map(tray => tray.floor_name || (tray.floor_number != null ? `Tầng ${tray.floor_number}` : '')).filter(Boolean))).join(' · ')].filter(Boolean).join(' · ')}
              {record.spawnIssued != null
                ? ` · ${record.spawnIssued} đơn vị phôi`
                : ''}
            </Typography.Text>
          )}
        </Flex>
      ),
    },
    {
      title: 'Tiến trình canh tác', key: 'session', width: 150,
      render: (_, record) => {
        const item = pickRepresentativeSession(linked(record))
        const key = phase(record)
        return <Flex vertical gap={4}><Typography.Text type="secondary">{key === 'UNSTARTED' ? 'Chưa bắt đầu' : MUSHROOM_GROWTH_PHASE_DICTIONARY[key as keyof typeof MUSHROOM_GROWTH_PHASE_DICTIONARY]?.label ?? 'Chưa cập nhật'}</Typography.Text>{(item || record.status === 'COMPLETED') && <Progress percent={key === 'COMPLETED' ? 100 : item?.progress_percent ?? 0} status={key === 'COMPLETED' ? 'success' : 'normal'} size="small" />}</Flex>
      },
    },
    {
      title: 'Thanh toán',
      key: 'payment',
      width: 140,
      render: (_, record) => {
        // ⚠ Tra qua từ điển trung tâm ⇒ **không bao giờ** lộ `payment_status`
        //   thô của BE (vd `REFUND_PENDING`) khi BE trả giá trị lạ.
        const payment = presentStatus(
          PAYMENT_STATUS_DICTIONARY,
          record.paymentStatus,
          'Chưa có thông tin',
        )
        return (
          <Flex vertical gap={2}>
            <StatusBadge tone={payment.tone} label={payment.label} />
            {record.totalAmount > 0 && (
              <Typography.Text
                type="secondary"
                style={{ fontSize: 11 }}
                className="mcms-session-mono"
              >
                {formatVND(record.totalAmount)}
              </Typography.Text>
            )}
          </Flex>
        )
      },
    },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      key: 'status',
      width: 120,
      render: (status: AdminOrderStatus, record) => {
        const order = presentStatus(ORDER_STATUS_DICTIONARY, status)
        const badge = <StatusBadge tone={order.tone} label={order.label} />
        // ⚠ Trạng thái **dẫn xuất** từ phiên (BE quên update `orders.status`
        //   ở luồng bàn giao thu hoạch) ⇒ ghi chú lại để admin không tưởng
        //   dữ liệu sai. Xem `derive-order-status.ts`.
        const harvest = linked(record).map(item => resolveSessionHarvestStatus(item.status, item.harvest_status)).find(item => item && item.label !== 'Chưa sẵn sàng')
        if (!record.statusDerived) return <Flex vertical gap={4}>{badge}{harvest && <MetadataBadge label={harvest.label} />}</Flex>
        return (
          <Tooltip title="Trạng thái này được suy ra từ trạng thái đơn canh tác: mọi đơn canh tác của đơn đã hoàn tất (bàn giao thu hoạch) nhưng hệ thống chưa cập nhật trạng thái đơn.">
            <span>{badge}</span>
          </Tooltip>
        )
      },
    },
    {
      title: 'Ngày tạo',
      dataIndex: 'createdAt',
      key: 'createdAt',
      className: 'mcms-session-mono',
      width: 120,
      render: (date: string | null) => (
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          {formatDate(date)}
        </Typography.Text>
      ),
    },
    {
      title: 'Hành động',
      key: 'actions',
      width: 70,
      align: 'right',
      fixed: 'right',
      render: (_, record) => (
        <ActionButton
          icon={<EyeOutlined />}
          label="Chi tiết"
          description={`Xem chi tiết đơn ${record.orderCode}`}
          variant="text"
          size="small"
          hideLabel
          onClick={() => setDetailOrder(record)}
        />
      ),
    },
  ]

  // ⚠ Skeleton chỉ hiện lần **đầu** (chưa có dữ liệu). Các lần đổi trang sau
  //   giữ bảng + spinner của antd để không nhảy layout.
  if (isLoading && orders.length === 0) {
    return (
      <div>
        <PageHeader
          title="Quản lý đơn hàng"
          description="Đang tải danh sách đơn của toàn bộ khách hàng…"
        />
        <Skeleton active paragraph={{ rows: 10 }} />
      </div>
    )
  }

  return (
    <div>
      <PageHeader
        title="Quản lý đơn hàng"
        description="Theo dõi đơn khách đặt từ ứng dụng — trạng thái thanh toán, tiến độ canh tác và lịch sử kiểm tra phôi."
        actions={
          <StatusBadge
            tone="warning"
            label={`${summary.pending} đơn chờ xử lý`}
          />
        }
      />

      {sourceErrors.map(item => <div key={item.source} style={{ marginBottom: 12 }}><LoadErrorAlert error={item.error} resource={item.source} onRetry={refetch} /></div>)}

      <StatGrid columns={4}>
        <StatCard
          title="Tổng đơn"
          value={summary.total}
          tone="neutral"
          icon={<ShoppingCartOutlined />}
          description="Tất cả đơn từ ứng dụng khách hàng"
        />
        <StatCard
          title="Chờ xử lý"
          value={summary.pending}
          tone="warning"
          highlightValue
          description="Đơn chờ thanh toán / chờ gán khay"
        />
        <StatCard
          title="Đang canh tác"
          value={summary.processing}
          tone="ok"
          highlightValue
          description="Đơn đang trong quá trình canh tác"
        />
        <StatCard
          title="DOANH THU ĐÃ THU"
          value={paidRevenue == null ? '—' : formatVND(paidRevenue)}
          tone="info"
          icon={<CreditCardOutlined />}
          description="Tổng đơn đã thanh toán"
        />
      </StatGrid>

      <Flex gap={12} wrap style={{ marginBottom: 'var(--mcms-space-4)' }}>
        <Input
          allowClear
          prefix={<SearchOutlined />}
          placeholder="Tìm mã đơn, tên khách, email, gói hoặc loại nấm"
          value={searchText}
          onChange={(e) => setSearchText(e.target.value)}
          style={{ width: 380, maxWidth: '100%' }}
        />
      </Flex>

      <Select aria-label="Giai đoạn sinh trưởng" value={stageFilter} onChange={setStageFilter} style={{ width: 240, marginBottom: 16 }} options={[{ value: 'ALL', label: 'Tất cả giai đoạn' }, { value: 'UNSTARTED', label: 'Chưa bắt đầu' }, ...Object.entries(MUSHROOM_GROWTH_PHASE_DICTIONARY).map(([value, entry]) => ({ value, label: entry.label }))]} />
      <Segmented<OrderTab>
        value={activeTab}
        onChange={setActiveTab}
        options={TAB_OPTIONS.map((opt) => ({
          ...opt,
          label:
            opt.value === 'ALL'
              ? `Tất cả (${tabCounts.ALL})`
              : `${opt.label} (${tabCounts[opt.value] ?? 0})`,
        }))}
        style={{ marginBottom: 'var(--mcms-space-5)' }}
      />

      <DataTable<AdminOrderRow>
        dataSource={filteredOrders}
        columns={columns}
        rowKey="orderId"
        size="small"
        loading={isLoading}
        isFetching={isFetching}
        error={
          isError
            ? {
                message: resolveApiErrorMessage(
                  error,
                  'tải danh sách đơn đặt',
                ),
              }
            : null
        }
        onRetry={() => void refetch()}
        emptyTitle="Chưa có đơn đặt nào"
        emptyDescription="Các đơn khách hàng đặt từ ứng dụng sẽ xuất hiện tại đây."
        pagination={{
          pageSize: 20,
          showSizeChanger: true,
          showTotal: (total) => `${total} đơn`,
        }}
        scrollX={1090}
        tableLayout="fixed"
      />

      {/* ── Drawer chi tiết đơn (read-only) ───────────────────────────── */}
      <Drawer
        rootClassName="mcms-session-drawer"
        title={
          detailOrder ? (
            <Space>
              <Typography.Text strong>Đơn hàng #{detailOrder.orderId}</Typography.Text>
              <StatusBadge {...presentStatus(PAYMENT_STATUS_DICTIONARY, detailOrder.paymentStatus)} />
              <StatusBadge
                {...presentStatus(ORDER_STATUS_DICTIONARY, detailOrder.status)}
              />
            </Space>
          ) : (
            'Chi tiết đơn'
          )
        }
        open={Boolean(detailOrder)}
        onClose={() => setDetailOrder(null)}
        size="large"
        destroyOnHidden
      >
        {detailOrder && (
          <OrderAuditTabs
            key={detailOrder.orderId}
            orderId={detailOrder.orderId}
            orderStatus={detailOrder.status}
            sessions={linked(detailOrder)}
          >{({ phone, spawnIssued }) => <Flex vertical gap={20}>
            {/* ── Thông tin đơn ─────────────────────────────────────── */}
            <Descriptions
              column={1}
              size="small"
              bordered
              title="Thông tin đơn"
              items={[
                {
                  key: 'tenant',
                  label: 'Khách hàng',
                  children: (
                    <Flex align="center" gap={8}>
                      <UserAvatar name={detailOrder.customerName} size={32} />
                      <Flex vertical gap={0}>
                        <Typography.Text strong>
                          {detailOrder.customerName}
                        </Typography.Text>
                        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                          {detailOrder.customerEmail}
                        </Typography.Text>
                      </Flex>
                    </Flex>
                  ),
                },
                { key: 'phone', label: 'SĐT', children: phone || (detailOrder.customerPhone !== '—' ? detailOrder.customerPhone : null) || 'Chưa ghi nhận' },
                { key: 'spawnRequested', label: 'Số phôi yêu cầu', children: linked(detailOrder).length ? linked(detailOrder).reduce((sum, item) => sum + (item.spawn_quantity ?? 0), 0) : 'Chưa ghi nhận' },
                { key: 'spawnIssued', label: 'Số phôi đã cấp', children: spawnIssued ?? detailOrder.spawnIssued ?? 'Chưa ghi nhận' },
                {
                  key: 'createdAt',
                  label: 'Ngày tạo',
                  className: 'mcms-session-mono',
                  children: formatDate(detailOrder.createdAt),
                },
                {
                  key: 'package',
                  label: 'Gói thuê',
                  children: detailOrder.packageName,
                },
                {
                  key: 'mushroom',
                  label: 'Loại nấm',
                  children: detailOrder.mushroomName,
                },

              ]}
            />

            {/* ── Thanh toán ─────────────────────────────────────────── */}
            <Descriptions
              column={1}
              size="small"
              bordered
              title={
                <Space>
                  Thanh toán PayOS
                </Space>
              }
              items={[
                {
                  key: 'status',
                  label: 'Trạng thái',
                  children: (() => {
                    const paymentStatus = detailOrder.paymentStatus
                    return (
                      <StatusBadge
                        {...presentStatus(
                          PAYMENT_STATUS_DICTIONARY,
                          paymentStatus,
                          'Chưa có thông tin',
                        )}
                      />
                    )
                  })(),
                },
                {
                  key: 'amount',
                  label: 'Số tiền',
                  children: (
                    <Typography.Text strong type="danger">
                      {formatVND(
                        detailOrder.totalAmount,
                      )}
                    </Typography.Text>
                  ),
                },
              ]}
            />

            <OrderAssignedTrays trays={linked(detailOrder).flatMap(item => item.trays)} />

            {/* ── Trạng thái canh tác (từ customer API) ─────────────── */}
            <div>
              <Typography.Title level={5} style={{ marginTop: 0 }}>
                Trạng thái canh tác
              </Typography.Title>
              {cultivationSummary ? (
                <Descriptions
                  column={1}
                  size="small"
                  bordered
                  items={[
                    {
                      key: 'status',
                      label: 'Trạng thái',
                      children:
                        cultivationSummary.status ? (
                          <SessionStatusTag status={cultivationSummary.status} />
                        ) : (
                          '—'
                        ),
                    },
                    {
                      key: 'stage',
                      label: 'Giai đoạn',
                      children: statusLabel(
                        SESSION_PROGRESS_STAGE_DICTIONARY,
                        cultivationSummary.growth_stage,
                        'Chưa ghi nhận',
                      ),
                    },
                    {
                      key: 'progress',
                      label: 'Tiến độ',
                      children:
                        formatSessionProgress(cultivationSummary.progress_percent),
                    },
                    {
                      key: 'harvest',
                      label: 'Dự kiến thu hoạch',
                      children: cultivationSummary.expected_harvest_date
                        ? formatDate(cultivationSummary.expected_harvest_date)
                        : '—',
                    },
                  ]}
                />
              ) : (
                <EmptyState
                  title="Chưa có dữ liệu canh tác"
                  description="Đơn hàng chưa bắt đầu canh tác"
                />
              )}
            </div>

            <Flex align="center" gap={6} wrap>
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                Đơn đặt được tạo và thanh toán trên ứng dụng khách hàng. Trang
                quản trị chỉ theo dõi trạng thái, không thực hiện thao tác ghi.
              </Typography.Text>
            </Flex>

            {isLoading && <Skeleton active paragraph={{ rows: 2 }} />}
          </Flex>}</OrderAuditTabs>
        )}
      </Drawer>
    </div>
  )
}
