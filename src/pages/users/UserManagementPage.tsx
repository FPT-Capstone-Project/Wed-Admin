import { formatDate } from '../../shared/utils/date'
import { PresenceBadge } from '../../shared/realtime/PresenceBadge'
import { PageHeader } from '../../shared/ui/PageHeader'
import '../../styles/reports-users-industrial.css'
import { Suspense, useMemo, useState } from 'react'
import {
  CheckCircleOutlined,
  EyeOutlined,
  LockOutlined,
  ReloadOutlined,
  SearchOutlined,
  UserOutlined,
} from '@ant-design/icons'
import {
  Avatar,
  Button,
  Empty,
  Flex,
  Input,
  Select,
  Skeleton,
  Typography,
} from 'antd'
import type { ColumnsType } from 'antd/es/table'
import {
  ROLE_OPTIONS,
  USER_STATUS_OPTIONS,
  getRoleLabel,
} from '../../features/users/user-status.config'
import { USER_STATUS_DICTIONARY } from '../../shared/i18n/status/user'
import { presentStatus } from '../../shared/i18n/status/registry'
import { useUsers } from '../../features/users/hooks/useUsers'
import type {
  UserListQuery,
  UserStatus,
  UserWithRole,
} from '../../types/user.types'
import { ActionButton, MetadataBadge, StatCard, StatGrid, StatusBadge, DataTable } from '../../shared/ui'
import { UserDetailDrawer } from '../../app/router/lazy-modals'
import { resolveApiErrorMessage } from '../../shared/api/error-mapper'

const PAGE_SIZE = 20

