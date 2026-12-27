import { expect, test, type Page } from '@playwright/test'
import { decodeJson } from '../../src/services/api/json'
import type { ApiResponse } from '../../src/types/api'
import { roomSchema } from '../../src/types/room'
import { isoDate, shiftDate } from '../../src/utils/dates'
import { formatVnd } from '../../src/utils/format'

test.skip(process.env.PLAYWRIGHT_LIVE_API !== '1' || process.env.PLAYWRIGHT_DIST === '1', 'Requires the local API Gateway with rooms and room types')

// Observe what the app requests through Vite. No test data or response interception.
function responseFor(page: Page, path: string | RegExp) {
  return page.waitForResponse((response) => {
    const url = new URL(response.url())
    return url.origin === new URL(page.url()).origin
      && (typeof path === 'string' ? url.pathname === path : path.test(url.pathname))
  })
}

test('live public API via Vite, catalogue, details and two-night estimate', async ({ page }) => {
  const exceptions: string[] = []
  page.on('pageerror', (error) => exceptions.push(error.message))
  const types = responseFor(page, '/api/room-types')
  await page.goto('/')
  expect((await types).status()).toBe(200)
  const firstType = page.locator('#room-types .room-card').first()
  const typeName = await firstType.locator('h3').innerText()
  const category = responseFor(page, /^\/api\/room-types\/\d+$/u)
  await firstType.locator('.card-link').click()
  expect((await category).status()).toBe(200)
  await expect(page.locator('.type-dialog h2')).toHaveText(typeName)
  await page.keyboard.press('Escape')

  const catalogue = responseFor(page, '/api/rooms')
  await page.locator('#room-types a[href="/rooms"]').click()
  expect((await catalogue).status()).toBe(200)
  const firstRoom = page.locator('#results .room-card').first()
  const detail = responseFor(page, /^\/api\/rooms\/\d+$/u)
  await firstRoom.locator('.card-link').click()
  const response = await detail
  expect(response.status()).toBe(200)
  const payload = decodeJson(await response.text()) as ApiResponse<unknown>
  const room = roomSchema.parse(payload.data)
  await expect(page.locator('h1')).toContainText(room.roomNumber)
  await expect(page.locator('.room-title span')).toHaveText(room.roomType)
  await expect(page.locator('.estimate .price strong')).toHaveText(formatVnd(room.pricePerNight, 'vi'))
  await expect(page.locator('.estimate .button')).toBeDisabled()

  const start = new Date(await page.evaluate(() => new Date().toLocaleDateString('sv-SE')) + 'T12:00:00')
  const params = new URLSearchParams({
    arrival: isoDate(shiftDate(start, 1)), departure: isoDate(shiftDate(start, 3)), capacity: '1',
  })
  const availability = responseFor(page, '/api/availability/search')
  await page.goto(`/rooms/${room.id}?${params}`)
  await expect(page.locator('.estimate-totals strong')).toHaveText(formatVnd(room.pricePerNight * 2n, 'vi'))
  const status = (await availability).status()
  expect([200, 401, 403]).toContain(status)
  if (status === 200) {
    await expect(page.locator('.availability')).toContainText(/còn trống/u)
  } else {
    await expect(page.locator('.estimate [role=alert]')).toContainText('Cần đăng nhập')
    await expect(page.locator('.availability')).toHaveCount(0)
  }
  await page.getByRole('button', { name: 'English' }).click()
  await expect(page.locator('.room-title span')).toHaveText(room.roomType)
  await expect(page.locator('.estimate-totals strong')).toHaveText(formatVnd(room.pricePerNight * 2n, 'en'))
  await expect(page.locator('.estimate .button')).toBeDisabled()
  expect(exceptions).toEqual([])
})
