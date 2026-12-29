import { expect, test } from 'vitest'
import { payable, queue } from '../src/services/admin/reconciliation'
import { decodeJson } from '../src/services/api/json'

const bookingId = 'fcba1256-09dd-4474-98d6-4dd6cebfde98'
test('large VND values retain their exact digits in the ledger', () => {
  expect(decodeJson('{"paid":9007199254740993,"remaining":-9007199254740993}'))
    .toEqual({ paid: 9007199254740993n, remaining: -9007199254740993n })
})

test('outstanding amount keeps exact units and the reconciliation lock', () => {
  const data = queue.parse({ cases: [], history: [], debts: [
    { bookingId, customer: 8, total: 5000, paid: 1500, due: 3500, blocked: true },
  ] })
  expect(data.debts[0]).toMatchObject({ due: 3500n, blocked: true })
})

test('a pending link and an unresolved transfer do not inflate payable totals', () => {
  const row = { bookingId, amount: 3500, expected: 3500, orderCode: 2000000000000000, eligible: true }
  const data = queue.parse({ history: [], cases: [
    { ...row, caseId: 'LINK-2000000000000000', category: 'FINAL_LINK', eligible: false },
    { ...row, caseId: 'REVIEW-1', category: 'FINAL', payable: false },
    { ...row, caseId: 'REVIEW-2', category: 'FINAL', payable: true },
  ] })
  expect(data.cases.filter(payable).map(c => c.caseId)).toEqual(['REVIEW-2'])
})
