/**
 * IoT — DTOs khớp Swagger.
 *
 * ⚠ Web admin ở chế độ **CHỈ GIÁM SÁT**: mọi endpoint ghi (tạo/sửa tầng,
 * gán khay, lưu cấu hình auto-control, start/stop/evaluate, lệnh SSR thủ
 * công) do **nhân viên (staff)** thực hiện trên mobile app — xem
 * `features/auth/permissions.ts` (`iot.automation.manage`).
 *
 * File này vẫn khai báo **đầy đủ DTO theo Swagger** (kể cả phần FE không
 * dùng) để khớp contract với Backend — giống `types/mushroom-condition.ts`.
 *
 * Endpoints (Swagger):
 *   /api/iot/masters
 *   /api/iot/masters/{masterId}/sensors
 *   /api/iot/masters/{masterId}/nodes/{nodeId}/sensors/{sensorId}/history
 *   /api/iot/masters/{masterId}/ssr
 *   /api/iot/masters/{masterId}/ssr/{channel}/commands  (manual SSR)
 *   /api/iot/commands/{commandId}
 *
 * Automatic misting:
 *   /api/iot/floors  (CRUD CultivationFloorMapping)
 *   /api/iot/floors/{floorId}
 *   /api/iot/floors/{floorId}/trays/{trayId}
 *   /api/iot/floors/{floorId}/environment
 *   /api/iot/floors/{floorId}/auto-control            (GET config, PUT save)
 *   /api/iot/floors/{floorId}/auto-control/suggestions
 *   /api/iot/floors/{floorId}/auto-control/start
 *   /api/iot/floors/{floorId}/auto-control/stop
 *   /api/iot/floors/{floorId}/auto-control/status
 *   /api/iot/floors/{floorId}/auto-control/logs
 *   /api/iot/floors/{floorId}/auto-control/evaluate
 */

export type MasterStatus = 'online' | 'offline'

export interface IotMaster {
  id: number
  masterId: string
  cultivationRoomId: number | null
  reportedStatus: MasterStatus | null
  lastSeenAt: string | null
  statusReceivedAt: string | null
  statusRetained: boolean | null
}

export interface IotSensor {
  masterId: string
  /** 1..247 */
  nodeId: number
  /** 1..3 */
  sensorId: number
  temperature: number | null
  humidity: number | null
  ok: boolean
  lastReceivedAt: string | null
  lastValidAt: string | null
  measuredAt: string | null
  retained: boolean
}

export interface IotSensorsResponse {
  masterId: string
  sensors: IotSensor[]
}

export interface IotHistoryReading {
  id: string
  temperature: number | null
  humidity: number | null
  ok: boolean
  receivedAt: string | null
  measuredAt: string | null
  retained: boolean
}

export interface IotHistoryResponse {
  masterId: string
  nodeId: number
  sensorId: number
  limit: number
  offset: number
  readings: IotHistoryReading[]
}

export interface IotHistoryQuery {
  from?: string
  to?: string
  limit?: number
  offset?: number
}

/** SSR channel state */
export interface IotSsrChannelState {
  /** 1..8 */
  channel: number
  desiredState: 'ON' | 'OFF' | null
  reportedState: 'ON' | 'OFF' | null
  lastCommandAt: string | null
  lastReportedAt: string | null
  reportedRetained: boolean | null
  statesMatch: boolean | null
}

export interface IotSsrResponse {
  masterId: string
  channels: IotSsrChannelState[]
}

/** Manual SSR command */
export type IotCommandStatus = 'PENDING' | 'PUBLISHED' | 'FAILED' | 'TIMED_OUT'

export interface IotCommand {
  commandId: string
  masterId: string
  /** 1..8 */
  channel: number
  action: 'ON' | 'OFF'
  status: IotCommandStatus
  requestedBy: number | null
  requestedAt: string | null
  expiresAt: string | null
  publishedAt: string | null
  completedAt: string | null
  errorMessage: string | null
}

export interface CreateIotCommandRequest {
  action: 'ON' | 'OFF'
}

// ─── Automatic misting (CultivationFloorMapping + AutoMistingConfiguration) ─

export type FloorStatus = 'ACTIVE' | 'INACTIVE'

