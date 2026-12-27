import { z } from 'zod'

// PostgreSQL numeric(16, 0) may exceed Number.MAX_SAFE_INTEGER.
const shared = z.object({
  id: z.int().positive(),
  capacity: z.int().positive(),
  pricePerNight: z.union([z.int().positive(), z.bigint().positive()]).transform(BigInt),
  amenities: z.string().nullable().default(null),
  description: z.string().nullable().default(null),
})

const timestamps = {
  createdAt: z.string(),
  updatedAt: z.string(),
}

export const roomTypeSchema = shared.extend({
  name: z.string().min(1),
  ...timestamps,
})

export const roomStatusSchema = z.enum(['ACTIVE', 'CLEANING', 'MAINTENANCE', 'INACTIVE'])
export type RoomStatus = z.infer<typeof roomStatusSchema>

// Availability returns a complete list without roomTypeId or audit fields.
export const availableRoomSchema = shared.extend({
  roomNumber: z.string().min(1),
  floor: z.int().positive(),
  roomType: z.string().min(1),
  status: roomStatusSchema,
})

export const roomSchema = availableRoomSchema.extend({
  roomTypeId: z.int().positive(),
  ...timestamps,
})

export type RoomType = z.output<typeof roomTypeSchema>
export type AvailableRoom = z.output<typeof availableRoomSchema>
export type Room = z.output<typeof roomSchema>

export const sortOptions = ['roomNumber,asc', 'pricePerNight,asc', 'pricePerNight,desc'] as const
export type RoomSort = (typeof sortOptions)[number]

export interface RoomFilters {
  roomNumber: string
  roomType: string
  minPrice: string
  maxPrice: string
}

export interface Stay {
  arrival: string
  departure: string
  capacity: number
}

export interface RoomSearch extends RoomFilters, Stay {
  page: number
  sort: RoomSort
}
