import { z } from 'zod'
import type { ApiResponse } from '../../types/api'
import { client, getData, unwrap } from '../api/client'
import { bookingId } from '../booking/bookingService'

const money = z.union([z.int(), z.bigint()]).transform(BigInt)
const base = z.object({
  bookingId, caseId: z.string().regex(/^(?:DEPOSIT|(?:EXTRA|REVIEW|EXCESS|LINK)-\d+)$/u),
  category: z.enum(['DEPOSIT','EXCESS','EXTRA_DEPOSIT','FINAL','FINAL_LINK','DEPOSIT_LINK']),
  orderCode: z.int().positive(), reference: z.string().nullish(), amount: money,
})
const openCase = base.extend({
  expected: money, currency: z.string().nullish(), observed: z.string().nullish(), eligible: z.boolean(),
})
const record = base.extend({
  decision: z.enum(['REFUND','APPLY']), method: z.enum(['CASH','BANK_TRANSFER','PAYOS']),
  proof: z.string().nullish(), note: z.string(), staffId: z.int().positive(), recordedAt: z.string(),
})
const inspection = z.object({ status: z.string(), received: money.nullish(), referenceMatched: z.boolean() })
const queue = z.object({ cases: openCase.array(), history: record.array() })
export type ReviewCase = z.output<typeof openCase>
export type ReviewRecord = z.output<typeof record>
export type Decision = Pick<ReviewRecord, 'decision'|'method'|'proof'|'note'>
export type Inspection = z.output<typeof inspection>
const url = '/invoices/reconciliation'
const path = (item: ReviewCase) => url + '/' + item.bookingId + '/' + item.caseId
export const reviewService = {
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
