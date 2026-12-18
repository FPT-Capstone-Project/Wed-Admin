import { useEffect, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useAuthStore } from '../../features/auth/store/auth.store'
import { createSocketClient } from './socket-client'
import { RoomRegistry } from './room-registry'
import { RealtimeContext } from './realtime-context'
import { createIotRealtime } from './iot-realtime'
import { reconcileConnection } from './reconcile-connection'
import { createSessionRealtime, refreshNotifications } from './session-realtime'
import { applyPresenceSnapshot, applyPresenceUpdate, resetRealtimeState, useRealtimeState } from './realtime-state'
import type { PresenceSnapshot, PresenceUpdated } from './socket-events'
import type { ConsultationUpdated, RoomSubscriptionAck } from './socket-events'
import { cultivationKeys } from '../../features/cultivation/hooks/useCultivationBatches'
import { alertKeys } from '../../features/alerts/hooks/useOperationalAlerts'

export function RealtimeProvider({ children }: { children: ReactNode }) {
  const client = useQueryClient()
  const [rooms] = useState(() => new RoomRegistry())
  useEffect(() => {
    const socket = createSocketClient()
    rooms.setTransport(
      request => { if (socket.connected) socket.emit('room:join', request, subscriptionResult) },
      request => { if (socket.connected) socket.emit('room:leave', request, subscriptionResult) },
    )
    const iot = createIotRealtime(client)
    const sessions = createSessionRealtime(client)
    const notification = () => { void refreshNotifications(client) }
    const notificationUpdated = () => { notification(); void client.invalidateQueries({ queryKey: ['notifications'] }); void client.invalidateQueries({ queryKey: alertKeys.all }) }
    const cultivationUpdated = (event: Parameters<typeof sessions.updated>[0]) => { sessions.updated(event); void client.invalidateQueries({ queryKey: cultivationKeys.all }); void client.invalidateQueries({ queryKey: ['harvests'] }) }
    const snapshot = (event: PresenceSnapshot) => { if (useAuthStore.getState().user?.roleId === 1) applyPresenceSnapshot(event) }
    const presence = (event: PresenceUpdated) => { if (useAuthStore.getState().user?.roleId === 1) applyPresenceUpdate(event) }
    function disconnected() { resetRealtimeState() }
    let token: string | null = null
    function connect() {
      useRealtimeState.setState({ connected: true })
      rooms.rejoin()
      // Reconcile active REST state after any connection, including token rotation.
      void reconcileConnection(client)
    }
    function queue() {
      void client.invalidateQueries({ predicate: q => q.queryKey[0] === 'issues' && ['list', 'consultations'].includes(String(q.queryKey[1])) })
    }
    function consultation(event: ConsultationUpdated) {
      if (!event || !Number.isSafeInteger(event.consultationId)) return
      const id = event.consultationId
      const detail = client.getQueryData<{ issue_id: number }>(['issues', 'consultation', id])
      const treatment = ['TREATED', 'REVIEWED', 'MEDIA', 'CLOSED', 'RESOLVED'].includes(event.changeType)
      void client.invalidateQueries({ predicate: q => {
        const k = q.queryKey
        if (k[0] !== 'issues') return false
        if (k[1] === 'consultation') return k[2] === id
        if (k[1] === 'treatments') return treatment && k[2] === id
        if (k[1] === 'detail') return !detail || k[2] === detail.issue_id
        return event.changeType !== 'MESSAGE' && event.changeType !== 'MEDIA'
      } })
    }
    function syncAuth() {
      const state = useAuthStore.getState()
      const next = state.isAuthenticated ? state.accessToken : null
      if (next === token) return
      const ending = !next
      token = next
      socket.disconnect()
      resetRealtimeState(); sessions.dispose()
      iot.dispose()
      socket.auth = next ? { token: next } : {}
      if (ending) rooms.clear()
      else socket.connect()
    }
    function payment() {
      void client.invalidateQueries({ predicate: query => ['orders', 'admin-orders', 'customer-orders', 'admin-cultivation-sessions', 'shipments', 'harvests'].includes(String(query.queryKey[0])) })
    }
    socket.on('payment:status.updated', payment)
    const consultationCreated = () => { void client.invalidateQueries({ queryKey: ['issues'] }); void client.invalidateQueries({ queryKey: alertKeys.all }) }
    socket.on('order:updated', payment)
    socket.on('consultation:created', consultationCreated)
    socket.on('iot:auto.updated', iot.auto)
    socket.on('connect', connect)
    socket.on('disconnect', disconnected)
    socket.on('cultivation:session.updated', cultivationUpdated)
    socket.on('notification:new', notificationUpdated)
    socket.on('user:presence.snapshot', snapshot)
    socket.on('user:presence.updated', presence)
    socket.on('room:subscription:error', subscriptionResult)
    socket.on('consultation:queue.updated', queue)
    socket.on('consultation:updated', consultation)
    socket.on('iot:sensor.updated', iot.sensor)
    socket.on('iot:master.status.updated', iot.status)
    socket.on('iot:ssr.state.updated', iot.ssr)
    const unsubscribe = useAuthStore.subscribe(syncAuth)
    syncAuth()
    return () => {
      unsubscribe(); iot.dispose(); socket.disconnect(); socket.auth = {}
      sessions.dispose(); resetRealtimeState()
      socket.off('payment:status.updated', payment)
      socket.off('order:updated', payment)
      socket.off('consultation:created', consultationCreated)
      socket.off('iot:auto.updated', iot.auto)
      socket.off('disconnect', disconnected)
      socket.off('cultivation:session.updated', cultivationUpdated)
      socket.off('notification:new', notificationUpdated)
      socket.off('user:presence.snapshot', snapshot)
      socket.off('user:presence.updated', presence)
      socket.off('connect', connect)
      socket.off('room:subscription:error', subscriptionResult)
      socket.off('consultation:queue.updated', queue)
      socket.off('consultation:updated', consultation)
      socket.off('iot:sensor.updated', iot.sensor)
      socket.off('iot:master.status.updated', iot.status)
      socket.off('iot:ssr.state.updated', iot.ssr)
      rooms.setTransport(() => {}, () => {})
    }
  }, [client, rooms])
  return <RealtimeContext.Provider value={rooms}>{children}</RealtimeContext.Provider>
}

// Subscription failures stay internal; REST polling remains available. No technical toasts.
function subscriptionResult(result: RoomSubscriptionAck) { if (!result.ok) return }
