import { expect, test, type Page } from './browser'
import { isoDate, shiftDate } from '../../src/utils/dates'

const sizes = [
  [1920, 1080], [1440, 900], [1280, 800], [768, 1024], [390, 844], [375, 812],
] as const

test.beforeEach(async ({ page }) => {
  // The public UI and its local fallback images must work without the CDN.
  await page.route('https://images.unsplash.com/**', (route) => route.abort())
})

function trackErrors(page: Page) {
  const issues: string[] = []
  page.on('pageerror', (error) => issues.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error' && !/Failed to load resource|net::ERR_/u.test(message.text())) {
      issues.push(message.text())
    }
  })
  return issues
}

async function verifyLayout(page: Page) {
  await page.evaluate(() => document.fonts.ready.then(() => true))
  const issues = await page.evaluate(() => {
    const results: string[] = []
    if (document.documentElement.scrollWidth > window.innerWidth) results.push('horizontal scroll')
    const selectors = '.brand, .button, .field-content, h1, h2, h3, .desktop-nav, .header-inner, .filter-form, .room-card'
    for (const item of document.querySelectorAll<HTMLElement>(selectors)) {
      if (item.clientWidth && item.scrollWidth > item.clientWidth + 1) {
        results.push(item.className || item.tagName)
      }
    }
    const main = document.querySelector('.hero-buttons')
    const search = document.querySelector('.search-bar')
    if (main && search && main.getBoundingClientRect().bottom > search.getBoundingClientRect().top) {
      results.push('buttons overlap search')
    }
    return results
  })
  expect(issues).toEqual([])
}

async function calendarDates(page: Page) {
  const today = await page.evaluate(() => new Date().toLocaleDateString('sv-SE'))
  const start = new Date(today + 'T12:00:00')
  return { today, tomorrow: isoDate(shiftDate(start, 1)) }
}

test('offline images decode, and the hero can be navigated in both directions', async ({ page }) => {
  await page.goto('/')
  const hero = page.locator('.hero-photo img')
  await expect(hero).toHaveAttribute('alt', /Toàn cảnh/u)
  await page.locator('.hero-control.next').click()
  await expect(hero).toHaveAttribute('alt', /Hồ bơi/u)
  await page.locator('.hero-control.previous').click()
  await expect(hero).toHaveAttribute('alt', /Toàn cảnh/u)
  await page.evaluate(() => { for (const image of document.images) image.loading = 'eager' })
  await expect.poll(() => page.evaluate(() => [...document.images].every((image) =>
    image.naturalWidth > 0 && image.alt.trim() && image.currentSrc.startsWith(location.origin),
  ))).toBe(true)
})

for (const [width, height] of sizes) {
  test(`VI/EN layout and navigation at ${width}px`, async ({ page }) => {
    const errors = trackErrors(page)
    await page.setViewportSize({ width, height })
    await page.goto('/')
    await expect(page.locator('h1')).toHaveText('Nghỉ dưỡng theo cách của bạn')
    await verifyLayout(page)
    await page.getByRole('button', { name: 'English' }).click()
    await expect(page.locator('h1')).toHaveText('A getaway your way')
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    await verifyLayout(page)
    await page.reload()
    await expect(page.locator('h1')).toHaveText('A getaway your way')
    if (width <= 1130) {
      await page.getByRole('button', { name: 'Open menu' }).click()
      await expect(page.getByRole('dialog')).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(page.getByRole('dialog')).toHaveCount(0)
      await page.getByRole('button', { name: 'Open menu' }).click()
    }
    await page.locator('nav:visible').first().getByRole('link', { name: 'Rooms & Categories' }).click()
    await expect(page).toHaveURL(/\/rooms$/u)
    await expect(page.locator('h1')).toHaveText('Rooms & Categories')
    await verifyLayout(page)
    await page.getByRole('button', { name: 'Tiếng Việt' }).click()
    await expect(page.locator('h1')).toHaveText('Phòng & Hạng phòng')
    await verifyLayout(page)
    expect(errors).toEqual([])
  })
}

