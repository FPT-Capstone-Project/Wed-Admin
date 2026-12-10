import { useRef, useState } from 'react'
import { Button, Flex, Input, Typography } from 'antd'

interface Props {
  disabled: boolean
  pending: boolean
  onSubmit: (payload: { message: string }) => Promise<boolean>
}

export function ComplaintReplyComposer({ disabled, pending, onSubmit }: Props) {
  const [text, setText] = useState('')
  const sending = useRef(false)
  async function send() {
    if (!text.trim() || disabled || pending || sending.current) return
    sending.current = true
    try {
      if (await onSubmit({ message: text.trim() })) {
        setText('')
      }
    } finally {
      sending.current = false
    }
  }
  return <Flex vertical gap={10} style={{ marginTop: 16 }}>
    {disabled && <Typography.Text type="secondary">Khiếu nại đã kết thúc. Chỉ quản trị viên có thể mở lại để tiếp tục trao đổi.</Typography.Text>}
    <Input.TextArea aria-label="Nội dung tin nhắn" placeholder="Nhập tin nhắn trao đổi với khách hàng" value={text} maxLength={10000} autoSize={{ minRows: 2, maxRows: 6 }} disabled={disabled || pending} onChange={event => setText(event.target.value)} onPressEnter={event => {
      if (!event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); void send() }
    }} />
    <Flex justify="flex-end">
      <Button type="primary" loading={pending} disabled={disabled || pending || !text.trim()} onClick={() => void send()}>Gửi</Button>
    </Flex>
  </Flex>
}
