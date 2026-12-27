import type { Booking } from '../services/booking/bookingService'
import type { Room } from '../types/room'

export const states = ['ready', 'occupied', 'arriving', 'cleaning', 'maintenance'] as const
export type State = typeof states[number]
type Stay = Pick<Booking, 'id' | 'state' | 'arrival' | 'departure' | 'room_id'>
type Unit = Pick<Room, 'id' | 'roomNumber' | 'floor' | 'roomType' | 'status' | 'updatedAt'>

export function buildBoard(rooms: Unit[], bookings: Stay[], today: string) {
  const stays = new Map<number, Stay>()
  for (const b of bookings) {
    if (b.state === 'CHECKED_IN' || (b.state === 'CONFIRMED' && b.arrival <= today &&
      today < b.departure && !stays.has(b.room_id))) stays.set(b.room_id, b)
  }
  return rooms.filter(r => r.status !== 'INACTIVE').map(room => {
    const stay = stays.get(room.id)
    const state: State = stay?.state === 'CHECKED_IN' ? 'occupied'
      : room.status === 'MAINTENANCE' ? 'maintenance'
      : room.status === 'CLEANING' ? 'cleaning'
      : stay ? 'arriving' : 'ready'
    return { room, stay, state }
  }).sort((a, b) => a.room.floor - b.room.floor ||
    a.room.roomNumber.localeCompare(b.room.roomNumber, 'vi', { numeric: true }))
}