export interface CultivationFloorMapping {
  total_rows?: number | null
  total_columns?: number | null
  /**
   * Định danh tầng theo BE (`cultivation_floors.floor_id`).
   *
   * ⚠ **Không dùng `room_id` làm floorId.** BE định danh tầng bằng
   * `floor_id` (SERIAL, unique) — `room_id` chỉ là phòng chứa tầng, nên
   * nhiều tầng có thể cùng `room_id`. Gọi `/api/iot/floors/{room_id}` sẽ
   * trỏ nhầm tầng (vd tầng `floor_id=3` cùng `room_id=1` → mọi action của
   * tầng 2 đều đánh vào tầng 1).
   */
  floor_id: number
  room_id: number
  floor_number: number
  floor_name: string
  master_id: number
  node_address: number
  misting_ssr_channel: number
  fan_ssr_channel?: number | null
  light_ssr_channel?: number | null
  status?: FloorStatus
}

/**
 * Body gửi lên `POST /api/iot/floors` và `PUT /api/iot/floors/{floorId}`.
 *
 * Chỉ gửi các trường cấu hình được khai báo; không gửi floor_id hoặc các
 * trường chỉ đọc. Kích thước lưới được lưu trước khi gọi sinh khay.
 */
export interface CultivationFloorMappingInput {
  total_rows?: number | null
  total_columns?: number | null
  room_id: number
  floor_number: number
  floor_name: string
  master_id: number
  node_address: number
  misting_ssr_channel: number
  status?: FloorStatus
}

/**
 * Cấu hình auto-misting — schema `PUT /api/iot/floors/{floorId}/auto-control`.
 *
 * ⚠ BE có `additionalProperties: false` và 10 field `required`. Gửi thừa field
 * không có trong schema sẽ bị **400**. Vì vậy `mushroom_type_id` là optional:
 * nó thuộc nhánh `config_source: 'LEGACY'`, còn nhánh `'FLOOR'` (mới, khuyến
 * nghị) thì suy ra loại nấm từ các phiên trồng được gán cho tầng.
 *
 * Nhánh `FLOOR` yêu cầu `profile_name` + `profile_approved: true` — BE trả
 * 409 `unapproved profiles` nếu bật AUTO mà chưa duyệt profile.
 */
export interface AutoMistingConfiguration {
  /** Nhánh LEGACY. Với `config_source: 'FLOOR'` thì BE tự suy ra. */
  mushroom_type_id?: number
  humidity_min: number
  humidity_max: number
  humidity_start_threshold: number
  humidity_stop_threshold: number
  misting_pulse_ms: number
  cooldown_ms: number
  evaluation_interval_ms: number
  sensor_max_age_ms?: number
  required_valid_sensors?: number
  max_sensor_spread_percent: number
  max_activations_per_hour: number
  max_cumulative_on_ms_per_hour: number
  profile_name?: string | null
  profile_approved?: boolean
  /** `FLOOR` = suy ra từ phiên trồng của các khay; `LEGACY` = dùng `mushroom_type_id`. */
  config_source?: 'LEGACY' | 'FLOOR'
  /** Khi true, mọi field nhiệt độ + `cooling_humidity_limit` là bắt buộc. */
  cooling_enabled?: boolean
  temperature_min?: number
  temperature_max?: number
  temperature_start_threshold?: number
  temperature_stop_threshold?: number
  cooling_humidity_limit?: number
  max_temperature_spread_c?: number
}

/**
 * Row đầy đủ của bảng `iot_auto_control_configs`.
 *
 * BE trả `SELECT *` (xem `autoMisting.model.js` → `config()`) nên có thêm
 * các cột hệ thống mà `AutoMistingConfiguration` (schema ghi) không có:
 * `id`, `configured_by`, `configured_at`, `updated_at`.
 *
 * ⚠ Admin web chỉ **đọc** — không dùng type này để gửi lại lên BE.
 */
export interface AutoControlConfigRecord extends AutoMistingConfiguration {
  id?: number
  floor_id?: number
  /** `users.user_id` của nhân viên đã lưu cấu hình gần nhất. */
  configured_by?: number | null
  /** Thời điểm tạo bản ghi cấu hình. */
  configured_at?: string | null
  /** Thời điểm cập nhật cấu hình gần nhất. */
  updated_at?: string | null
  /** Snapshot profile nguồn khi `config_source = 'FLOOR'`. */
  source_profiles?: unknown
}

