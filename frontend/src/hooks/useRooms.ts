import { queryOptions, useQuery } from '@tanstack/react-query'
import { availabilityService } from '../services/room/availabilityService'
import { roomService } from '../services/room/roomService'
import { roomTypeService } from '../services/roomType/roomTypeService'
import type { AvailableRoom, RoomSearch, Stay } from '../types/room'
import type { PageResponse } from '../types/api'
import { pageAvailable, searchError } from '../utils/roomSearch'
import { useAuthStore } from '../stores/authStore'
import { stayError } from '../utils/dates'

export function useRoomTypes() {
  return useQuery({
    queryKey: ['room-types'],
    queryFn: ({ signal }) => roomTypeService.list(signal),
  })
}

export function useRoomType(id: number) {
  return useQuery({
    queryKey: ['room-types', id],
    queryFn: ({ signal }) => roomTypeService.detail(id, signal),
  })
}

export function useRoom(id: number) {
  return useQuery({
    queryKey: ['rooms', 'detail', id],
    queryFn: ({ signal }) => roomService.detail(id, signal),
    enabled: Number.isSafeInteger(id) && id > 0,
  })
}

function useAvailabilityOptions({ arrival, departure, capacity }: Stay, type?: string) {
  const generation = useAuthStore((s) => s.generation)
  const stay = { arrival, departure, capacity }
  return queryOptions({
    queryKey: ['availability', generation, stay, type],
    queryFn: ({ signal }) => availabilityService.search(stay, type, signal),
    enabled: !stayError(stay, false),
    staleTime: 0,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: true,
  })
}

export function useRoomAvailability(stay: Stay, id: number, type: string) {
  return useQuery({
    ...useAvailabilityOptions(stay, type),
    select: (rooms) => rooms.some((room) => room.id === id),
  })
}

export function useRooms(search: RoomSearch) {
  const dated = Boolean(search.arrival || search.departure)
  const valid = !searchError(search)
  const catalogue = useQuery<PageResponse<AvailableRoom>>({
    queryKey: ['rooms', 'catalogue', search],
    queryFn: ({ signal }) => roomService.list(search, signal),
    enabled: valid && !dated,
  })
  const availability = useQuery({
    ...useAvailabilityOptions(search, search.roomType || undefined),
    enabled: valid && dated,
    select: (rooms) => pageAvailable(rooms, search),
  })
  return dated ? availability : catalogue
}
