import { expect, test, type Page } from './browser'
import { adminApi, signIn } from './adminApi'
import { shift } from '../../src/utils/analyticsDates'

const id = '34f0c0e4-5a11-4e48-9d9c-313abbad3186'
const today = '2026-11-01'

async function analyticsApi(page: Page) {
  const admin = await adminApi(page)
  await page.clock.setFixedTime(new Date('2026-10-31T17:01:00Z'))
  const state = { failed: '', empty: false, missing: false, namesDown: false, calls: [] as URL[] }
  const stay = { id, roomNumber: '102', customer: 8, state: 'CONFIRMED', arrival: today, departure: '2026-11-03',
    created: '2026-10-31T17:00:00Z' }
  await page.route(u => u.pathname.includes('/api/') && u.pathname.includes('/analytics/'), route => {
    const req = route.request()
    expect(req.headers().authorization).toMatch(/^Bearer test-access-/u)
    expect(req.method()).toBe('GET')
    const url = new URL(req.url())
    state.calls.push(url)
    const send = (data: unknown) => route.fulfill({ json: { success: true, data } })
    const endpoint = url.pathname
    if (state.failed && endpoint.includes(state.failed)) return route.fulfill({ status: 503 })
    const { empty, missing } = state
    if (endpoint.endsWith('/today')) return send({ today, arrivals: empty ? [] : [stay],
      departures: empty ? [] : [{ ...stay, state: 'CHECKED_IN', arrival: '2026-10-30', departure: today }],
      names: state.namesDown ? {} : { '8': 'Nguyễn An' }, namesUnavailable: state.namesDown })
    if (endpoint.endsWith('/availability')) return send({ today, free: 3, held: 1, reserved: 1 })
    const from = url.searchParams.get('from')!
    const to = url.searchParams.get('to')!
    const days = (Date.parse(to) - Date.parse(from)) / 86400000 + 1
    const dates = Array.from({ length: days * 2 }, (_, i) => shift(from, i - days))
    const trend = [4, 3, 7, 8, 4, 5, 6, 4, 6, 9, 3, 5, 7, 4, 5]
    if (endpoint.includes('/rooms/')) return send({
      total: 14, active: 10, maintenance: 2, cleaning: 1, inactive: 1,
      trackingSince: missing ? today : '2023-01-01',
      nights: empty ? [] : dates.filter(date => !missing || date >= today).map(date => ({ date, available: 10 })),
    })
    if (endpoint.includes('/bookings/')) return send({
      from, to, today, current: empty ? {} : { PENDING: 18, CONFIRMED: 46, CHECKED_IN: 5, CHECKED_OUT: 74, CANCELLED: 9, EXPIRED: 8 },
      previous: empty ? {} : { PENDING: 9, CONFIRMED: 40, CHECKED_IN: 8, CHECKED_OUT: 62, CANCELLED: 12, EXPIRED: 3 },
      daily: empty ? [] : dates.slice(days).map((date, i) => ({ date, count: trend[i % trend.length] })),
      nights: dates.map((date, i) => ({ date, used: empty ? 0 : trend[i % trend.length] })),
      latest: empty ? [] : [stay], inUse: 5, unclassified: 0,
      topTypes: empty ? [] : ['DELUXE', 'SUPERIOR', 'STANDARD', 'SUITE', 'FAMILY'].map((name, i) => ({ name, count: 45 - i * 10 })),
    })
    expect(endpoint).toBe('/api/invoices/analytics/summary')
    return send({
      from, to, trackingSince: missing ? today : '2023-01-01',
      history: { undatedPayments: missing ? 1 : 0, undatedPaid: missing ? '245000' : '0', undatedCheckouts: 0, awaitingReview: missing ? 2 : 0 },
      revenue: empty ? [] : dates.map((date, i) => ({ date,
        rooms: String(trend[i % trend.length] * 690000 + (i >= days ? 100000 : 0)), services: String(75000 * (1 + i % 4)), due: '125000' })),
      breakdown: empty ? undefined : { deposits: '500000', finals: '275000', cash: '275000', payos: '500000', outstanding: '125000' },
      collections: empty ? [] : dates.map((date, i) => ({ date, amount: String(trend[(i + 2) % trend.length] * 260000) })),
      latest: empty ? [] : [{ bookingId: id, creditedAt: '2026-10-31T17:00:00Z', amount: '275000', underReview: missing, purpose: 'FINAL_PAYMENT', method: 'CASH' }],
      outstanding: empty ? [] : [{ bookingId: id, state: 'BALANCE_DUE', due: '125000' }],
    })
  })
  return { state, admin }
}

