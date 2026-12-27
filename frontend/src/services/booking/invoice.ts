import axios from 'axios'
import { z } from 'zod'
import { getData } from '../api/client'
import { bookingId, bookingService, deposit, type Booking } from './bookingService'

const money = z.union([z.int().nonnegative(), z.bigint().nonnegative()]).transform(BigInt)
export const invoiceStates = ['AWAITING_DEPOSIT', 'DEPOSIT_PAID', 'PAID', 'BALANCE_DUE', 'SETTLED', 'REFUND_PENDING', 'REFUNDED', 'VOID'] as const
const charge = z.object({
  id: z.string().min(1), booking_id: bookingId, label: z.string(), amount: money,
  unit_price: money.optional(), quantity: z.int().min(1).max(999).optional(),
}).refine(item => item.quantity == null && item.unit_price == null
  || item.quantity != null && item.unit_price != null && item.amount === item.unit_price * BigInt(item.quantity))
export type Charge = z.output<typeof charge>

const invoice = z.object({
  booking_id: bookingId, customer: z.int().positive(), state: z.enum(invoiceStates),
  room_total: money, extras: money, total: money, rev: z.int().nonnegative(),
  items: z.array(charge),
  deposit_status: deposit.shape.status.nullish(), deposit_paid: money.optional(),
  netPaid: money.optional(), refunded: money.optional(), frozen: z.boolean().optional(),
  reviewing: z.boolean().optional(), pendingPayment: z.boolean().optional(),
  balance_due: money.nullish(), overpayment: money.optional(),
})
export type Invoice = z.output<typeof invoice>
export type InvoiceRow = { booking: Booking; bill?: Invoice; failed?: boolean }

export function syncing({ booking: b, bill, failed }: InvoiceRow) {
  if (!bill) return !failed
  if (bill.room_total !== b.total) return true
  if (b.state === 'CHECKED_OUT') return !['SETTLED', 'REFUND_PENDING', 'BALANCE_DUE'].includes(bill.state)
  if (b.state === 'CANCELLED' || b.state === 'EXPIRED') return !['VOID', 'REFUND_PENDING', 'REFUNDED'].includes(bill.state)
  if (b.state === 'PENDING') return bill.state !== 'AWAITING_DEPOSIT'
  return !['PAID', 'DEPOSIT_PAID'].includes(bill.state)
}

function notFound(error: unknown) {
  return axios.isAxiosError(error) && error.response?.status === 404
}

export async function readInvoice(booking: Booking, signal: AbortSignal): Promise<InvoiceRow> {
  const { id, customer } = booking
  try {
    const bill = await getData('/invoices/booking/' + id, invoice.refine(item =>
      item.booking_id === id && item.customer === customer && item.items.every(i => i.booking_id === id)
      && (item.deposit_status === 'PAID' || !item.deposit_paid)), signal)
    // Support a rolling upgrade. Old Billing supplies no balance; never reconstruct it here.
    if (bill.deposit_paid === undefined) {
      try {
        const payment = await bookingService.deposit(id, signal)
        bill.deposit_status = payment.status
        if (payment.status === 'PAID') bill.deposit_paid = payment.amount
      } catch (error) {
        if (!notFound(error)) throw error
      }
    }
    return { booking, bill }
  } catch (error) {
    if (notFound(error)) return { booking }
    throw error
  }
}
