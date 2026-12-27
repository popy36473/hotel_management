import { z } from 'zod'
import type { ApiResponse } from '../../types/api'
import type { Period } from '../../utils/analyticsDates'
import { client, unwrap } from '../api/client'
import { bookingId, bookingStates } from '../booking/bookingService'
import { invoiceStates } from './invoiceService'

const count = z.int().nonnegative()
const date = z.iso.date()
const time = z.iso.datetime({ offset: true })
const money = z.string().regex(/^\d+$/u).transform(BigInt)
const totals = z.partialRecord(z.enum(bookingStates), count)
const stay = z.object({
  id: bookingId, state: z.enum(bookingStates), arrival: date, departure: date, created: time,
  customer: z.int().positive(), roomNumber: z.string().nullish(),
})

const bookings = z.object({
  from: date, to: date, today: date, current: totals, previous: totals,
  daily: z.array(z.object({ date, count })),
  nights: z.array(z.object({ date, used: count.nullable() })),
  topTypes: z.array(z.object({ name: z.string(), count })).max(5),
  unclassified: count, inUse: count, latest: z.array(stay).max(5),
})
const inventory = z.object({
  total: count, active: count, maintenance: count, cleaning: count, inactive: count,
  trackingSince: date.nullable(), nights: z.array(z.object({ date, available: count })),
})
const desk = z.object({
  today: date, arrivals: z.array(stay).max(5), departures: z.array(stay).max(5),
  names: z.record(z.string(), z.string()), namesUnavailable: z.boolean(),
})
const availability = z.object({ today: date, free: count, held: count, reserved: count })
const billing = z.object({
  from: date, to: date, trackingSince: date,
  revenue: z.array(z.object({ date, rooms: money, services: money, due: money.nullable() })),
  refunds: z.object({ allocated: money, unallocated: money, net: z.string().regex(/^-?\d+$/u).transform(BigInt) }).optional(),
  breakdown: z.object({ deposits: money, finals: money, cash: money, payos: money, outstanding: money }).optional(),
  collections: z.array(z.object({ date, amount: money })),
  latest: z.array(z.object({ bookingId, creditedAt: time, amount: money, underReview: z.boolean(), purpose: z.string().optional(), method: z.string().optional() })).max(5),
  outstanding: z.array(z.object({ bookingId, state: z.enum(invoiceStates), due: money })).max(5),
  history: z.object({
    undatedPayments: count, undatedPaid: money, undatedCheckouts: count, awaitingReview: count,
  }),
})

export type BookingReport = z.output<typeof bookings>
export type Inventory = z.output<typeof inventory>
export type FinancialReport = z.output<typeof billing>
export type Stay = z.output<typeof stay>

async function report<T>(path: string, schema: z.ZodType<T>, signal: AbortSignal, params?: Period) {
  const { data } = await client.get<ApiResponse<unknown>>(path, { params, signal, timeout: 8000 })
  return unwrap(data, schema)
}

export const analyticsService = {
  bookings(period: Period, signal: AbortSignal) {
    return report('/bookings/analytics/summary', bookings.refine(data =>
      data.from === period.from && data.to === period.to), signal, period)
  },
  inventory(period: Period, signal: AbortSignal) {
    return report('/rooms/analytics/summary', inventory, signal, period)
  },
  billing(period: Period, signal: AbortSignal) {
    return report('/invoices/analytics/summary', billing.refine(data =>
      data.from === period.from && data.to === period.to), signal, period)
  },
  desk(signal: AbortSignal) {
    return report('/bookings/analytics/today', desk, signal)
  },
  availability(signal: AbortSignal) {
    return report('/bookings/analytics/availability', availability, signal)
  },
}
