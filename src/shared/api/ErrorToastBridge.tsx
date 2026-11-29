import { App } from 'antd'
import { useEffect } from 'react'
import { registerErrorToastHandler } from './error-toast'

export function ErrorToastBridge() {
  const { message } = App.useApp()
  useEffect(() => registerErrorToastHandler(text => { void message.error(text) }), [message])
  return null
}
