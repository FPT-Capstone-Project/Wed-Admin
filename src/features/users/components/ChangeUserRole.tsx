import { useState } from 'react'
import { Alert, App, Button, Select, Tooltip, Typography } from 'antd'
import { useAuthStore } from '../../auth/store/auth.store'
import { useUpdateUserRole } from '../hooks/useUsers'
import { ROLE_OPTIONS, getRoleLabel } from '../user-status.config'
import type { UserAccountDetail } from '../../../types/user.types'
import { resolveApiErrorMessage } from '../../../shared/api/error-mapper'

export function ChangeUserRole({ user }: { user: UserAccountDetail }) {
  const selfId = useAuthStore(s => s.user?.id)
  const [roleId, setRoleId] = useState(user.role_id)
  const mutation = useUpdateUserRole()
  const { modal, message } = App.useApp()
  const isSelf = selfId === user.user_id
  return <div>
    <Typography.Title level={5}>Đổi vai trò</Typography.Title>
    <Tooltip title={isSelf ? 'Bạn không thể tự đổi vai trò của chính mình.' : undefined}>
      <div><Select aria-label="Vai trò mới" style={{ width: '100%' }} value={roleId} disabled={isSelf || mutation.isPending}
        onChange={setRoleId} options={ROLE_OPTIONS.map(r => ({ value: r.roleId, label: r.label }))} /></div>
    </Tooltip>
    <Typography.Paragraph type="secondary">{ROLE_OPTIONS.find(r => r.roleId === roleId)?.description}</Typography.Paragraph>
    <Button disabled={isSelf || roleId === user.role_id} loading={mutation.isPending} onClick={() => {
      if (isSelf) return
      modal.confirm({ title: 'Xác nhận đổi vai trò', okText: 'Đổi vai trò', cancelText: 'Hủy',
        content: <><p>Đổi vai trò của {user.full_name} thành {getRoleLabel(roleId)}?</p>
          {(user.order_count > 0 || user.cultivation_session_count > 0) && <Alert type="warning" showIcon title="Tài khoản đã có đơn hàng hoặc phiên canh tác. Thay đổi vai trò có thể ảnh hưởng quyền truy cập dữ liệu hiện có." />}</>,
        onOk: async () => {
          try { await mutation.mutateAsync({ userId: user.user_id, payload: { roleId } }); void message.success('Đã đổi vai trò tài khoản.') }
          catch (error) { void message.error(resolveApiErrorMessage(error, 'đổi vai trò')); throw error }
        },
      })
    }}>Lưu thay đổi vai trò</Button>
  </div>
}
