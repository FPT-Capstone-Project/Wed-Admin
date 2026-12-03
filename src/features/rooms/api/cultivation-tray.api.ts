import { apiClient } from '../../../shared/api/client'
import { ensureArray, ensureObject } from '../../../shared/api/response-normalizer'
import type {
  CultivationTray,
  CultivationTrayListQuery,
} from '../../../types/cultivation'

/**
 * Admin đọc thông tin khay và quản lý mã QR định danh.
 * Thao tác thêm / sửa / xoá hạ tầng vẫn được thực hiện trên mobile app.
 */
export const cultivationTrayApi = {
  async regenerateTrayQr(id: number): Promise<void> {
    await apiClient.post(`/api/cultivation-trays/${id}/qr/regenerate`, undefined, { skipGlobalErrorToast: true })
  },

  async getTrayQrImage(id: number, signal?: AbortSignal): Promise<Blob> {
    const response = await apiClient.get<Blob>(`/api/cultivation-trays/${id}/qr`, {
      responseType: 'blob', signal, skipGlobalErrorToast: true,
      headers: { Accept: 'image/png', 'Cache-Control': 'no-cache' },
    })
    if (!(response.data instanceof Blob) || !response.data.type.startsWith('image/')) {
      throw new Error('Ảnh QR trả về không hợp lệ.')
    }
    return response.data
  },

  async backfillTrayQr(): Promise<void> {
    await apiClient.post('/api/cultivation-trays/qr/backfill', undefined, { skipGlobalErrorToast: true })
  },

  async list(query: CultivationTrayListQuery = {}): Promise<CultivationTray[]> {
    const response = await apiClient.get<unknown>(
      '/api/cultivation-trays',
      { params: query },
    )
    return ensureArray<CultivationTray>(response.data)
  },

  async getById(id: number): Promise<CultivationTray | null> {
    const response = await apiClient.get<unknown>(
      `/api/cultivation-trays/${id}`,
    )
    return ensureObject<CultivationTray>(response.data)
  },
}
