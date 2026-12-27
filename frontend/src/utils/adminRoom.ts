import { z } from 'zod'
import { roomStatusSchema, type Room, type RoomStatus, type RoomType } from '../types/room'
import { pageParams, readPage, type AdminPage } from './adminPaging'

export interface InventoryFilters extends AdminPage {
  roomNumber: string
  roomType: string
  status?: RoomStatus
}

export function readInventory(params: URLSearchParams): InventoryFilters {
  return {
    ...readPage(params),
    roomNumber: params.get('roomNumber')?.trim() ?? '',
    roomType: params.get('roomType')?.trim().toUpperCase() ?? '',
    status: roomStatusSchema.safeParse(params.get('status')?.toUpperCase()).data,
  }
}

export function inventoryParams(filters: InventoryFilters) {
  const params = pageParams(filters)
  if (filters.roomNumber.trim()) params.set('roomNumber', filters.roomNumber.trim())
  if (filters.roomType) params.set('roomType', filters.roomType)
  if (filters.status) params.set('status', filters.status)
  return params
}

export const roomForm = z.object({
  roomNumber: z.string().trim().min(1, 'auth.required').max(20, 'inventory.numberLength'),
  floor: z.string().trim().regex(/^\d+$/u, 'inventory.invalidFloor').transform(Number)
    .pipe(z.int32('inventory.invalidFloor').positive('inventory.invalidFloor')),
  roomType: z.string().trim().toUpperCase().min(1, 'inventory.chooseType').max(100, 'roomTypes.nameLength'),
  description: z.string().max(1000, 'roomTypes.textLength').transform((text) => text.trim() ? text : null),
  status: roomStatusSchema,
})

export type RoomFormValues = z.output<typeof roomForm>
export type RoomInput = Omit<RoomFormValues, 'status'>

// RoomMapper returns the type description when the room has no override.
export function roomDescription(room: Room, types: RoomType[]) {
  const type = types.find((item) => item.id === room.roomTypeId)
  return room.description === type?.description ? null : room.description
}

export function roomChanged(room: Room, input: RoomInput, types: RoomType[]) {
  return room.roomNumber !== input.roomNumber || room.floor !== input.floor
    || room.roomType !== input.roomType || roomDescription(room, types) !== input.description
}
