import { App as AntdApp, ConfigProvider } from 'antd'
import viVN from 'antd/locale/vi_VN'
import { RouterProvider } from 'react-router-dom'
import { router } from './app/router'
import { mcmsTheme } from './app/theme/theme'
import { QueryProvider } from './app/providers/QueryProvider'
import { RealtimeProvider } from './shared/realtime/realtime-provider'
import { ErrorToastBridge } from './shared/api/ErrorToastBridge'
import './App.css'
import './styles/design-system.css'

function App() {
  return (
    <ConfigProvider locale={viVN} theme={mcmsTheme} pagination={{ showSizeChanger: false }}>
      <AntdApp>
        <ErrorToastBridge />
        <QueryProvider>
          <RealtimeProvider><RouterProvider router={router} /></RealtimeProvider>
        </QueryProvider>
      </AntdApp>
    </ConfigProvider>
  )
}

export default App
