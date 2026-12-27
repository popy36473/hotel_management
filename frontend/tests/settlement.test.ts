import { expect, test } from 'vitest'
import { changeDue, balanceSchema } from '../src/services/admin/settlement'
import { afterLogin } from '../src/utils/authRoutes'

test('change is exact and rejects invalid or insufficient tender', () => {
  expect(changeDue('2000000', 1600000n)).toBe(400000n)
  expect(changeDue('1600000', 1600000n)).toBe(0n)
  for (const text of ['-1','1.5','1599999','9007199254740992','1e9']) expect(changeDue(text,1600000n)).toBeNull()
})

test('desk has access to invoices only within operations', () => {
  expect(afterLogin('RECEPTIONIST','/admin/invoices')).toBe('/admin/invoices')
  expect(afterLogin('CUSTOMER','/admin/invoices')).toBe('/')
  expect(afterLogin('RECEPTIONIST','/admin/users')).toBe('/receptionist')
})

test('rejects checkout links outside payOS', () => {
  const data = { total: 10, deposit: 3, extras: 0, netPaid: 3, refunded: 0, due: 7, review: false,
    frozen: false, history: [], pending: { code: 12, expiresAt: 100, qr: 'test', url: 'https://pay.payos.vn/web/test' } }
  expect(balanceSchema.parse(data).due).toBe(7n)
  data.pending.url = 'https://pay.payos.vn.example.org/'
  expect(balanceSchema.safeParse(data).success).toBe(false)
})
