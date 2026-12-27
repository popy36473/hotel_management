import { getData } from '../api/client'
import { availableRoomSchema, type AvailableRoom, type Stay } from '../../types/room'

export const availabilityService = {
  search(stay: Stay, type?: string, signal?: AbortSignal): Promise<AvailableRoom[]> {
    const { arrival, departure, capacity } = stay
    return getData('/availability/search', availableRoomSchema.array(), signal, {
      arrival, departure, capacity, type: type || undefined,
    })
  },
}
