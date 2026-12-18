import { useQueries } from '@tanstack/react-query'
import type { Camera, CameraHealth, CameraStatus } from '../../../types/camera.types'
import { cameraApi } from '../api/camera.api'
import { cameraKeys } from './useCameras'

export function cameraConnectionStatus(health?: CameraHealth): CameraStatus | undefined {
  if (!health) return undefined
  if (health.status === 'INACTIVE') return 'INACTIVE'
  return health.online ? 'ONLINE' : 'OFFLINE'
}

export function useCameraHealthChecks(cameras: Camera[], enabled = true) {
  return useQueries({
    queries: cameras.map(camera => ({
      queryKey: [...cameraKeys.all, 'health', camera.id, camera.configuredStatus],
      queryFn: ({ signal }: { signal: AbortSignal }) => cameraApi.checkHealth(camera.id, {}, signal),
      enabled: enabled && camera.id > 0,
      staleTime: 30_000,
      retry: false,
      refetchOnWindowFocus: false,
    })),
  })
}
