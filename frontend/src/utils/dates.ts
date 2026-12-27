import type { Stay } from '../types/room'

export const MAX_NIGHTS = 365
export const MAX_CAPACITY = 2_147_483_647

export function isoDate(date = new Date()) {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

export function localDate(value: string) {
  const date = new Date(`${value}T12:00:00`)
  return /^\d{4}-\d{2}-\d{2}$/u.test(value) && isoDate(date) === value ? date : undefined
}

export function shiftDate(date: Date, days: number) {
  const shifted = new Date(date)
  shifted.setDate(shifted.getDate() + days)
  return shifted
}

export function nightsBetween(arrival: string, departure: string) {
  // Parse the plain ISO dates at UTC midnight so daylight saving does not affect the count.
  return (Date.parse(departure) - Date.parse(arrival)) / 86_400_000
}

export function stayError(stay: Stay, allowUndated: boolean, today = isoDate()) {
  const { arrival, departure, capacity } = stay
  if (!Number.isInteger(capacity) || capacity < 1 || capacity > MAX_CAPACITY) {
    return { field: 'capacity', message: 'validation.capacity' } as const
  }
  if (!arrival && !departure && allowUndated) return null
  if (!localDate(arrival)) return { field: 'arrival', message: 'validation.arrival' } as const
  if (arrival < today) return { field: 'arrival', message: 'validation.past' } as const
  if (!localDate(departure) || departure <= arrival) {
    return { field: 'departure', message: 'validation.departure' } as const
  }
  if (nightsBetween(arrival, departure) > MAX_NIGHTS) {
    return { field: 'departure', message: 'validation.duration' } as const
  }
  return null
}
