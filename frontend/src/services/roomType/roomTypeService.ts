import { z } from 'zod'
import { client, getData, unwrap } from '../api/client'
import { pageOf, type ApiResponse, type PageResponse } from '../../types/api'
import { roomTypeSchema, type RoomType } from '../../types/room'
import type { AdminPage } from '../../utils/adminPaging'
import type { RoomTypeInput } from '../../utils/roomTypeForm'

const roomTypePage = pageOf(roomTypeSchema)

export const roomTypeService = {
  rates(signal: AbortSignal) {
    return getData('/room-types', roomTypePage, signal, { page: 0, size: 5, sort: 'pricePerNight,asc' })
  },

  page({ page, size, sort, name }: AdminPage & { name: string }, signal?: AbortSignal) {
    return getData('/room-types', roomTypePage, signal, { page, size, sort, name: name || undefined })
  },

  async list(signal?: AbortSignal): Promise<RoomType[]> {
    const types: RoomType[] = []
    for (let page = 0; ; page++) {
      const result: PageResponse<RoomType> = await getData('/room-types', roomTypePage, signal, {
        page, size: 100, sort: 'pricePerNight,asc',
      })
      types.push(...result.content)
      if (result.last || page + 1 >= result.totalPages) return types
    }
  },

  detail(id: number, signal?: AbortSignal): Promise<RoomType> {
    return getData(`/room-types/${id}`, roomTypeSchema, signal)
  },

  async create(input: RoomTypeInput) {
    const { data } = await client.post<ApiResponse<unknown>>('/room-types', input)
    return unwrap(data, roomTypeSchema)
  },

  async update(id: number, input: RoomTypeInput) {
    const { data } = await client.put<ApiResponse<unknown>>(`/room-types/${id}`, input)
    return unwrap(data, roomTypeSchema)
  },

  async remove(id: number) {
    const { data } = await client.delete<ApiResponse<unknown>>(`/room-types/${id}`)
    return unwrap(data, z.null())
  },
}