/**
 * Response `GET /api/iot/floors/{floorId}/auto-control`.
 *
 * BE (`service.configuration`) trả:
 *   `{ config, mode, cultivation, suggestions, floorSuggestion }`
 *
 * - `config` → row `iot_auto_control_configs` (xem `AutoControlConfigRecord`).
 * - `mode` → `'AUTO'` khi còn phiên chạy, ngược lại `'MANUAL'`.
 * - `cultivation` → `{ profiles, trays, conflict, unassignedTrays, requiresApproval }`.
 * - `suggestions` → điều kiện nấm tham chiếu của profile đã duyệt.
 * - `floorSuggestion` → ngưỡng đề xuất chung cho tầng.
 */
export interface AutoControlConfigurationResponse {
  config?: AutoControlConfigRecord | null
  mode?: AutoControlMode
  cultivation?: {
    profiles?: unknown[]
    trays?: unknown[]
    conflict?: boolean
    unassignedTrays?: number
    requiresApproval?: boolean
  } | null
  suggestions?: Record<string, unknown> | null
  floorSuggestion?: AutoControlSuggestions | null
}

/**
 * Response `GET /api/iot/floors/{floorId}/auto-control`.
 *
 * Swagger: *"State includes mode, run, runtime, environment, ssr,
 * cooldownRemainingMs and lastDecision"*.
 */
export type AutoControlMode = 'MANUAL' | 'AUTO'

export interface AutoControlRun {
  id?: number
  /** BE `SELECT *` từ `iot_auto_control_runs` — còn 'FAULT' ngoài Swagger. */
  status: 'RUNNING' | 'STOPPED' | 'FAULT' | string
  /** BE có thể chạy thử không gửi lệnh thật — `dry_run: true` (mặc định DB). */
  dry_run?: boolean
  config_snapshot?: Record<string, unknown> | null
  started_by?: number | null
  started_at?: string | null
  stopped_at?: string | null
  stop_reason?: string | null
}

export interface AutoControlRuntime {
  /** ENUM trong DB — dùng để biết đang chờ OFF hay đang tưới. */
  control_state:
    | 'DISABLED'
    | 'IDLE'
    | 'ON_REQUESTED'
    | 'MISTING'
    | 'OFF_PENDING'
    | 'COOLDOWN'
    | 'SENSOR_FAULT'
    | 'DEVICE_OFFLINE'
    | 'FAULT'
    | string
  /** = `true` khi xung tưới đang chạy (`ON_REQUESTED` / `MISTING`). */
  pulse_started_at?: string | null
  pulse_deadline_at?: string | null
  cooldown_until?: string | null
  last_evaluated_at?: string | null
  last_average_humidity?: number | null
  last_reason?: string | null
  last_error?: string | null
}

export interface AutoControlSsrState {
  desired_state: 'ON' | 'OFF'
  reported_state: 'ON' | 'OFF'
}

/**
 * Quyết định / sự kiện gần nhất của tầng.
 *
 * ⚠ BE (`service.status`) trả `lastDecision` = **hàng log gần nhất** trong
 * `iot_auto_control_logs` (`event_type`, `reason`, `created_at`, ...) — KHÔNG
 * phải shape quyết định thuật toán của `/evaluate` (`action`, `state`).
 *
 * → Kiểu ở đây cố ý **lỏng** (mọi field optional) để UI đọc được cả hai
 *   shape mà không phải ép kiểu.
 */
export interface AutoControlLastDecision {
  /** Shape quyết định thuật toán (nếu BE trả). */
  action?: 'ON' | 'OFF' | 'FAULT' | 'NONE' | string
  state?: string
  reason?: string | null
  /** Shape hàng log `iot_auto_control_logs` (BE trả cho `/status`). */
  event_type?: string
  created_at?: string
  average_humidity?: number | null
  average_temperature?: number | null
  [key: string]: unknown
}

