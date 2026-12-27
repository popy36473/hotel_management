import type { BookingReport, FinancialReport, Inventory } from '../services/admin/analyticsService'
import { nightsBetween } from './dates'
import { displayDay, previousPeriod, shift, type Period } from './analyticsDates'

type Value = bigint | null
type Capacity = { used: number; available: number }
type Sample = {
  date: string; bookings: number
  rooms: Value; services: Value; receipts: Value; due: Value
  nights: Capacity | null
}

function sum(data: Sample[], key: 'rooms' | 'services' | 'receipts' | 'due'): Value {
  let total = 0n
  for (const row of data) {
    const value = row[key]
    if (value == null) return null
    total += value
  }
  return total
}

// Unknown days break the series. Weight by saleable room-nights, never by daily percentages.
function totals(data: Sample[]) {
  const rooms = sum(data, 'rooms')
  const services = sum(data, 'services')
  const revenue = rooms == null || services == null ? null : rooms + services
  let used = 0
  let available = 0
  for (const row of data) {
    if (!row.nights) { available = 0; break }
    used += row.nights.used
    available += row.nights.available
  }
  return {
    rooms, services, revenue, receipts: sum(data, 'receipts'), due: sum(data, 'due'),
    occupancy: available ? used * 100 / available : null,
    nights: available ? { used, available } : null,
    bookings: data.reduce((total, row) => total + row.bookings, 0),
  }
}

export function dashboardData(period: Period, bookings?: BookingReport, inventory?: Inventory, billing?: FinancialReport) {
  const previous = previousPeriod(period)
  const bookingCounts = new Map(bookings?.daily.map(v => [v.date, v.count]))
  const capacity = new Map(inventory?.nights.map(v => [v.date, v.available]))
  const occupied = new Map(bookings?.nights.map(v => [v.date, v.used]))
  const invoices = new Map(billing?.revenue.map(v => [v.date, v]))
  const paid = new Map(billing?.collections.map(v => [v.date, v.amount]))
  function collect({ from, to }: Period) {
    const rows: Sample[] = []
    for (let date = from; date <= to; date = shift(date, 1)) {
      const used = occupied.get(date)
      const available = capacity.get(date)
      const nightKnown = used != null && available != null && available >= used
      const invoice = invoices.get(date)
      const salesKnown = billing && (!billing.history.undatedCheckouts || date >= billing.trackingSince)
      const paymentsKnown = billing && (!billing.history.undatedPayments || date >= billing.trackingSince)
      rows.push({
        date, bookings: bookingCounts.get(date) ?? 0,
        nights: nightKnown ? { used, available } : null,
        rooms: salesKnown ? invoice?.rooms ?? 0n : null,
        services: salesKnown ? invoice?.services ?? 0n : null,
        due: salesKnown ? (invoice ? invoice.due : 0n) : null,
        receipts: paymentsKnown ? paid.get(date) ?? 0n : null,
      })
    }
    return rows
  }
  const samples = collect(period)
  const monthly = nightsBetween(period.from, period.to) >= 62
  const buckets = new Map<string, Sample[]>()
  for (const row of samples) {
    const label = monthly ? row.date.slice(0, 7) : row.date
    if (!buckets.has(label)) buckets.set(label, [])
    buckets.get(label)!.push(row)
  }
  const series = [...buckets.entries()].map(([date, rows]) => {
    const values = totals(rows)
    const label = displayDay(date)
    return {
      ...values, label, tick: monthly ? label : label.slice(0, 5),
      // Only the plot positions use Number. Tooltips and KPIs keep the exact VND integers.
      salesY: values.revenue == null ? null : Number(values.revenue),
      cashY: values.receipts == null ? null : Number(values.receipts),
      roomY: values.rooms == null ? null : Number(values.rooms),
      serviceY: values.services == null ? null : Number(values.services),
    }
  })
  return { current: totals(samples), prior: totals(collect(previous)), series, monthly }
}

export type Trend = ReturnType<typeof dashboardData>['series']
export type Kpi = bigint | number | null

export function change(current: Kpi, previous: Kpi) {
  if (current == null || previous == null || Number(previous) === 0) return null
  const diff = typeof current === 'bigint' && typeof previous === 'bigint'
    ? Number(current - previous) : Number(current) - Number(previous)
  return Math.round(diff * 1000 / Number(previous)) / 10
}

export const countText = (value: number) => value.toLocaleString('vi-VN', { maximumFractionDigits: 1 })
export const percentText = (value: number) => countText(value) + '%'
