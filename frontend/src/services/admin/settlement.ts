import { z } from 'zod'
import type { ApiResponse } from '../../types/api'
import { client, getData, unwrap } from '../api/client'

const money = z.union([z.int(), z.bigint()]).transform(BigInt)
export const balanceSchema = z.object({
  total: money, deposit: money, extras: money, netPaid: money, refunded: money,
  due: money.nullish(), review: z.boolean(), frozen: z.boolean(),
  history: z.array(z.object({
    id: z.string(), method: z.enum(['CASH','PAYOS','BANK_TRANSFER']), purpose: z.enum(['DEPOSIT','FINAL_PAYMENT','REFUND']),
    status: z.string(), staffId: z.int().nullish(), paidAt: z.string().nullish(),
    amount: money, change: money.nullish(), orderCode: z.int().nullish(),
  })),
  pending: z.object({
    code: z.int(), expiresAt: z.int(), qr: z.string().nullish(),
    url: z.url().refine(s => {
      const url = new URL(s)
      return url.origin === 'https://pay.payos.vn' && !url.username && !url.password
    }).nullish(),
  }).nullish(),
})

export function changeDue(input: string, due?: bigint | null) {
  if (!due || due < 0n || !/^[0-9]{1,16}$/u.test(input)) return null
  const given = BigInt(input)
  return given >= due && given <= BigInt(Number.MAX_SAFE_INTEGER) ? given - due : null
}

export function settlement(id: string, generation: number) {
  const path = '/invoices/booking/' + id + '/payments'
  return {
    read: (refresh: boolean, signal?: AbortSignal) => getData(path + (refresh ? '/status' : ''), balanceSchema, signal),
    async post(method: 'cash' | 'payos', key: string, body?: { tendered: number; expected: number }) {
      const result = await client.post<ApiResponse<unknown>>(path + '/' + method, body,
        { hotelSession: generation, headers: { 'Idempotency-Key': key } })
      return unwrap(result.data, balanceSchema)
    },
  }
}