export interface AutoControlState {
  mode: AutoControlMode
  /** Actual AUTO state; a RUNNING run can still be PAUSED by safety checks. */
  autoStatus?: 'RUNNING' | 'STOPPED' | 'PAUSED' | string
  config?: AutoMistingConfiguration | null
  run?: AutoControlRun | null
  runtime?: AutoControlRuntime | null
  environment?: unknown
  ssr?: AutoControlSsrState | null
  cooldownRemainingMs?: number | null
  lastDecision?: AutoControlLastDecision | null
}

/**
 * Response `GET /api/iot/floors/{floorId}/auto-control/status`.
 *
 * Swagger: *"State includes mode, run, runtime, environment, ssr,
 * cooldownRemainingMs and lastDecision"* — cùng shape với `AutoControlState`.
 */
export type AutoControlRuntimeStatus = AutoControlState

/** Quyết định thuật toán — dùng cho `lastDecision` và response của `/evaluate`. */
export interface AutoControlDecision {
  action: 'ON' | 'OFF' | 'FAULT' | 'NONE'
  state: string
  reason: string
  /** Cờ hysteresis — BE set cho nhánh lạnh (`coolingDemand`). */
  demand?: boolean
  coolingDemand?: boolean
}

export interface AutoControlEvaluateResult {
  /** `POST /evaluate` xem trước → luôn `true` (không gửi lệnh thật). */
  dryRun: boolean
  decision: AutoControlDecision
  /** Môi trường tại thời điểm đánh giá — BE attach trực tiếp. */
  environment?: FloorEnvironmentResponse | null
  /** Một số response cũ chỉ có `matched` — giữ để tương thích UI cũ. */
  matched?: boolean
  reason?: string
  /** Chuẩn hoá từ `environment` để UI không phải tự tính lại. */
  metrics?: {
    avgHumidity: number | null
    spreadPercent: number | null
    validSensors: number
  }
}

/**
 * Trang log quyết định — `GET /api/iot/floors/{floorId}/auto-control/logs`.
 *
 * BE trả `SELECT *` từ `iot_auto_control_logs`, nên có đủ cột:
 * `id, floor_id, run_id, event_type, average_humidity, sensor_values_json,
 *  thresholds_snapshot_json, command_id, reason, created_at, ...`
 */
export interface AutoControlLogEntry {
  id?: number
  floor_id?: number
  run_id?: number | null
  /**
   * Loại sự kiện. Giá trị thực tế BE trả về:
   * DECISION, START, STOP, ON_REQUESTED, OFF_REQUESTED, PULSE_RESERVED,
   * OFF_CONFIRMED, RETRY_WAIT, CONFIG_SAVED, FAULT, MANUAL_OVERRIDE.
   */
  event_type: string
  reason: string | null
  average_humidity?: number | null
  /** Nhiệt độ trung bình tại thời điểm ghi nhật ký (cột bổ sung ở migration 012). */
  average_temperature?: number | null
  created_at?: string
  /** Lý do bị chặn bởi cổng an toàn — BE ghi vào `reason` khi FAULT. */
  safety_blocked_reason?: string | null
  /** Snapshot cảm biến tại thời điểm quyết định (BE lưu dạng JSON string). */
  sensor_values_json?: unknown
  /** Snapshot ngưỡng đang áp dụng tại thời điểm quyết định. */
  thresholds_snapshot_json?: unknown
  /** Id lệnh SSR được phát sinh, nếu có. */
  command_id?: string | null
  /** Tổng thời gian phun đã giữ trong giờ (ms) — dùng cho ngân sách an toàn. */
  reserved_on_ms?: number
  /**
   * Thời lượng thực thi của sự kiện (ms).
   *
   * ⚠ Cột này **không** có trong schema `iot_auto_control_logs` ở các
   * migration hiện có (005 → 012). BE trả `SELECT *` nên nếu ai đó thêm
   * cột ở DB sau này, FE sẽ đọc được; còn không thì là `undefined`.
   *
   * → Vì vậy FE đọc **nhiều tên cột** (`duration_ms`, `pulse_duration`,
   * `execution_ms`) rồi fallback về `reserved_on_ms`. Xem `formatLogDuration`.
   */
  duration_ms?: number | null
  /** Tên thay thế của `duration_ms` — xem ghi chú trên. */
  pulse_duration?: number | null
  /** Tên thay thế của `duration_ms` — xem ghi chú trên. */
  execution_ms?: number | null
}

