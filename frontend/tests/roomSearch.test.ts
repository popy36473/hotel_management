import assert from 'node:assert/strict'
import { test } from 'vitest'
import type { AvailableRoom } from '../src/types/room'
import { isoDate, localDate, MAX_CAPACITY, nightsBetween, shiftDate, stayError } from '../src/utils/dates'
import { defaultSearch, filterError, PAGE_SIZE, pageAvailable, readSearch, roomsUrl, searchError, searchParams } from '../src/utils/roomSearch'
import { searchFormSchema } from '../src/utils/searchFormSchema'

const stay = { arrival: '2028-02-28', departure: '2028-03-01', capacity: 1 }

test('calendar dates round-trip in local time, including leap day', () => {
  assert.equal(isoDate(shiftDate(localDate(stay.arrival)!, 1)), '2028-02-29')
  assert.equal(localDate('2027-02-29'), undefined)
  assert.equal(localDate('2028-2-8'), undefined)
  assert.equal(localDate('2028-12-31T18:00:00Z'), undefined)
})

test('the number of nights excludes check-out and ignores DST', () => {
  assert.equal(nightsBetween(stay.arrival, stay.departure), 2)
  assert.equal(nightsBetween('2027-03-13', '2027-03-15'), 2)
  assert.equal(nightsBetween('2027-11-06', '2027-11-08'), 2)
})

test('only the catalogue accepts a completely undated stay', () => {
  assert.equal(stayError(defaultSearch, true), null)
  assert.equal(stayError(defaultSearch, false)?.field, 'arrival')
  assert.equal(stayError({ ...stay, arrival: '' }, true)?.field, 'arrival')
  assert.equal(stayError({ ...stay, departure: '' }, true, stay.arrival)?.field, 'departure')
})

test('check-in cannot be in the past and check-out must follow it', () => {
  assert.equal(stayError(stay, false, stay.arrival), null)
  assert.equal(stayError(stay, false, '2028-02-29')?.message, 'validation.past')
  for (const departure of ['2028-02-27', '2028-02-28', '2028-02-30']) {
    assert.equal(stayError({ ...stay, departure }, false, stay.arrival)?.field, 'departure')
  }
})

test('the backend stay limit is 365 nights inclusive', () => {
  const last = isoDate(shiftDate(localDate(stay.arrival)!, 365))
  assert.equal(stayError({ ...stay, departure: last }, false, stay.arrival), null)
  const tooLate = isoDate(shiftDate(localDate(stay.arrival)!, 366))
  assert.equal(stayError({ ...stay, departure: tooLate }, false, stay.arrival)?.message, 'validation.duration')
})

test('a capacity must be a positive Java integer', () => {
  for (const capacity of [-1, 0, 0.5, Number.NaN, Number.POSITIVE_INFINITY, MAX_CAPACITY + 1]) {
    assert.equal(stayError({ ...stay, capacity }, false, stay.arrival)?.field, 'capacity')
  }
})

test('room query state survives navigation, including an ADMIN-defined type', () => {
  const search = { ...defaultSearch, ...stay, roomType: 'VƯỜN & BIỂN + A', roomNumber: 'A', maxPrice: '9999999999999999', page: 2 }
  const params = searchParams(search)
  assert.equal(params.get('capacity'), '1')
  assert.deepEqual(readSearch(params), search)
  assert.equal(roomsUrl(defaultSearch), '/rooms')
})

test('an invalid URL does not silently turn into an unfiltered list', () => {
  for (const query of ['arrival=invalid', 'departure=2100-01-01', 'minPrice=-1', 'capacity=0', 'capacity=two', 'capacity=0x2', 'capacity=1e2']) {
    assert.ok(searchError(readSearch(new URLSearchParams(query))))
  }
  const result = readSearch(new URLSearchParams('sort=unknown&page=999999999'))
  assert.equal(result.page, 0)
  assert.equal(result.sort, defaultSearch.sort)
})

test('both search buttons validate draft dates and price filters together', () => {
  const filters = searchFormSchema(true)
  const today = isoDate()
  const input = { ...defaultSearch, arrival: today, minPrice: '50', maxPrice: '5' }
  const result = filters.safeParse(input)
  assert.equal(result.success, false)
  assert.deepEqual(result.error?.issues.map((issue) => issue.path[0]), ['departure', 'maxPrice'])
  const valid = filters.parse({ ...input, departure: isoDate(shiftDate(new Date(), 1)), maxPrice: ' 100 ' })
  assert.equal(valid.maxPrice, '100')
  assert.equal(valid.arrival, today)
  assert.equal(valid.capacity, 1)
  assert.equal('page' in valid, false)
})

test('clearing the filters allows undated searches only on the catalogue', () => {
  assert.equal(searchFormSchema(false).safeParse(defaultSearch).success, false)
  assert.equal(searchFormSchema(true).safeParse(defaultSearch).success, true)
  const invalidType = { ...defaultSearch, roomType: 'A'.repeat(101) }
  assert.deepEqual(searchFormSchema(true).safeParse(invalidType).error?.issues[0].path, ['roomType'])
})

test('price ranges are nonnegative integers with inclusive bounds', () => {
  for (const minPrice of ['-1', '1.5', '1e2', '10000000000000000']) {
    assert.equal(filterError({ ...defaultSearch, minPrice }), 'validation.price')
  }
  assert.equal(filterError({ ...defaultSearch, minPrice: '0', maxPrice: '0' }), null)
  assert.equal(filterError({ ...defaultSearch, minPrice: '9007199254740993', maxPrice: '9007199254740992' }), 'validation.range')
})

// Synthetic values confined to a pagination unit test. No room fixtures ship in src.
const candidates: AvailableRoom[] = Array.from({ length: PAGE_SIZE + 2 }, (_, i) => ({
  id: i + 1, roomNumber: `T-${i}`, floor: 1, roomType: 'TEST', status: 'ACTIVE',
  pricePerNight: BigInt(i + 1), capacity: 1, description: null, amenities: null,
}))

test('only Availability results are filtered, sorted and paged, without mutating the cache', () => {
  const search = { ...defaultSearch, sort: 'pricePerNight,desc' as const, minPrice: '2' }
  const first = pageAvailable(candidates, search)
  const second = pageAvailable(candidates, { ...search, page: 1 })
  assert.equal(first.content.length, PAGE_SIZE)
  assert.equal(first.content[0].id, candidates.length)
  assert.equal(first.totalPages, 2)
  assert.equal(first.last, false)
  assert.deepEqual(second.content.map((room) => room.id), [2])
  assert.equal(second.last, true)
  assert.equal(candidates[0].id, 1)
  const exact = pageAvailable(candidates, { ...search, roomNumber: 'T-1', maxPrice: '2' })
  assert.equal(exact.totalElements, 1)
  assert.equal(pageAvailable([], search).totalElements, 0)
})