test('a failed room request can be retried without showing fake rooms', async ({ page }) => {
  let attempts = 0
  await page.route('**/api/rooms?*', async (route) => {
    attempts++
    await route.fulfill({ status: 503 })
  })
  await page.goto('/rooms')
  const results = page.locator('#results')
  await expect(results.getByText(/Không thể kết nối tới máy chủ/u)).toBeVisible()
  await expect(results.locator('.room-card')).toHaveCount(0)
  const before = attempts
  await results.getByRole('button', { name: 'Thử lại' }).click()
  await expect.poll(() => attempts).toBeGreaterThan(before)
  await expect(results.getByRole('alert')).toBeVisible()
})

test('shows a loading indicator, then an empty catalogue, with server-side filters and sort', async ({ page }) => {
  const requests: URL[] = []
  let release!: () => void
  const gate = new Promise<void>((resolve) => { release = resolve })
  await page.route('**/api/rooms?*', async (route) => {
    const url = new URL(route.request().url())
    requests.push(url)
    await gate
    const data = { content: [], page: 0, size: 6, totalElements: 0, totalPages: 0, last: true }
    await route.fulfill({ json: { success: true, data, errors: null, message: '', status: 'OK' } })
  })
  await page.goto('/rooms', { waitUntil: 'domcontentloaded' })
  const results = page.locator('#results')
  try {
    await expect(results.locator('.loading .skeleton').first()).toBeVisible()
  } finally {
    release()
  }
  await expect(results.getByText(/Không tìm thấy phòng phù hợp/u)).toBeVisible()
  await page.locator('[name=roomNumber]').fill('A')
  await page.locator('[name=minPrice]').fill('1')
  await page.locator('[name=maxPrice]').fill('9999999999999999')
  await page.locator('.search-submit').click()
  await expect.poll(() => requests.at(-1)?.searchParams.get('roomNumber')).toBe('A')
  await page.locator('.sort-field select').selectOption('pricePerNight,desc')
  await expect.poll(() => requests.at(-1)?.searchParams.get('sort')).toBe('pricePerNight,desc')
  expect(requests.at(-1)?.searchParams.get('minPrice')).toBe('1')
  expect(requests.at(-1)?.searchParams.get('maxPrice')).toBe('9999999999999999')
  expect(requests.at(-1)?.searchParams.get('page')).toBe('0')
  await expect(results.locator('.room-card')).toHaveCount(0)
})

test('date and guest picker, validation, restricted search and explicit return to catalogue', async ({ page }) => {
  const errors = trackErrors(page)
  const requests: URL[] = []
  await page.route('**/api/availability/search?*', async (route) => {
    requests.push(new URL(route.request().url()))
    await route.fulfill({ status: 401 })
  })
  let catalogue = 0
  await page.route('**/api/rooms?*', async (route) => {
    catalogue++
    await route.fulfill({ status: 503 })
  })
  await page.goto('/')
  await page.locator('.search-submit').click()
  await expect(page.locator('#search [role=alert]')).toContainText('Vui lòng chọn ngày nhận phòng')
  const fields = page.locator('.stay-field')
  await expect(fields.first()).toBeFocused()
  await fields.nth(0).click()
  const calendar = page.locator('.picker[open]')
  const { today, tomorrow } = await calendarDates(page)
  await calendar.locator(`[data-day="${today}"] button`).click()
  await expect(calendar).toHaveAccessibleName('Ngày trả phòng')
  await calendar.locator(`[data-day="${tomorrow}"] button`).click()
  await fields.nth(2).click()
  await calendar.getByRole('textbox').fill('0')
  await expect(calendar.getByRole('button', { name: 'Áp dụng' })).toBeDisabled()
  await calendar.getByRole('textbox').fill('1')
  await calendar.getByRole('button', { name: 'Áp dụng' }).click()
  await page.locator('.search-submit').click()
  await expect(page.locator('#results [role=alert]')).toContainText('Cần đăng nhập')
  await expect(page.locator('#results-title')).toBeFocused()
  expect(requests.length).toBeGreaterThan(0)
  expect(requests.at(-1)?.searchParams.get('arrival')).toBe(today)
  expect(requests.at(-1)?.searchParams.get('departure')).toBe(tomorrow)
  expect(requests.at(-1)?.searchParams.get('capacity')).toBe('1')
  expect(catalogue).toBe(0)
  await expect(page.locator('.room-card')).toHaveCount(0)
  await page.getByRole('button', { name: 'Xem phòng không theo ngày' }).click()
  await expect.poll(() => catalogue).toBeGreaterThan(0)
  expect(errors).toEqual([])
})

