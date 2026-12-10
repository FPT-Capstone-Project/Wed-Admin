export interface ResourceRoomRequest { type: 'room' | 'session' | 'issue' | 'consultation'; id: number }
export type RoomSubscriptionAck = { ok: true; type: ResourceRoomRequest['type']; id: number } | { ok: false; code: 'INVALID_ROOM_REQUEST' | 'ROOM_ACCESS_DENIED' | 'ROOM_SUBSCRIPTION_FAILED' }
export interface IotMetadata { masterId: string; receivedAt: string; retained: boolean }
export type SensorUpdated = IotMetadata & { nodeId: number; sensorId: number } & ({ ok: true; temperature: number; humidity: number } | { ok: false; temperature: null; humidity: null })
export interface MasterStatusUpdated extends IotMetadata { status: 'online' | 'offline' }
export interface SsrStateUpdated extends IotMetadata { channel: number; state: 'ON' | 'OFF' }
export type ConsultationChange = 'REQUESTED' | 'ASSIGNED' | 'MESSAGE' | 'RESPONDED' | 'TREATED' | 'REVIEWED' | 'MEDIA' | 'CLOSED' | 'RESOLVED'
export interface ConsultationUpdated { consultationId: number; changeType: ConsultationChange }
export type SessionChange = 'TRAYS_ASSIGNED' | 'GROWTH_UPDATED' | 'TRAY_INSPECTION_RECORDED' | 'TRAY_INSPECTION_UPDATED' | 'TRAY_INSPECTION_IMAGE_ADDED' | 'SPAWN_INSPECTION_RECORDED' | 'SPAWN_INSPECTION_UPDATED' | 'SPAWN_INSPECTION_IMAGE_ADDED' | 'SPAWN_REPLACEMENT_ISSUED' | 'HARVEST_READINESS_CHANGED' | 'STAGE_CHANGED' | 'SESSION_CANCELLED' | 'HARVEST_STARTED' | 'HARVEST_YIELD_RECORDED' | 'HARVEST_COMPLETED' | 'HARVEST_HANDOVER_COMPLETED'
export interface SessionUpdated {
  sessionId: number; changeType: SessionChange; occurredAt: string
  status?: string; harvestStatus?: string; growthStage?: string; progressPercent?: number; harvestReady?: boolean
  growthSynchronized?: boolean; inspectionId?: number; inspectionSource?: 'MANUAL' | 'AUTO'
  assignedTrayCount?: number; matchingTrays?: number; expectedHarvestDate?: string
}
export interface NotificationNew { notification_id: number }
export interface OrderUpdated { orderId: number }
export interface ConsultationCreated { sessionId: number }
export interface AutoUpdated { floorId: number; runId: number; status: 'RUNNING' | 'STOPPED' | 'FAULT'; reason: string | null }
export interface PresenceSnapshot { userIds: number[] }
export interface PresenceUpdated { userId: number; online: boolean }
export interface PaymentUpdated { orderId: number; orderStatus: 'PENDING' | 'CONFIRMED' | 'PROCESSING' | 'COMPLETED' | 'CANCELLED'; paymentStatus: 'UNPAID' | 'PENDING' | 'PAID' | 'FAILED' | 'REFUND_PENDING' | 'REFUNDED' }
export interface ServerToClientEvents {
  'complaint:updated': (event: Record<string, never>) => void
  'order:updated': (event: OrderUpdated) => void
  'consultation:created': (event: ConsultationCreated) => void
  'iot:auto.updated': (event: AutoUpdated) => void
  'room:subscription:error': (result: RoomSubscriptionAck) => void
  'iot:sensor.updated': (event: SensorUpdated) => void
  'iot:master.status.updated': (event: MasterStatusUpdated) => void
  'iot:ssr.state.updated': (event: SsrStateUpdated) => void
  'consultation:updated': (event: ConsultationUpdated) => void
  'consultation:queue.updated': (event: Record<string, never>) => void
  'cultivation:session.updated': (event: SessionUpdated) => void
  'notification:new': (event: NotificationNew) => void
  'payment:status.updated': (event: PaymentUpdated) => void
  'user:presence.snapshot': (event: PresenceSnapshot) => void
  'user:presence.updated': (event: PresenceUpdated) => void
}
export interface ClientToServerEvents {
  'room:join': (request: ResourceRoomRequest, ack?: (result: RoomSubscriptionAck) => void) => void
  'room:leave': (request: ResourceRoomRequest, ack?: (result: RoomSubscriptionAck) => void) => void
}