export function UserManagementPage() {
  const [searchText, setSearchText] = useState('')
  const [roleFilter, setRoleFilter] = useState<number | undefined>()
  const [statusFilter, setStatusFilter] = useState<UserStatus | undefined>()
  const [currentPage, setCurrentPage] = useState(1)
  const [selectedUserId, setSelectedUserId] = useState<number | null>(null)

  // ── Query params ───────────────────────────────────────────────────────
  const listQuery = useMemo<UserListQuery>(
    () => ({ roleId: roleFilter }),
    [roleFilter],
  )

  const {
    data,
    isLoading,
    isFetching,
    isError,
    error,
    refetch,
  } = useUsers(listQuery)
  const users = useMemo(() => data ?? [], [data])

  // BE chỉ hỗ trợ lọc theo roleId → tìm kiếm + lọc status làm phía client.
  const filteredUsers = useMemo(() => {
    const keyword = searchText.trim().toLowerCase()

    return users.filter((user) => {
      const matchesSearch = keyword
        ? [user.full_name, user.email, user.phone ?? '', user.address ?? ''].some(
            (value) => value.toLowerCase().includes(keyword),
          )
        : true
      const matchesStatus = statusFilter ? user.status === statusFilter : true

      return matchesSearch && matchesStatus
    })
  }, [searchText, statusFilter, users])

  const stats = useMemo(
    () => ({
      total: users.length,
      active: users.filter((u) => u.status === 'ACTIVE').length,
      blocked: users.filter((u) => u.status === 'BLOCKED').length,
    }),
    [users],
  )

  const selectedUser = useMemo(
    () => users.find((user) => user.user_id === selectedUserId) ?? null,
    [selectedUserId, users],
  )

  const maxPage = Math.max(1, Math.ceil(filteredUsers.length / PAGE_SIZE))
  const visiblePage = Math.min(currentPage, maxPage)

  const columns = useMemo<ColumnsType<UserWithRole>>(
    () => [
      {
        title: 'Mã',
        dataIndex: 'user_id',
        key: 'user_id',
        width: 64,
        className: 'users-table-nowrap',
        render: (value: number) => (
          <Typography.Text strong>#{value}</Typography.Text>
        ),
      },
      {
        title: 'Họ và tên',
        dataIndex: 'full_name',
        key: 'full_name',
        ellipsis: true,
        render: (value: string, user) => {
          const trimmed = value?.trim() ?? ''
          const initial = trimmed ? trimmed.charAt(0).toUpperCase() : 'U'
          return (
            <Flex align="center" gap={8} style={{ minWidth: 0 }}>
              <Avatar
                size={32}
                style={{
                  backgroundColor: 'var(--mcms-surface-muted)',
                  color: 'var(--mcms-text-muted)',
                  border: '1px solid var(--mcms-border)',
                  fontWeight: 'var(--mcms-weight-semibold)',
                  fontSize: 15,
                  flexShrink: 0,
                }}
              >
                {initial}
              </Avatar>
              <Flex vertical gap={1} style={{ minWidth: 0, flex: 1 }}>
                <Typography.Text strong ellipsis={{ tooltip: value }}>
                  {value}
                </Typography.Text>
                {user.address && (
                  <Typography.Text
                    type="secondary"
                    style={{ fontSize: 12 }}
                    ellipsis={{ tooltip: user.address }}
                  >
                    {user.address}
                  </Typography.Text>
                )}
              </Flex>
            </Flex>
          )
        },
      },
      {
        title: 'Email',
        dataIndex: 'email',
        key: 'email',
        ellipsis: true,
        render: (value: string) => (
          <Typography.Text ellipsis={{ tooltip: value }} style={{ display: 'block' }}>
            {value}
          </Typography.Text>
        ),
      },
      {
        title: 'Số điện thoại',
        dataIndex: 'phone',
        key: 'phone',
        width: 115,
        className: 'users-table-nowrap',
        render: (value: string | null) =>
          value ?? <Typography.Text type="secondary">—</Typography.Text>,
      },
      {
        title: 'Vai trò',
        dataIndex: 'role_id',
        key: 'role_id',
        width: 150,
        className: 'users-table-nowrap',
        render: (roleId: number, user) => {
          const roleLabel = getRoleLabel(roleId, user.role_name)
          /*
           * ⚠ KHÔNG hiển thị `role_description` (mô tả tiếng Anh dài) ở đây.
           *
           *   Lý do: cột này bị đẩy rộng ⇒ cột "Ngày tạo" bị đẩy ra khỏi
           *   khung hình trên laptop 1280–1536px. Mô tả vai trò là thông tin
           *   **tham chiếu**, không phải thông tin cần đọc ở bảng danh sách
           *   ⇒ chỉ hiện **badge tên vai trò tiếng Việt** (không kèm mô tả).
           */
          return <MetadataBadge label={roleLabel} />
        },
      },
      {
        title: 'Trạng thái',
        dataIndex: 'status',
        key: 'status',
        width: 122,
        className: 'users-table-nowrap',
        render: (status: UserStatus) => (
          <StatusBadge {...presentStatus(USER_STATUS_DICTIONARY, status)} />
        ),
      },
      { title: 'Kết nối', key: 'presence', width: 128, className: 'users-table-nowrap', render: (_, user) => <PresenceBadge userId={user.user_id} /> },
      {
        title: 'Ngày tạo',
        dataIndex: 'created_at',
        key: 'created_at',
        width: 115,
        className: 'users-table-nowrap',
        render: (value: string | null | undefined) => (
          <Flex vertical>
            <span>{formatDate(value, 'HH:mm')}</span>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              {formatDate(value, 'DD/MM/YYYY')}
            </Typography.Text>
          </Flex>
        ),
      },
      {
        // ⚠ Cột hành động CHỈ có nút "Xem" — web admin ở chế độ chỉ xem:
        // không tạo tài khoản, không khoá / mở khoá (việc này thuộc staff).
        title: 'Hành động',
        key: 'actions',
        width: 88,
        align: 'center',
        className: 'users-table-nowrap',
        render: (_, user) => (
          <ActionButton
            icon={<EyeOutlined />}
            label="Xem"
            description={`Xem chi tiết ${user.full_name}`}
            variant="text"
            hideLabel
            onClick={() => setSelectedUserId(user.user_id)}
          />
        ),
      },
    ],
    [],
  )

  return (
    <div>
      <PageHeader title="Quản lý tài khoản" />

      <StatGrid columns={3}>
        <StatCard
          title="Tổng tài khoản"
          value={stats.total}
          tone="info"
          icon={<UserOutlined />}
          description="Tất cả tài khoản trong hệ thống"
        />
        <StatCard
          title="Đang hoạt động"
          value={stats.active}
          tone="ok"
          icon={<CheckCircleOutlined />}
          description="Tài khoản đang được phép đăng nhập"
        />
        <StatCard
          title="Đã khoá"
          value={stats.blocked}
          tone="danger"
          icon={<LockOutlined />}
          description="Tài khoản bị tạm khoá hoặc đình chỉ"
        />
      </StatGrid>

      <Flex gap={12} wrap style={{ marginBottom: 16 }}>
        <Input
          allowClear
          prefix={<SearchOutlined />}
          placeholder="Tìm tên, email, SĐT, địa chỉ"
          value={searchText}
          onChange={(event) => {
            setSearchText(event.target.value)
            setCurrentPage(1)
          }}
          style={{ width: 320, maxWidth: '100%' }}
          aria-label="Tìm tài khoản"
        />

        <Select
          allowClear
          placeholder="Lọc theo vai trò"
          value={roleFilter}
          onChange={(value) => {
            setRoleFilter(value)
            setCurrentPage(1)
          }}
          options={ROLE_OPTIONS.map((option) => ({
            value: option.roleId,
            label: option.label,
          }))}
          style={{ width: 200 }}
          aria-label="Lọc theo vai trò"
        />

        <Select
          allowClear
          placeholder="Lọc theo trạng thái"
          value={statusFilter}
          onChange={(value) => {
            setStatusFilter(value)
            setCurrentPage(1)
          }}
          options={USER_STATUS_OPTIONS}
          style={{ width: 190 }}
          aria-label="Lọc theo trạng thái"
        />

        <Button
          icon={<ReloadOutlined />}
          onClick={() => void refetch()}
          loading={isFetching}
        >
          Tải lại
        </Button>
      </Flex>

      {isLoading && !data ? <Skeleton active paragraph={{ rows: 8 }} /> : isError ? (
        <Empty
          description={
            <Flex vertical align="center" gap={4}>
              <Typography.Text type="danger">
                Không tải được danh sách tài khoản.
              </Typography.Text>
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                {resolveApiErrorMessage(error, 'tải danh sách tài khoản')}
              </Typography.Text>
            </Flex>
          }
        />
      ) : filteredUsers.length === 0 && !isLoading ? (
        <Empty description="Chưa có tài khoản phù hợp" />
      ) : (
        <DataTable<UserWithRole>
          className="mcms-users-table"
          rowKey="user_id"
          columns={columns}
          dataSource={filteredUsers}
          loading={isLoading}
          isFetching={isFetching}
          emptyTitle="Không có tài khoản phù hợp"
          pagination={{
            current: visiblePage,
            pageSize: PAGE_SIZE,
            total: filteredUsers.length,
            showSizeChanger: false,
            showTotal: (total, range) => `${range[0]}-${range[1]} / ${total}`,
            onChange: setCurrentPage,
          }}
          scrollX={960}
          tableLayout="fixed"
        />
      )}

            <Suspense fallback={null}>
              <UserDetailDrawer
              userId={selectedUserId}
              user={selectedUser}
              onClose={() => setSelectedUserId(null)}
              />
            </Suspense>
    </div>
  )
}
