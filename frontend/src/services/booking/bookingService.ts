import { z } from 'zod'
import { client, getData, unwrap } from '../api/client'
import { guestProfile } from '../guest/guestService'
import type { ApiResponse } from '../../types/api'
import type { Stay } from '../../types/room'

const amount = z.union([z.int().positive(), z.bigint().positive()]).transform(BigInt)
export const bookingId = z.uuid()
export const bookingStates = ['PENDING', 'CONFIRMED', 'CANCELLED', 'EXPIRED', 'CHECKED_IN', 'CHECKED_OUT'] as const
const booking = z.object({
  id: bookingId, room_id: z.int().positive(), customer: z.int().positive(),
  room_number: z.string().nullish(), room_type: z.string().nullish(),
  arrival: z.iso.date(), departure: z.iso.date(), total: amount, created: z.string(),
  rate: amount.optional(), rev: z.int().nonnegative().optional(),
  state: z.enum(bookingStates), cancelledAt: z.string().nullish(), cancellationReason: z.string().nullish(),
})

const deskStay = booking.pick({ id: true, room_id: true, arrival: true, departure: true })
  .extend({ state: z.enum(['CHECKED_IN', 'CONFIRMED']) })

export const deposit = z.object({
  bookingId, amount, orderCode: z.int().positive(), expiresAt: z.int().nonnegative(),
  percent: z.int().min(1).max(100).nullish(),
  status: z.enum(['WAITING', 'PENDING', 'PAID', 'EXPIRED', 'CANCELLED', 'FAILED', 'REVIEW', 'REFUNDED']),
  paymentConfigured: z.boolean().optional(), webhookPending: z.boolean().optional(),
  checkoutUrl: z.url().refine(value => {
    const url = new URL(value)
    return url.origin === 'https://pay.payos.vn' && !url.username && !url.password
  }).nullish(),
})

export type Booking = z.output<typeof booking>

export const bookingService = {
  deskStays(signal: AbortSignal) {
    return getData('/bookings/desk-stays', deskStay.array(), signal)
  },
  async cancel(item: Booking, reason: string, generation: number) {
    const { data } = await client.post<ApiResponse<unknown>>('/bookings/' + item.id + '/cancel',
      { expectedState: item.state, reason }, { hotelSession: generation })
    return unwrap(data, z.null())
  },
  async create(customer: number, roomId: number, { arrival, departure }: Stay, key: string, generation: number) {
    const { data } = await client.post<ApiResponse<unknown>>('/bookings', {
      stay: { roomId, arrival, departure },
    }, { headers: { 'Idempotency-Key': key }, hotelSession: generation })
    return unwrap(data, booking.refine(item => item.customer === customer && item.room_id === roomId
      && item.arrival === arrival && item.departure === departure))
  },
  list(signal: AbortSignal, owner?: number) {
    return getData('/bookings', booking.array().refine(rows =>
      owner === undefined || rows.every(row => row.customer === owner)), signal)
  },
  guestContacts(stays: Pick<Booking, 'id' | 'customer'>[], signal: AbortSignal) {
    const customers = new Set(stays.map(b => b.customer))
    const contacts = guestProfile.array().refine(items =>
      items.every(item => customers.has(item.id)) && new Set(items.map(item => item.id)).size === items.length)
    return getData('/bookings/guest-contacts', contacts, signal, { ids: stays.map(b => b.id).join(',') })
  },
  detail(id: string, signal: AbortSignal, owner?: number) {
    return getData('/bookings/' + id, booking.refine(item =>
      item.id === id && (owner === undefined || item.customer === owner)), signal)
  },
  deposit(id: string, signal: AbortSignal) {
    return getData('/payments/bookings/' + id, deposit.refine(item => item.bookingId === id), signal)
  },
  async link(id: string, orderCode: number, expectedAmount: bigint) {
    const { data } = await client.post<ApiResponse<unknown>>('/payments/bookings/' + id + '/link')
    return unwrap(data, deposit.refine(item => item.bookingId === id && item.orderCode === orderCode
      && item.amount === expectedAmount && (item.status !== 'PENDING' || !!item.checkoutUrl)))
  },
}
