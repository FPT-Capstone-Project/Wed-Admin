import { SearchOutlined } from '@ant-design/icons'
import {
Button,
Empty,
Flex,
Input,
Pagination,
Select,
Skeleton,
} from 'antd'
import { Suspense,useMemo,useState } from 'react'
import { CultivationGalleryModal } from '../../../app/router/lazy-modals'
import { StatCard, StatGrid } from '../../../shared/ui'
import { LoadErrorAlert } from '../../../shared/ui/LoadErrorAlert'
import { PageHeader } from '../../../shared/ui/PageHeader'
import { CultivationBatchCard } from '../components/CultivationBatchCard'
import { useCultivationBatches } from '../hooks/useCultivationBatches'
import { useFallbackInterval } from '../../../shared/realtime/use-fallback-interval'
import {
GROWTH_STAGE_META,
type CultivationBatch,
type GrowthStage,
type SpawnHealthFilter,
} from '../types/cultivation.types'

const STAGE_OPTIONS = (
  Object.keys(GROWTH_STAGE_META) as GrowthStage[]
).map((value) => ({ value, label: GROWTH_STAGE_META[value].label }))

const HEALTH_OPTIONS: Array<{ value: SpawnHealthFilter; label: string }> = [
  { value: 'ALL', label: 'Tất cả sức khỏe' },
  { value: 'NORMAL', label: 'Bình thường' },
  { value: 'WARNING', label: 'Cần theo dõi' },
  { value: 'ABNORMAL', label: 'Bất thường' },
  { value: 'UNKNOWN', label: 'Chưa kiểm tra' },
]

const PAGE_SIZE = 10

/**
 * Trang Theo dõi sinh trưởng — **100% READ-ONLY**.
 *
 * Dữ liệu thật từ:
 *   - `GET /api/farm/sessions` (tiến độ + giai đoạn + khách)
 *   - `GET /api/farm/sessions` (phôi đã cấp / còn lại)
 *   - `GET /api/farm/sessions/{id}/spawn-inspections` (lịch sử kiểm tra phôi +
 *     ảnh thực tế trên Cloudinary)
 *
 * ⚠ Không có nút chỉnh sửa / chuyển giai đoạn / ghi nhận kiểm tra phôi —
 *   các thao tác đó do nhân viên (staff) thực hiện trên mobile app.
 */
