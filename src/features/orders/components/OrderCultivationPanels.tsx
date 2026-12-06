import { useState } from 'react'
import { Flex, Segmented, Skeleton } from 'antd'
import { EmptyState } from '../../../shared/ui'
import { LoadErrorAlert } from '../../../shared/ui/LoadErrorAlert'
import { QueryFeedback } from '../../../shared/ui/QueryFeedback'
import type { AdminCultivationSessionDto } from '../../sessions/types/admin-session.types'
import { SessionProgressHistory } from '../../sessions/components/SessionProgressHistory'
import { SessionGrowthStatus } from '../../sessions/components/SessionGrowthStatus'
import { DailyInspectionList } from '../../sessions/components/DailyInspectionList'
import { GalleryPhotoGrid } from '../../sessions/components/GalleryPhotoGrid'
import { SessionGalleryModal } from '../../sessions/components/SessionGalleryModal'
import { SessionIoTHistoryTab } from '../../sessions/components/SessionIoTHistoryTab'
import { SpawnInspectionList } from '../../farm/components/SpawnInspectionList'
import { useSpawnInspections } from '../../farm/hooks/useFarm'
import { useSessionGallery } from '../../sessions/hooks/useSessionGallery'
import { useSessionDailyInspections } from '../../sessions/hooks/useSessionInspections'
import { toSessionFloorKey } from '../../sessions/utils/session-floor-matching.utils'

export function OrderGrowth({ id, status }: { id: number; status: string }) {
  return <Flex vertical gap={16}><SessionProgressHistory sessionId={id} /><SessionGrowthStatus sessionId={id} status={status} /></Flex>
}
export function OrderInspections({ id }: { id: number }) {
  const [section, setSection] = useState('spawn')
  const spawn = useSpawnInspections(id, { enabled: section === 'spawn' })
  const trays = useSessionDailyInspections(id, {}, { enabled: section === 'trays' })
  return <Flex vertical gap={16}>
    <Segmented aria-label="Loại kiểm tra" value={section} onChange={setSection} options={[{ value: 'spawn', label: 'Kiểm tra phôi' }, { value: 'trays', label: 'Kiểm tra khay' }]} />
    {section === 'spawn' ? <><QueryFeedback query={spawn} />{!spawn.isError && <SpawnInspectionList inspections={spawn.data?.inspections ?? []} />}</> : <><QueryFeedback query={trays} />{!trays.isError && <DailyInspectionList inspections={trays.data?.inspections ?? []} showTrayLabel />}</>}
  </Flex>
}
function Photos({ id, orderId }: { id: number; orderId: number }) {
  const gallery = useSessionGallery(id, true)
  const [open, setOpen] = useState(false)
  const [galleryGroup, setGalleryGroup] = useState('all')
  return <Flex vertical gap={12}>
    {gallery.isLoading ? <Skeleton active /> : gallery.isError ? <LoadErrorAlert error={gallery.error} resource="ảnh kiểm tra" onRetry={gallery.refetch} /> : gallery.photos.length ? <GalleryPhotoGrid photos={gallery.photos} onSelect={(_, group) => { setGalleryGroup(group); setOpen(true) }} /> : <EmptyState title="Chưa có ảnh kiểm tra" />}
    <SessionGalleryModal key={`${id}-${galleryGroup}-${open}`} initialGroup={galleryGroup} open={open} onCancel={() => setOpen(false)} photos={gallery.photos} stats={gallery.stats} isLoading={gallery.isLoading} error={gallery.error} onRetry={gallery.refetch} contextLabel={`Đơn hàng #${orderId}`} />
  </Flex>
}
export function OrderMedia({ session, orderId }: { session: AdminCultivationSessionDto; orderId: number }) {
  const [section, setSection] = useState('photos')
  return <Flex vertical gap={16}>
    <Segmented aria-label="Ảnh và môi trường" value={section} onChange={setSection} options={[{ value: 'photos', label: 'Thư viện ảnh' }, { value: 'iot', label: 'Lịch sử IoT' }]} />
    {section === 'photos' ? <Photos id={session.session_id} orderId={orderId} /> : <SessionIoTHistoryTab sessionId={session.session_id}
      fallbackFloorIds={[...new Set(session.trays.flatMap(tray => tray.floor_id == null ? [] : [tray.floor_id]))]}
      floorKeys={session.trays.map(toSessionFloorKey)} sessionStart={session.start_at} sessionEnd={session.end_at} sessionStatus={session.status} />}
  </Flex>
}