async function preview(page: Page, name: string) {
  await page.evaluate(() => document.fonts.ready.then(() => true))
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  if (process.env.ADMIN_PREVIEWS) {
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
    await page.screenshot({ path: 'test-results/analytics-' + name + '.png', fullPage: true, animations: 'disabled' })
  }
}

test('reports load aggregates only, compare periods and link to bookings and invoices', async ({ page }) => {
  const { state, admin } = await analyticsApi(page)
  await signIn(page, '/admin')
  await expect(page.locator('.ins-range')).toContainText('03/10/2026 – 01/11/2026')
  await expect(page.locator('.ins-metric').nth(2)).toContainText('3.750.000')
  await expect(page.locator('.ins-metric').nth(3)).toContainText('53,3%')
  await expect(page.locator('.ins-orders .ins-metric strong')).toHaveText(['160', '18', '46', '9'])
  await expect(page.locator('.ins-orders .ins-metric').last()).toContainText('25%')
  await expect(page.locator('.ins-stock dd')).toHaveText(['5', '3', '1', '1', '2', '1'])
  await expect(page.locator('.stat-card strong')).toHaveText(['11', '7', '2', '14', '5', '10'])
  expect(admin.calls.some(call => call.pathname === '/api/rooms')).toBe(false)
  await expect(page.locator('.ins-plot svg.recharts-surface')).toHaveCount(4)
  await expect(page.locator('.ins-donut .recharts-pie-sector')).toHaveCount(6)
  await expect(page.locator('.ins-rank li')).toHaveCount(5)
  await expect(page.locator('.ins-balances a')).toHaveAttribute('href', '/admin/invoices/' + id)
  await expect(page.locator('.ins-log a')).toHaveAttribute('href', '/admin/bookings?q=' + id)
  expect(admin.calls.some(call => ['/api/bookings', '/api/invoices'].includes(call.pathname))).toBe(false)
  expect(state.calls.filter(u => u.pathname.includes('/analytics/summary')).every(u =>
    u.searchParams.get('from') === '2026-10-03' && u.searchParams.get('to') === today)).toBe(true)
  const chart = page.locator('.ins-plot').first()
  await chart.hover()
  await expect(chart.locator('.ins-tooltip')).toContainText('Tổng doanh thu')
  await page.getByRole('button', { name: 'Cách tính các chỉ số' }).click()
  await expect(page.getByRole('dialog')).toContainText('không cộng thêm tiền cọc')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toBeHidden()
  await page.getByRole('button', { name: 'Nhận phòng hôm nay' }).click()
  await expect(page.locator('.ins-log')).toContainText('Nguyễn An')
  await page.getByRole('button', { name: 'Trả phòng hôm nay' }).click()
  await expect(page.locator('.ins-log')).toContainText('Đã nhận phòng')
  await page.getByRole('button', { name: 'Thanh toán', exact: true }).click()
  await expect(page.locator('.ins-log')).toContainText('275.000')
  await expect(page.locator('.ins-log')).toContainText('Cuối kỳ · CASH')
  await expect(page.locator('.ins-breakdown strong')).toHaveText([/500.000/u,/275.000/u,/275.000/u,/500.000/u,/125.000/u])
  await expect(page.locator('.ins-log')).toContainText('01/11/2026')
  await expect(page.locator('.ins-log a')).toHaveAttribute('href', '/admin/invoices/' + id)
})