/**
 * Một phần tử trong `sensor_values_json` của dòng nhật ký.
 *
 * BE `aggregate()` dựng mảng này bằng `{ sensorId, ...row, valid, ageMs }`
 * (xem `autoMisting.algorithm.js`) — nên có thêm cột gốc của
 * `iot_sensor_latest`, trong đó có `node_address`.
 */
export interface AutoControlLogSensor {
  /** 1..3 */
  sensorId?: number
  /** Cụm cảm biến RS485 — cột `node_address` của `iot_sensor_latest`. */
  node_address?: number
  humidity?: number | null
  temperature?: number | null
  valid?: boolean
  ageMs?: number | null
  retained?: boolean
}

/**
 * Sensor của `GET /api/iot/floors/{floorId}/environment`.
 *
 * ⚠ Endpoint này dùng `sensorId` + `humidity`, **khác** shape `IotSensor` của
 * `/api/iot/masters/{id}/sensors` (dùng `nodeId` + `temperature`).
 */
export interface FloorEnvironmentSensor {
  lastReceivedAt?: string | null
  ok?: boolean
  online?: boolean
  /** 1..3 */
  sensorId: number
  humidity: number | null
  /**
   * Nhiệt độ — BE spread nguyên row DB vào sensor
   * (`{ sensorId, ...row, valid, ageMs }` trong `autoMisting.algorithm.js`).
   * Chỉ dùng cho `cooling_enabled`; có thể `null` nếu sensor không có trường này.
   */
  temperature?: number | null
  valid: boolean
  /** Tuổi dữ liệu (ms) — BE dùng để đánh giá độ mới. */
  ageMs: number | null
  retained: boolean
}

export interface FloorEnvironmentResponse {
  receivedAt?: string | null
  masterId: string
  nodeId: number
  avgHumidity: number | null
  avgTemperature: number | null
  /** Độ lệch giữa max/min độ ẩm (đơn vị %). */
  spread: number | null
  temperatureSpread: number | null
  /** `null` khi BE không trả. */
  healthy: boolean | null
  reason: string | null
  sensors: FloorEnvironmentSensor[]
  /** Cấu hình auto-control đang áp dụng — BE trả sẵn. */
  thresholds: AutoMistingConfiguration | null
}

export interface AutoControlLogsResponse {
  limit: number
  offset: number
  logs: AutoControlLogEntry[]
}

export interface AutoControlLogsQuery {
  limit?: number
  offset?: number
}

/**
 * Response `GET /api/iot/floors/{floorId}/auto-control/suggestions`.
 *
 * Swagger: *"Uses ACTIVE tray sessions linked to ACTIVE rentals on the same
 * tray; returns sourceProfiles, common, issues, warnings, config. Config is
 * null for missing, conflicting or too narrow conditions. No database writes
 * or device commands."*
 */
/**
 * Một profile nấm làm nguồn — BE `summarize()` chọn đúng 7 cột này
 * (xem `autoMisting.profile.js`) rồi sort theo `mushroom_type_id`.
 */
export interface AutoControlSuggestionProfile {
  /** Tên profile nấm dùng làm nguồn. */
  profileName?: string | null
  mushroomTypeId?: number | null
  /** Số khay đang dùng profile này. */
  trayCount?: number
  temperature_min?: number | null
  temperature_max?: number | null
  humidity_min?: number | null
  humidity_max?: number | null
}

export interface AutoControlSuggestionConflict {
  /** `true` khi ngưỡng các profile nguồn không giao nhau. */
  conflicting?: boolean
  /** true khi khoảng ngưỡng hẹp quá để dùng chung. */
  tooNarrow?: boolean
  message?: string
  [key: string]: unknown
}

export interface AutoControlSuggestions {
  sourceProfiles: AutoControlSuggestionProfile[]
  /** Khoảng ngưỡng chung của mọi profile nguồn. */
  common?: Record<string, number | null> | null
  /** Xung đột nuôi trồng — BE trả `config: null` khi có conflict. */
  issues: AutoControlSuggestionConflict[]
  warnings: string[]
  /**
   * Cấu hình đề xuất đã sẵn sàng để `PUT /auto-control`.
   * `null` khi thiếu dữ liệu / xung đột / khoảng ngưỡng quá hẹp.
   */
  config: AutoMistingConfiguration | null
}
