import { createContext } from 'react'
import type { RoomRegistry } from './room-registry'
export const RealtimeContext = createContext<RoomRegistry | null>(null)
