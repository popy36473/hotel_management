import axios from 'axios'
import { z } from 'zod'
import type { ApiResponse } from '../../types/api'
import { client, unwrap } from '../api/client'
import { bookingService, type Booking } from '../booking/bookingService'
import { readInvoice, syncing, type InvoiceRow } from '../booking/invoice'
export { invoiceStates, syncing, type InvoiceRow, type Invoice } from '../booking/invoice'

export type InvoiceAction = { kind: 'charge'; label: string; amount: number; quantity: number } | { kind: 'check-in' | 'check-out' }

export function canCharge(row: InvoiceRow) {
  return !row.bill?.overpayment && !row.bill?.frozen && !row.bill?.reviewing && !row.bill?.pendingPayment && !syncing(row) && (row.bill?.state === 'PAID' || row.bill?.state === 'DEPOSIT_PAID')
    && (row.booking.state === 'CONFIRMED' || row.booking.state === 'CHECKED_IN')
    && row.bill.deposit_status !== 'REVIEW'
}

export const invoiceService = {
  async checkoutDebt(id: string, expected: bigint, reason: string, generation: number, key: string) {
    const result = await client.post<ApiResponse<unknown>>('/bookings/' + id + '/check-out-debt',
      { expected: expected.toString(), reason }, { hotelSession: generation, headers: { 'Idempotency-Key': key } })
    return unwrap(result.data, z.null())
  },

  async detail(id: string, signal: AbortSignal) {
    return readInvoice(await bookingService.detail(id, signal), signal)
  },

  // Billing exposes only a lookup by booking. Limit concurrent reads, including on status searches.
  async rows(bookings: Booking[], signal: AbortSignal) {
    const rows: InvoiceRow[] = []
    for (let start = 0; start < bookings.length; start += 6) {
      signal.throwIfAborted()
      rows.push(...await Promise.all(bookings.slice(start, start + 6).map(async booking => {
        try {
          return await readInvoice(booking, signal)
        } catch (error) {
          if (signal.aborted || (axios.isAxiosError(error) && [401, 403].includes(error.response?.status ?? 0))) throw error
          return { booking, failed: true }
        }
      })))
    }
    return rows
  },

  async changeQuantity(id: string, itemId: string, expectedQuantity: number, quantity: number, generation: number, key: string) {
    const path = '/invoices/booking/' + id + '/items/' + itemId
    const result = await client.put<ApiResponse<unknown>>(path, { expectedQuantity, quantity },
      { hotelSession: generation, headers: { 'Idempotency-Key': key } })
    return unwrap(result.data, z.null())
  },

  async submit(id: string, action: InvoiceAction, generation: number, key = crypto.randomUUID()) {
    const path = action.kind === 'charge' ? '/invoices/booking/' + id + '/items' : '/bookings/' + id + '/' + action.kind
    const body = action.kind === 'charge' ? {
      label: action.label, amount: action.amount, quantity: action.quantity === 1 ? undefined : action.quantity,
    } : undefined
    const result = await client.post<ApiResponse<unknown>>(path, body, { hotelSession: generation, headers: body ? { 'Idempotency-Key': key } : undefined })
    return unwrap(result.data, z.null())
  },
}
