import { z } from 'zod'
import { client, getData, unwrap } from '../api/client'
import { pageOf, type ApiResponse, type PageResponse } from '../../types/api'
import { roomSchema, type Room, type RoomSearch, type RoomStatus } from '../../types/room'
import type { InventoryFilters, RoomInput } from '../../utils/adminRoom'
import { PAGE_SIZE } from '../../utils/roomSearch'

const roomPage = pageOf(roomSchema)

// Staff must send a Bearer token even on GET to see rooms outside ACTIVE.
async function inventory({ page, size, sort, roomNumber, roomType, status }: InventoryFilters, signal?: AbortSignal) {
  const { data } = await client.get<ApiResponse<unknown>>('/rooms', {
    signal, adminRoomInventory: true,
    params: { page, size, sort, roomNumber: roomNumber || undefined, roomType: roomType || undefined, status },
  })
  return unwrap(data, roomPage)
}

export const roomService = {
  inventory,

  async inventoryCount(active: boolean, signal: AbortSignal) {
    const result = await inventory({
      page: 0, size: 1, sort: 'id,desc', roomNumber: '', roomType: '', status: active ? 'ACTIVE' : undefined,
    }, signal)
    return result.totalElements
  },

  async inventoryDetail(id: number, signal?: AbortSignal) {
    const { data } = await client.get<ApiResponse<unknown>>(`/rooms/${id}`, { signal, adminRoomInventory: true })
    return unwrap(data, roomSchema)
  },

  async create(input: RoomInput) {
    const { data } = await client.post<ApiResponse<unknown>>('/rooms', input)
    return unwrap(data, roomSchema)
  },

  async update(id: number, input: RoomInput) {
    const { data } = await client.put<ApiResponse<unknown>>(`/rooms/${id}`, input)
    return unwrap(data, roomSchema)
  },

  async changeStatus(id: number, status: RoomStatus, expectedUpdatedAt?: string) {
    const { data } = await client.patch<ApiResponse<unknown>>(`/rooms/${id}/status`, { status, expectedUpdatedAt })
    return unwrap(data, roomSchema)
  },

  async remove(id: number) {
    const { data } = await client.delete<ApiResponse<unknown>>(`/rooms/${id}`)
    return unwrap(data, z.null())
  },

  list(search: RoomSearch, signal?: AbortSignal): Promise<PageResponse<Room>> {
    const { roomNumber, roomType, minPrice, maxPrice, capacity, page, sort } = search
    return getData('/rooms', roomPage, signal, {
      roomNumber: roomNumber || undefined,
      roomType: roomType || undefined,
      minPrice: minPrice || undefined,
      maxPrice: maxPrice || undefined,
      capacity,
      page,
      size: PAGE_SIZE,
      sort,
    })
  },

  detail(id: number, signal?: AbortSignal): Promise<Room> {
    return getData(`/rooms/${id}`, roomSchema, signal)
  },
}
