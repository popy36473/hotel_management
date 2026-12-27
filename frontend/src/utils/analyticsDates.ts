import { z } from 'zod'
import { nightsBetween } from './dates'

export const hotelZone = 'Asia/Ho_Chi_Minh'
export const presets = ['today', 'week', 'month', 'thisMonth', 'lastMonth', 'year', 'custom'] as const
export type Preset = typeof presets[number]
export type Period = { from: string; to: string }

const iso = new Intl.DateTimeFormat('sv-SE', { timeZone: hotelZone, year: 'numeric', month: '2-digit', day: '2-digit' })
export function hotelDay(now = new Date()) {
  return iso.format(now)
}

export function shift(day: string, offset: number) {
  const date = new Date(day + 'T00:00:00Z')
  date.setUTCDate(date.getUTCDate() + offset)
  return date.toISOString().slice(0, 10)
}

export function presetPeriod(key: Exclude<Preset, 'custom'>, today = hotelDay()): Period {
  const first = today.slice(0, 8) + '01'
  if (key === 'lastMonth') {
    const to = shift(first, -1)
    return { from: to.slice(0, 8) + '01', to }
  }
  const starts = {
    today, week: shift(today, -6), month: shift(today, -29),
    thisMonth: first, year: today.slice(0, 4) + '-01-01',
  }
  return { from: starts[key], to: today }
}

export function validPeriod({ from, to }: Period, today = hotelDay()) {
  return z.iso.date().safeParse(from).success && z.iso.date().safeParse(to).success
    && from >= '0001-01-01' && from <= to && to <= today && nightsBetween(from, to) < 366
}

export function previousPeriod({ from, to }: Period) {
  return { from: shift(from, -1 - nightsBetween(from, to)), to: shift(from, -1) }
}

export function displayDay(day: string) {
  return day.split('-').reverse().join('/')
}

export function displayTime(time: string | number) {
  return new Intl.DateTimeFormat('vi-VN', { timeZone: hotelZone, hour: '2-digit', minute: '2-digit',
    second: '2-digit', hourCycle: 'h23' }).format(new Date(time))
}
