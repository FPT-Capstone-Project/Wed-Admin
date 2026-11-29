import type { ResourceRoomRequest } from './socket-events'

/** One membership per resource; deferred release absorbs StrictMode effect replay. */
export class RoomRegistry {
  private rooms = new Map<string, { request: ResourceRoomRequest; count: number; release?: ReturnType<typeof setTimeout> }>()
  private join: (room: ResourceRoomRequest) => void
  private leave: (room: ResourceRoomRequest) => void
  constructor(join: (room: ResourceRoomRequest) => void = () => {}, leave: (room: ResourceRoomRequest) => void = () => {}) { this.join = join; this.leave = leave }
  setTransport(join: (room: ResourceRoomRequest) => void, leave: (room: ResourceRoomRequest) => void) { this.join = join; this.leave = leave }
  acquire(request: ResourceRoomRequest) {
    const key = `${request.type}:${request.id}`
    let room = this.rooms.get(key)
    if (!room) { room = { request, count: 0 }; this.rooms.set(key, room); this.join(request) }
    if (room.release) clearTimeout(room.release)
    room.count++
    let released = false
    return () => {
      if (released) return
      released = true
      if (--room.count === 0) room.release = setTimeout(() => {
        if (this.rooms.get(key) === room && room.count === 0) { this.rooms.delete(key); this.leave(request) }
      }, 0)
    }
  }
  rejoin() { for (const room of this.rooms.values()) if (room.count > 0) this.join(room.request) }
  clear() { for (const room of this.rooms.values()) clearTimeout(room.release); this.rooms.clear() }
}
