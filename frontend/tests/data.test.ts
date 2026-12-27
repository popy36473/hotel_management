import assert from 'node:assert/strict'
import { test } from 'vitest'
import { decodeJson, InvalidResponseError } from '../src/services/api/json'
import { pageOf } from '../src/types/api'
import { availableRoomSchema, roomSchema, roomTypeSchema } from '../src/types/room'
import { formatVnd, splitAmenities } from '../src/utils/format'
import { roomPhoto } from '../src/utils/photos'
import en from '../src/i18n/locales/en.json'
import vi from '../src/i18n/locales/vi.json'

test('VND remains exact when a large decimal integer is decoded and multiplied', () => {
  const raw = '{"pricePerNight":9999999999999999,"description":"pricePerNight: 1000"}'
  const supportsSource = JSON.parse('1', (_key: string, _value: unknown, ctx?: {source: string}) => ctx?.source) === '1'
  if (!supportsSource) {
    assert.throws(() => decodeJson(raw), InvalidResponseError)
    return
  }
  const result = decodeJson(raw) as {pricePerNight: bigint; description: string}
  assert.equal(result.pricePerNight, 9_999_999_999_999_999n)
  assert.equal(result.description, 'pricePerNight: 1000')
  for (const language of ['vi', 'en']) {
    assert.equal(formatVnd(result.pricePerNight * 365n, language).replace(/\D/g, ''), '3649999999999999635')
  }
})

test('API schemas reject invalid pages and missing monetary data', () => {
  const page = pageOf(roomSchema)
  const empty = { content: [], page: 0, size: 6, totalElements: 0, totalPages: 0, last: true }
  assert.equal(page.safeParse(empty).success, true)
  assert.equal(page.safeParse({ ...empty, content: null }).success, false)
  assert.equal(page.safeParse({ ...empty, page: -1 }).success, false)
  assert.equal(roomTypeSchema.safeParse({ name: 'TEST' }).success, false)
  assert.equal(availableRoomSchema.array().safeParse({ content: [] }).success, false)
  assert.throws(() => decodeJson('<!doctype html>'))
  assert.throws(() => decodeJson('{"pricePerNight":12.5}'))
})

test('amenity text is preserved and unknown categories have an image', () => {
  assert.deepEqual(splitAmenities('WiFi, Bồn tắm; TV\nBàn làm việc'), ['WiFi', 'Bồn tắm', 'TV', 'Bàn làm việc'])
  assert.deepEqual(splitAmenities(null), [])
  assert.equal(roomPhoto('Tên khác'), 'room')
  const keys = ['STANDARD', 'SUPERIOR', 'DELUXE', 'FAMILY', 'SUITE'].map(roomPhoto)
  assert.equal(new Set(keys).size, 5)
})

test('each language has equivalent keys and interpolation variables', () => {
  function signatures(locale: Record<string, Record<string, unknown>>) {
    const keys = new Set<string>()
    for (const [group, messages] of Object.entries(locale)) {
      for (const [key, message] of Object.entries(messages)) {
        const tokens = [...JSON.stringify(message).matchAll(/\{\{(\w+)\}\}/gu)].map((item) => item[1]).sort()
        keys.add(`${group}.${key.replace(/_(one|other)$/u, '')}|${tokens.join(',')}`)
      }
    }
    return keys
  }
  assert.deepEqual(signatures(en), signatures(vi))
})
