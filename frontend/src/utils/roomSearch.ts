import type { PageResponse } from '../types/api'
import { sortOptions, type AvailableRoom, type RoomFilters, type RoomSearch } from '../types/room'
import { stayError } from './dates'

export const PAGE_SIZE = 6
export const emptyFilters: RoomFilters = {
  roomNumber: '', roomType: '', minPrice: '', maxPrice: '',
}
export const defaultSearch: RoomSearch = {
  ...emptyFilters, arrival: '', departure: '', capacity: 1,
  page: 0, sort: sortOptions[0],
}

export function readSearch(params: URLSearchParams): RoomSearch {
  const field = (key: string) => params.get(key)?.trim() ?? ''
  const integer = (key: string) => /^\d+$/u.test(field(key)) ? Number(field(key)) : 0
  const page = integer('page')
  return {
    arrival: field('arrival'),
    departure: field('departure'),
    capacity: params.has('capacity') ? integer('capacity') : defaultSearch.capacity,
    roomNumber: field('roomNumber'),
    roomType: field('roomType'),
    minPrice: field('minPrice'),
    maxPrice: field('maxPrice'),
    page: page * PAGE_SIZE <= 2_147_483_647 ? page : 0,
    sort: sortOptions.find((sort) => sort === field('sort')) ?? defaultSearch.sort,
  }
}

export function searchParams(search: Partial<RoomSearch>) {
  const result = new URLSearchParams()
  for (const key of Object.keys(defaultSearch) as (keyof RoomSearch)[]) {
    const value = search[key]
    if (value !== undefined && value !== defaultSearch[key] && value !== '') result.set(key, String(value))
  }
  if (search.arrival && search.capacity === 1) result.set('capacity', '1')
  return result
}

export function roomsUrl(search: Partial<RoomSearch>) {
  const query = searchParams(search).toString()
  return query ? `/rooms?${query}` : '/rooms'
}

export function filterError({ roomNumber, roomType, minPrice, maxPrice }: RoomFilters) {
  if (roomNumber.length > 20 || roomType.length > 100) return 'validation.filters'
  if (![minPrice, maxPrice].every((price) => /^\d{0,16}$/u.test(price))) return 'validation.price'
  if (minPrice && maxPrice && BigInt(minPrice) > BigInt(maxPrice)) return 'validation.range'
  return null
}

export function searchError(search: RoomSearch) {
  return stayError(search, true)?.message ?? filterError(search)
}

// Availability is unpaged. Only apply extra filters to rooms returned by that endpoint.
export function pageAvailable(rooms: AvailableRoom[], search: RoomSearch): PageResponse<AvailableRoom> {
  const { roomNumber, minPrice, maxPrice, sort, page } = search
  const matched = rooms.filter((room) =>
    room.roomNumber.includes(roomNumber)
    && (!minPrice || room.pricePerNight >= BigInt(minPrice))
    && (!maxPrice || room.pricePerNight <= BigInt(maxPrice)),
  )
  matched.sort((a, b) => {
    if (sort === 'roomNumber,asc') return a.roomNumber.localeCompare(b.roomNumber) || b.id - a.id
    const direction = sort === 'pricePerNight,asc' ? 1 : -1
    if (a.pricePerNight === b.pricePerNight) return b.id - a.id
    return a.pricePerNight > b.pricePerNight ? direction : -direction
  })
  const totalPages = Math.ceil(matched.length / PAGE_SIZE)
  return {
    content: matched.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE),
    page, size: PAGE_SIZE, totalElements: matched.length, totalPages, last: page + 1 >= totalPages,
  }
}