test('filters share pending dates and prevent an accidental undated request', async ({ page }) => {
  const requests: URL[] = []
  await page.route('**/api/availability/search?*', async (route) => {
    requests.push(new URL(route.request().url()))
    await route.fulfill({ status: 401 })
  })
  await page.goto('/rooms')
  const { today, tomorrow } = await calendarDates(page)
  await page.locator('.stay-field').first().click()
  await page.locator(`.picker [data-day="${today}"] button`).click()
  await page.keyboard.press('Escape')
  await page.locator('[name=roomNumber]').fill('A')
  await page.getByRole('button', { name: 'Lọc phòng' }).click()
  await expect(page.locator('#search .search-bar [role=alert]')).toContainText('ngày trả phòng')
  await expect(page).toHaveURL(/\/rooms$/u)
  expect(requests).toHaveLength(0)
  await page.locator('.stay-field').nth(1).click()
  await page.locator(`.picker [data-day="${tomorrow}"] button`).click()
  await page.getByRole('button', { name: 'Lọc phòng' }).click()
  await expect(page.locator('#results [role=alert]')).toContainText('Cần đăng nhập')
  expect(requests.at(-1)?.searchParams.get('arrival')).toBe(today)
  expect(requests.at(-1)?.searchParams.get('departure')).toBe(tomorrow)
  expect(new URL(page.url()).searchParams.get('roomNumber')).toBe('A')
  await page.getByRole('button', { name: 'Xóa bộ lọc' }).click()
  await expect(page).not.toHaveURL(/roomNumber=/u)
  expect(new URL(page.url()).searchParams.get('arrival')).toBe(today)
  await expect(page.locator('#results .room-card')).toHaveCount(0)
})

test('invalid JSON and a missing room do not show a price or booking confirmation', async ({ page }) => {
  await page.route('**/api/rooms/1', (route) => route.fulfill({ status: 200, body: '<html></html>' }))
  await page.goto('/rooms/1')
  await expect(page.getByRole('alert')).toContainText('dữ liệu không hợp lệ')
  await expect(page.locator('.price')).toHaveCount(0)
  await page.route('**/api/rooms/1', (route) => route.fulfill({ status: 404 }))
  await page.getByRole('button', { name: 'Thử lại' }).click()
  await expect(page.getByRole('alert')).toContainText('Không tìm thấy phòng')
  await expect(page.locator('.estimate')).toHaveCount(0)
})

test('gallery keyboard controls and information dialogs', async ({ page }) => {
  await page.goto('/')
  await page.locator('.login-button:visible').first().click()
  await expect(page).toHaveURL(/\/login$/u)
  await page.locator('.auth-toolbar a').click()
  await expect(page.locator('.hero')).toBeVisible()
  await page.locator('.photo-link').first().click()
  await expect(page.locator('figcaption')).toContainText('1 / 5')
  await page.keyboard.press('ArrowLeft')
  await expect(page.locator('figcaption')).toContainText('5 / 5')
  await page.keyboard.press('ArrowRight')
  await expect(page.locator('figcaption')).toContainText('1 / 5')
  await page.keyboard.press('Escape')
  await expect(page.locator('.photo-link').first()).toBeFocused()
})

test('invalid price bounds stay on the form, and clear recovers', async ({ page }) => {
  await page.goto('/rooms')
  await page.locator('[name=minPrice]').fill('10')
  await page.locator('[name=maxPrice]').fill('1')
  await page.getByRole('button', { name: 'Lọc phòng' }).click()
  await expect(page.locator('.filter-block .field-error')).toBeVisible()
  await page.getByRole('button', { name: 'Xóa bộ lọc' }).click()
  await expect(page.locator('.filter-block .field-error')).toHaveCount(0)
  await expect(page.locator('[name=minPrice]')).toHaveValue('')
})
