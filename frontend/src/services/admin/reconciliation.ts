import { z } from 'zod'
import type { ApiResponse } from '../../types/api'
import { client, getData, unwrap } from '../api/client'
import { bookingId } from '../booking/bookingService'
import { balanceSchema } from './settlement'

const money = z.union([z.int(), z.bigint()]).transform(BigInt)
const base = z.object({
  bookingId, caseId: z.string().regex(/^(?:DEPOSIT|(?:EXTRA|REVIEW|EXCESS|LINK)-\d+)$/u),
  category: z.enum(['DEPOSIT','EXCESS','EXTRA_DEPOSIT','FINAL','FINAL_LINK','DEPOSIT_LINK']),
  orderCode: z.int().positive(), reference: z.string().nullish(), amount: money,
  customer: z.int().positive().optional(),
})
const openCase = base.extend({
  submission: z.object({ handler: z.int().nullish() }).optional(),
  expected: money, currency: z.string().nullish(), observed: z.string().nullish(), eligible: z.boolean(),
  payable: z.boolean().optional(), transactionId: z.string().nullish(), createdAt: z.string().nullish(),
  expiresAt: z.int().nullish(), providerStatus: z.string().nullish(), issue: z.string().nullish(),
  received: money.nullish(), remaining: money.optional(),
})
const record = base.extend({
  decision: z.enum(['REFUND','APPLY']), method: z.enum(['CASH','BANK_TRANSFER','PAYOS']),
  proof: z.string().nullish(), note: z.string(), staffId: z.int().positive(), recordedAt: z.string(),
})
const inspection = z.object({ status: z.string(), received: money.nullish(), referenceMatched: z.boolean() })
const debt = z.object({
  bookingId, customer: z.int(), room: z.int().nullish(), total: money, paid: money, due: money,
  reason: z.string().nullish(), staffId: z.int().nullish(), recordedAt: z.string().nullish(), blocked: z.boolean(),
})
const activity = z.object({
  bookingId, customer: z.int(), action: z.enum(['DEBT','COLLECT','RELEASE']), amount: money,
  staffId: z.int().nullish(), recordedAt: z.string(), note: z.string(), result: z.string(),
  orderCode: z.int().nullish(), reference: z.string().nullish(),
})
export const queue = z.object({
  submissions: z.array(z.object({ bookingId, handler: z.int().nullish() })).default([]),
  cases: openCase.array(), history: record.array(),
  debts: debt.array().default([]), activities: activity.array().default([]) })
export type Debt = z.output<typeof debt>
export type Activity = z.output<typeof activity>
export function payable(item: ReviewCase) {
  return item.payable ?? (item.eligible && !item.category.endsWith('_LINK'))
}
export type ReviewCase = z.output<typeof openCase>
export type ReviewRecord = z.output<typeof record>
export type Decision = Pick<ReviewRecord, 'decision'|'method'|'proof'|'note'> & { refundRevision?: string }
export type Inspection = z.output<typeof inspection>
const url = '/invoices/reconciliation'
const path = (item: ReviewCase) => url + '/' + item.bookingId + '/' + item.caseId
export const reviewService = {
  async refresh(item: ReviewCase, generation: number) {
    const { data } = await client.post<ApiResponse<unknown>>(
      url + '/' + item.bookingId + '/orders/' + item.orderCode + '/refresh', undefined, { hotelSession: generation })
    return unwrap(data, balanceSchema)
  },
  list: (signal: AbortSignal) => getData(url, queue, signal),
  inspect: (item: ReviewCase, signal: AbortSignal) => getData(path(item) + '/payos', inspection, signal),
  async resolve(item: ReviewCase, action: Decision, key: string, generation: number) {
    const { data } = await client.post<ApiResponse<unknown>>(path(item) + '/resolve', {
      ...action, expectedAmount: item.amount.toString(),
    }, { hotelSession: generation, headers: { 'Idempotency-Key': key } })
    return unwrap(data, record.refine(result => result.bookingId === item.bookingId &&
      result.caseId === item.caseId && result.decision === action.decision && result.amount === item.amount))
  },
}