export function CultivationManagementPage() {
  const [searchText, setSearchText] = useState('')
  const [stageFilter, setStageFilter] = useState<GrowthStage | undefined>()
  const [mushroomFilter, setMushroomFilter] = useState<string | undefined>()
  const [healthFilter, setHealthFilter] = useState<SpawnHealthFilter>('ALL')
  const [currentPage, setCurrentPage] = useState(1)
  const [galleryBatch, setGalleryBatch] = useState<CultivationBatch | null>(null)

  const fallbackInterval = useFallbackInterval(60_000)
  const { data, isLoading, isError, error, refetch } = useCultivationBatches({ refetchInterval: galleryBatch ? false : fallbackInterval, refetchIntervalInBackground: false })

  const batches = useMemo(() => data?.batches ?? [], [data])
  const stats = data?.stats

  const mushroomOptions = useMemo(() => {
    const unique = new Set(
      batches.map((batch) => batch.mushroomType).filter(Boolean),
    )
    return [...unique].map((value) => ({ value, label: value }))
  }, [batches])

  const filteredBatches = useMemo(() => {
    const keyword = searchText.trim().toLowerCase()

    return batches.filter((batch) => {
      const matchesSearch = keyword
        ? [
            batch.batchCode,
            batch.tenantName,
            batch.mushroomType,
            ...batch.trays.map((tray) => tray.code),
          ]
            .filter(Boolean)
            .some((value) => value.toLowerCase().includes(keyword))
        : true
      const matchesStage = stageFilter
        ? batch.currentStage === stageFilter
        : true
      const matchesMushroom = mushroomFilter
        ? batch.mushroomType === mushroomFilter
        : true
      const matchesHealth =
        healthFilter === 'ALL' ? true : batch.healthStatus === healthFilter

      return matchesSearch && matchesStage && matchesMushroom && matchesHealth
    })
  }, [batches, healthFilter, mushroomFilter, searchText, stageFilter])

  const maxPage = Math.max(1, Math.ceil(filteredBatches.length / PAGE_SIZE))
  const visiblePage = Math.min(currentPage, maxPage)
  const visibleBatches = filteredBatches.slice(
    (visiblePage - 1) * PAGE_SIZE,
    visiblePage * PAGE_SIZE,
  )

  const hasFilters = Boolean(
    searchText || stageFilter || mushroomFilter || healthFilter !== 'ALL',
  )

  const resetFilters = () => {
    setSearchText('')
    setStageFilter(undefined)
    setMushroomFilter(undefined)
    setHealthFilter('ALL')
    setCurrentPage(1)
  }

  if (isLoading) {
    return <Skeleton active paragraph={{ rows: 10 }} />
  }

  if (isError) return <LoadErrorAlert error={error} resource="dữ liệu sinh trưởng" onRetry={refetch} />

  return (
    <div>
      <PageHeader title="Theo dõi sinh trưởng" description="Theo dõi tiến độ nuôi trồng và hình ảnh kiểm tra, cân đo thu hoạch của từng mẻ nấm." />

      <StatGrid columns={4} gap={12} style={{ marginBottom: 20 }}>
        <StatCard
          title="Tổng mẻ canh tác"
          value={stats?.total ?? 0}
          tone="neutral"
          description="Đơn canh tác đang theo dõi trong hệ thống"
        />
        <StatCard
          title="Ảnh kiểm tra phôi"
          value={stats?.totalPhotos ?? 0}
          tone="info"
          description="Ảnh thực tế lưu trên Cloudinary"
        />
        <StatCard
          title="Lần kiểm tra phôi"
          value={stats?.totalInspections ?? 0}
          tone="ok"
          description="Tổng số lần nhân viên đã kiểm tra"
        />
        <StatCard
          title="Phôi bất thường"
          value={stats?.abnormalCount ?? 0}
          tone={stats?.abnormalCount ? 'danger' : 'ok'}
          description="Cần cách ly và xử lý"
        />
      </StatGrid>

      <Flex gap={12} wrap style={{ marginBottom: 20 }}>
        <Input
          allowClear
          prefix={<SearchOutlined />}
          placeholder="Tìm mã mẻ, khách thuê hoặc mã khay"
          value={searchText}
          onChange={(event) => {
            setSearchText(event.target.value)
            setCurrentPage(1)
          }}
          style={{ width: 320, maxWidth: '100%' }}
        />

        <Select<GrowthStage>
          allowClear
          placeholder="Lọc theo giai đoạn"
          options={STAGE_OPTIONS}
          value={stageFilter}
          onChange={(value) => {
            setStageFilter(value)
            setCurrentPage(1)
          }}
          style={{ width: 200 }}
        />

        <Select
          allowClear
          placeholder="Lọc theo loại nấm"
          options={mushroomOptions}
          value={mushroomFilter}
          onChange={(value: string | undefined) => {
            setMushroomFilter(value)
            setCurrentPage(1)
          }}
          style={{ width: 200 }}
        />

        <Select<SpawnHealthFilter>
          placeholder="Lọc theo sức khỏe phôi"
          options={HEALTH_OPTIONS}
          value={healthFilter}
          onChange={(value) => {
            setHealthFilter(value)
            setCurrentPage(1)
          }}
          style={{ width: 190 }}
        />

        {hasFilters && <Button onClick={resetFilters}>Xóa bộ lọc</Button>}
      </Flex>

      {visibleBatches.length === 0 ? (
        <Empty description="Không có mẻ nấm phù hợp với bộ lọc" />
      ) : (
        <Flex vertical gap={20}>
          {visibleBatches.map((batch) => (
            <CultivationBatchCard
              key={batch.id}
              batch={batch}
              onOpenGallery={setGalleryBatch}
            />
          ))}
        </Flex>
      )}

      {(
        <Flex justify="flex-end" style={{ marginTop: 20 }}>
          <Pagination
            current={visiblePage}
            pageSize={PAGE_SIZE}
            total={filteredBatches.length}
            showSizeChanger={false}
            showQuickJumper={false}
            hideOnSinglePage={false}
            showTotal={(total) => `Tổng ${total} mẻ nấm`}
            onChange={setCurrentPage}
          />
        </Flex>
      )}

            <Suspense fallback={null}>
              <CultivationGalleryModal
              key={galleryBatch?.id ?? 'gallery-closed'}
              open={Boolean(galleryBatch)}
              batch={galleryBatch}
              onCancel={() => setGalleryBatch(null)}
              />
            </Suspense>
    </div>
  )
}
