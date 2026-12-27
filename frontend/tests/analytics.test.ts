import { expect, test } from 'vitest'
import { change, dashboardData } from '../src/utils/analytics'
import { hotelDay, presetPeriod, previousPeriod, validPeriod } from '../src/utils/analyticsDates'
import type { BookingReport, FinancialReport, Inventory } from '../src/services/admin/analyticsService'

const period = { from: '2024-02-28', to: '2024-02-29' }
const bookings: BookingReport = {
  ...period, today: period.to, latest: [], current: { CONFIRMED: 1 }, previous: {}, inUse: 1,
  topTypes: [], unclassified: 0, daily: [{ date: period.from, count: 1 }],
  nights: [{ date: period.from, used: 1 }, { date: period.to, used: 1 }],
}
const inventory: Inventory = {
  trackingSince: period.from,
  total: 3, active: 3, cleaning: 0, inactive: 0, maintenance: 0,
  nights: [{ date: period.from, available: 1 }, { date: period.to, available: 3 }],
}
const financial: FinancialReport = {
  ...period, trackingSince: '2024-02-01', latest: [], outstanding: [],
  revenue: [
    { date: '2024-02-27', rooms: 100000n, services: 0n, due: 0n },
    { date: period.from, rooms: 9007199254740993n, services: 135n, due: 130000n },
    { date: period.to, rooms: 325000n, services: 25000n, due: 110000n },
  ],
  collections: [{ date: period.to, amount: 70000n }],
  history: { undatedCheckouts: 0, undatedPayments: 0, undatedPaid: 0n, awaitingReview: 0 },
}

test('hotel calendar is independent of local OS time and handles leap years and inclusive end dates', () => {
  expect(hotelDay(new Date('2024-02-29T16:59:59Z'))).toBe('2024-02-29')
  const today = hotelDay(new Date('2024-02-29T17:00:00Z'))
  expect(today).toBe('2024-03-01')
  expect(presetPeriod('today', today)).toEqual({ from: today, to: today })
  expect(presetPeriod('week', today).from).toBe('2024-02-24')
  expect(presetPeriod('month', today).from).toBe('2024-02-01')
  expect(presetPeriod('thisMonth', today).from).toBe(today)
  expect(presetPeriod('lastMonth', today)).toEqual({ from: '2024-02-01', to: '2024-02-29' })
  expect(presetPeriod('year', today).from).toBe('2024-01-01')
  expect(previousPeriod(period)).toEqual({ from: '2024-02-26', to: '2024-02-27' })
  expect(validPeriod({ from: '2023-02-29', to: today }, today)).toBe(false)
  expect(validPeriod({ from: '2024-01-01', to: '2024-12-31' }, '2024-12-31')).toBe(true)
  expect(validPeriod({ from: '2023-12-31', to: '2024-12-31' }, '2024-12-31')).toBe(false)
  expect(validPeriod({ from: '2024-02-28', to: '2024-03-02' }, today)).toBe(false)
  expect(validPeriod({ from: today, to: period.from }, today)).toBe(false)
})

test('capacity weights nights equally and does not average percentages', () => {
  const result = dashboardData(period, bookings, inventory)
  expect(result.series.map(v => v.occupancy)).toEqual([100, 100 / 3])
  expect(result.current.occupancy).toBe(50)
  expect(result.prior.occupancy).toBeNull()
  expect(result.current.revenue).toBeNull()
  expect(dashboardData(period, bookings, { ...inventory, nights: inventory.nights.slice(1) }).current.occupancy).toBeNull()
  expect(dashboardData(period, bookings, { ...inventory,
    nights: inventory.nights.map(v => ({ ...v, available: 0 })) }).current.occupancy).toBeNull()
})

test('cash and outstanding amounts do not increase sales or lose integer precision', () => {
  const report = dashboardData(period, bookings, inventory, financial)
  expect(report.current.revenue).toBe(9007199255091128n)
  expect(report.current.receipts).toBe(70000n)
  expect(report.current.due).toBe(240000n)
  expect(report.prior.revenue).toBe(100000n)
  expect(report.prior.receipts).toBe(0n)
  expect(change(70000n, 0n)).toBeNull()
  expect(change(70n, 100n)).toBe(-30)
  expect(change(5, 4)).toBe(25)
  expect(change(0, 4)).toBe(-100)
  expect(change(null, 10)).toBeNull()
})

test('missing history stays unknown while explicit empty aggregates mean zero', () => {
  const partial = dashboardData(period, bookings, inventory, {
    ...financial, trackingSince: period.to, history: { ...financial.history, undatedPayments: 2 },
  })
  expect(partial.current.receipts).toBeNull()
  expect(partial.series[0].cashY).toBeNull()
  expect(partial.current.revenue).toBe(9007199255091128n)
  const empty = dashboardData(period, undefined, undefined, { ...financial, collections: [], revenue: [] })
  expect(empty.current.receipts).toBe(0n)
  expect(empty.current.revenue).toBe(0n)
  expect(empty.current.occupancy).toBeNull()
})

test('long periods group data by calendar month without losing totals', () => {
  const report = dashboardData({ from: '2024-01-01', to: '2024-12-31' }, bookings, inventory, financial)
  expect(report.monthly).toBe(true)
  expect(report.series).toHaveLength(12)
  expect(report.series[1].label).toBe('02/2024')
  expect(report.series[1].revenue).toBe(report.current.revenue)
  expect(report.series[1].bookings).toBe(1)
})