test('revenue is an active sidebar link and opens the filtered Billing report', async ({ page }) => {
  const { state } = await analyticsApi(page)
  await signIn(page, '/admin')
  await expect(page.locator('.ins-metric').nth(2)).toContainText('3.750.000')
  const link = page.getByRole('link', { name: 'Thống kê doanh thu', exact: true })
  await link.click()
  await expect(page).toHaveURL(/\/admin\/revenue$/u)
  await expect(link).toHaveAttribute('aria-current', 'page')
  await expect(page.locator('h1')).toHaveText('Thống kê doanh thu')
  await expect(page.locator('.admin-crumbs')).toContainText('Thống kê doanh thu')
  await expect(page.locator('.ins-plot svg.recharts-surface')).toHaveCount(2)
  await expect(page.locator('.ins-log a')).toHaveAttribute('href', '/admin/invoices/' + id)
  await preview(page, 'revenue-desktop')
  state.calls.length = 0
  await page.locator('.ins-period select').selectOption('today')
  await expect(page.locator('.ins-metric').nth(2)).toContainText('125.000')
  await page.getByRole('button', { name: 'Làm mới' }).click()
  await expect.poll(() => state.calls.length).toBeGreaterThanOrEqual(2)
  expect(state.calls.every(u => u.pathname === '/api/invoices/analytics/summary'
    && u.searchParams.get('from') === today && u.searchParams.get('to') === today)).toBe(true)
  await page.locator('.admin-sidebar [href="/admin"]').click()
  await expect(page.locator('.ins-stock')).toBeVisible()
  await page.setViewportSize({ width: 375, height: 800 })
  await page.locator('.admin-header .icon-button').click()
  await link.click()
  await expect(page.locator('.drawer-nav')).toBeHidden()
  await expect(page.locator('h1')).toHaveText('Thống kê doanh thu')
  await preview(page, 'revenue-mobile')
})

test('direct revenue login and retry work independently of the overview', async ({ page }) => {
  const { state, admin } = await analyticsApi(page)
  state.failed = '/invoices/'
  await signIn(page, '/admin/revenue')
  await expect(page).toHaveURL(/\/admin\/revenue$/u)
  await expect(page.locator('.ins-alert')).toContainText('hóa đơn')
  state.failed = ''
  await page.locator('.ins-alert button').click()
  await expect(page.locator('.ins-metric').nth(2)).toContainText('3.750.000')
  await page.reload()
  await expect(page.locator('.ins-metric').nth(2)).toContainText('3.750.000')
  expect(state.calls.every(u => u.pathname === '/api/invoices/analytics/summary')).toBe(true)
  expect(admin.calls.every(u => u.pathname.startsWith('/api/auth/'))).toBe(true)
})

test('hotel calendar presets, custom validation and refresh bypass cached dates', async ({ page }) => {
  const { state } = await analyticsApi(page)
  await signIn(page)
  const select = page.locator('.ins-period select')
  await select.selectOption('lastMonth')
  await expect(page.locator('.ins-range')).toContainText('01/10/2026 – 31/10/2026')
  await select.selectOption('today')
  await expect(page.locator('.ins-metric').nth(2)).toContainText('125.000')
  await select.selectOption('custom')
  const inputs = page.locator('.ins-calendar input')
  await inputs.first().fill('2023-01-01')
  await expect(page.locator('.ins-calendar .primary')).toBeDisabled()
  await inputs.first().fill('2026-08-01')
  await inputs.last().fill('2026-08-03')
  await page.locator('.ins-calendar .primary').click()
  await expect(page.locator('.ins-metric').nth(2)).toContainText('375.000')
  const before = state.calls.length
  await page.getByRole('button', { name: 'Làm mới' }).click()
  await expect.poll(() => state.calls.length).toBeGreaterThanOrEqual(before + 5)
  expect(state.calls.filter(u => u.pathname.endsWith('/summary')).slice(-3)
    .every(u => u.searchParams.get('from') === '2026-08-01' && u.searchParams.get('to') === '2026-08-03')).toBe(true)
})

test('partial billing outage, undated deposits, failed guest names and empty results do not invent metrics', async ({ page }) => {
  const { state } = await analyticsApi(page)
  state.failed = '/invoices/'
  await signIn(page)
  await expect(page.locator('.ins-alert')).toContainText('hóa đơn')
  await expect(page.locator('.ins-metric').first()).toContainText('Lỗi tải dữ liệu')
  await expect(page.locator('.ins-orders')).toContainText('160')
  await expect(page.locator('.ins-stock dd').nth(1)).toHaveText('3')
  state.failed = ''
  state.missing = true
  state.namesDown = true
  await page.locator('.ins-alert button').click()
  await expect(page.locator('.ins-history')).toContainText('245.000')
  await expect(page.locator('.ins-metric').nth(3)).toContainText('Có lịch sử phòng từ 01/11/2026')
  await expect(page.locator('.ins-metric').nth(1)).toContainText('Chưa có dữ liệu')
  await page.getByRole('button', { name: 'Thanh toán', exact: true }).click()
  await expect(page.locator('.ins-log')).toContainText('Chờ hoàn tiền')
  await page.getByRole('button', { name: 'Nhận phòng hôm nay' }).click()
  await expect(page.locator('.ins-log')).toContainText('Mã khách #8')
  state.empty = true
  state.missing = false
  await page.getByRole('button', { name: 'Làm mới' }).click()
  await expect(page.locator('.ins-empty')).toHaveCount(8)
  await expect(page.locator('.ins-metric').nth(3)).toContainText('Chưa có dữ liệu')
  await expect(page.locator('.ins-orders .ins-metric strong')).toHaveText(['0', '0', '0', '0'])
  await expect(page.locator('#admin-content')).not.toContainText(/NaN|Infinity/u)
})

test('a missing availability or booking service leaves independent figures usable', async ({ page }) => {
  const { state } = await analyticsApi(page)
  state.failed = '/availability'
  await signIn(page, '/admin')
  await expect(page.locator('.ins-alert')).toContainText('phòng trống')
  await expect(page.locator('.ins-stock dd')).toHaveText(['5', '—', '—', '—', '2', '1'])
  await expect(page.locator('.ins-metric').nth(3)).toContainText('53,3%')
  state.failed = '/bookings/'
  await page.locator('.ins-alert button').click()
  await expect(page.locator('.ins-orders .ins-metric').first()).toContainText('Lỗi tải dữ liệu')
  await expect(page.locator('.ins-metric').nth(2)).toContainText('3.750.000')
  await expect(page.locator('.ins-stock dd').nth(4)).toHaveText('2')
  await page.getByRole('button', { name: 'Thanh toán', exact: true }).click()
  await expect(page.locator('.ins-log')).toContainText('275.000')
  state.failed = ''
  await page.locator('.ins-alert button').click()
  await expect(page.locator('.ins-alert')).toHaveCount(0)
  await expect(page.locator('.ins-stock dd').nth(1)).toHaveText('3')
})

test('analytics fit mobile, tablet, desktop and English', async ({ page }) => {
  await analyticsApi(page)
  await signIn(page)
  await expect(page.locator('.ins-plot svg.recharts-surface')).toHaveCount(4)
  for (const width of [1440, 1200, 1024, 768, 390, 375, 320]) {
    await page.setViewportSize({ width, height: 950 })
    await preview(page, width.toString())
  }
  await page.locator('.admin-header [lang=en]').click()
  await expect(page.locator('.ins-metric').first()).toContainText('Total revenue')
  await page.locator('.ins-period select').selectOption('custom')
  await preview(page, 'english-mobile')
  await expect(page.locator('.insights')).not.toContainText('insights.')
})
