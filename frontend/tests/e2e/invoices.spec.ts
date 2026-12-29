import { expect, test, type Page } from './browser'
import { adminApi, signIn } from './adminApi'

const id = 'fcba1256-09dd-4474-98d6-4dd6cebfde98'
const url = '/admin/invoices/' + id

async function billingApi(page: Page, role: 'ADMIN' | 'RECEPTIONIST' = 'ADMIN') {
  await adminApi(page, role)
  await page.clock.setFixedTime(new Date('2026-11-02T09:00:00+07:00'))
  const booking = {
    id, customer: 1, room_id: 7, created: '2026-10-05T12:30:00Z', arrival: '2026-11-02',
    departure: '2026-11-04', rev: 2, rate: 500000, total: 1000000, state: 'CONFIRMED',
  }
  const invoice = {
    booking_id: id, customer: 1, rev: 1, room_total: 1000000, extras: 0, total: 1000000,
    state: 'DEPOSIT_PAID', deposit_status: 'PAID', deposit_paid: 250000, balance_due: 750000, overpayment: 0,
    items: [] as { id: string; booking_id: string; label: string; amount: number }[],
  }
  const fixture = {
    booking, invoice, status: 200, writes: [] as string[], count: 1,
    contacts: [{ id: 1, full_name: 'Nguyễn Hải An', phone: '0900 000 001' }],
    contactStatus: 200, contactBatches: [] as string[][],
  }
  await page.route(u => /^\/api\/(invoices|bookings|rooms\/7|payments)\b/u.test(u.pathname), async route => {
    const req = route.request()
    expect(req.headers().authorization).toMatch(/^Bearer test-access-/u)
    const path = new URL(req.url()).pathname
    const send = (data: unknown, status = 200) => route.fulfill({ status, json: { success: status < 300, data } })
    if (path === '/api/rooms/7') return send({
      id: 7, roomNumber: 'B120', floor: 1, roomTypeId: 1, roomType: 'Suite', status: 'ACTIVE',
      pricePerNight: 670000, capacity: 2, createdAt: '', updatedAt: '',
    })
    if (path === '/api/bookings/desk-stays') return send([])
    if (path === '/api/bookings') {
      return send(Array.from({ length: fixture.count }, (_, i) => ({
        ...booking, id: id.slice(0, -2) + String(98 - i), state: i === 0 ? booking.state : 'CHECKED_OUT',
      })))
    }
    if (path === '/api/bookings/guest-contacts') {
      expect(req.method()).toBe('GET')
      const ids = new URL(req.url()).searchParams.get('ids')!.split(',')
      fixture.contactBatches.push(ids)
      return send(fixture.contacts, fixture.contactStatus)
    }
    if (path === '/api/bookings/' + id) return send(booking)
    if (path.includes('/' + id + '/payments')) {
      if (path.endsWith('/cash')) {
        expect(req.headers()['idempotency-key']).toBeTruthy()
        expect(req.postDataJSON()).toEqual({ tendered: 1000000, expected: invoice.balance_due })
        fixture.writes.push(path)
        Object.assign(invoice, { balance_due: 0, netPaid: invoice.total })
      }
      return send({ total: invoice.total, deposit: invoice.deposit_paid, extras: invoice.extras,
        netPaid: invoice.total - invoice.balance_due, due: invoice.balance_due, history: [],
        frozen: false, review: false, refunded: 0 })
    }
    if (req.method() === 'GET' && path.startsWith('/api/invoices/booking/')) {
      const key = path.split('/').at(-1)
      return send(key === id ? invoice : { ...invoice, booking_id: key, state: 'SETTLED',
        deposit_paid: invoice.total, balance_due: 0 }, fixture.status)
    }
    expect(req.method()).toBe('POST')
    fixture.writes.push(path)
    if (path === '/api/invoices/booking/' + id + '/items') {
      expect(req.headers()['idempotency-key']).toBeTruthy()
      expect(req.postDataJSON()).toEqual({ label: 'Giặt ủi', amount: 45000 })
      invoice.items.push({ id: 'item-1', booking_id: id, ...req.postDataJSON() })
      Object.assign(invoice, { total: 1045000, extras: 45000, balance_due: 795000 })
      return send(null, 201)
    }
    if (path === '/api/bookings/' + id + '/check-in') {
      booking.state = 'CHECKED_IN'
      return send(null)
    }
    expect(path).toBe('/api/bookings/' + id + '/check-out')
    booking.state = 'CHECKED_OUT'
    return send(null)
  })
  return fixture
}

async function servicesApi(page: Page, initialCount = 2) {
  const api = await billingApi(page, 'RECEPTIONIST')
  api.booking.state = 'CHECKED_IN'
  const itemId = '6b531026-29f6-47eb-a46f-42ee93f51415'
  const keys = new Set<string>()
  const base = '/api/invoices/booking/' + id + '/items'
  const state = { quantity: 0, conflict: false, keys, api }
  await page.route('**' + base + '**', route => {
    const request = route.request()
    const key = request.headers()['idempotency-key']
    expect(key).toBeTruthy()
    expect(keys.has(key)).toBe(false)
    keys.add(key)
    expect(request.headers().authorization).toMatch(/^Bearer test-access-/u)
    const body = request.postDataJSON()
    if (request.method() === 'POST') {
      expect(body).toEqual({ label: 'Nước suối', amount: 10000, quantity: initialCount === 1 ? undefined : initialCount })
      state.quantity += body.quantity ?? 1
    } else {
      expect(request.method()).toBe('PUT')
      expect(new URL(request.url()).pathname).toBe(base + '/' + itemId)
      expect(body).toEqual({ quantity: expect.any(Number), expectedQuantity: state.quantity })
      if (state.conflict) return route.fulfill({ status: 409 })
      state.quantity = body.quantity
    }
    const extras = state.quantity * 10000
    Object.assign(api.invoice, { extras, total: 1000000 + extras, balance_due: 750000 + extras,
      items: state.quantity ? [{ id: itemId, booking_id: id, label: 'Nước suối',
        unit_price: 10000, amount: extras, quantity: state.quantity }] : [],
    })
    return route.fulfill({ json: { success: true, data: null } })
  })
  return state
}

async function fits(page: Page, name: string) {
  await page.evaluate(() => document.fonts.ready.then(() => true))
  // AdminLayout swaps the sidebar for a drawer after the viewport change event.
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth))
    .toBeLessThanOrEqual(0)
  if (process.env.ADMIN_PREVIEWS) {
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
    await page.screenshot({ path: 'test-results/' + name + '.png', fullPage: true })
  }
}

test('frozen invoice waits for checkout recovery without asking for payment again', async ({ page }) => {
  const api = await billingApi(page, 'RECEPTIONIST')
  api.booking.state = 'CHECKED_IN'
  Object.assign(api.invoice, { frozen: true, balance_due: 0, netPaid: api.invoice.total })
  await signIn(page, url)
  await expect(page.getByText(/Hóa đơn đã khóa/u)).toBeVisible()
  for (const name of ['Thanh toán', 'Trả phòng', 'Thêm dịch vụ']) {
    await expect(page.getByRole('button', { name, exact: true })).toHaveCount(0)
  }
  api.booking.state = 'CHECKED_OUT'
  api.invoice.state = 'SETTLED'
  await page.getByRole('button', { name: 'Làm mới' }).click()
  await expect(page.locator('.bill-tag')).toHaveText('Đã tất toán')
  await expect(page.getByText(/Hóa đơn đã khóa/u)).toHaveCount(0)
  expect(api.writes).toHaveLength(0)
})

test('bookings link, charge once, print and confirmed check-out while Billing catches up', async ({ page }) => {
  const api = await billingApi(page)
  await signIn(page, '/admin/bookings')
  await expect(page.locator('.bill-table .bill-guest')).toContainText('Nguyễn Hải An')
  await page.getByRole('link', { name: 'Xem hóa đơn' }).click()
  await expect(page.locator('.bill-paper')).toContainText('person1@example.test')
  await expect(page.locator('.bill-stay')).toContainText('B120')
  await expect(page.locator('.bill-stay')).toContainText('2 đêm')
  await expect(page.locator('.bill-items')).toContainText('500.000')
  await expect(page.locator('.bill-totals')).toContainText('250.000')
  await expect(page.locator('.bill-totals')).toContainText('750.000')
  await page.getByRole('button', { name: 'Thêm dịch vụ' }).click()
  const submit = page.getByRole('button', { name: 'Xác nhận thêm phí' })
  await page.locator('[name=label]').fill('  ')
  await page.locator('[name=amount]').fill('100000001')
  await submit.click()
  await expect(page.locator('.bill-form [role=alert]')).toHaveCount(2)
  expect(api.writes).toHaveLength(0)
  await page.locator('[name=label]').fill(' Giặt ủi ')
  await page.locator('[name=amount]').fill('45000')
  await submit.evaluate(el => { (el as HTMLButtonElement).click(); (el as HTMLButtonElement).click() })
  await expect(page.locator('.admin-success')).toBeVisible()
  await expect(page.locator('.bill-items')).toContainText('Giặt ủi')
  await expect(page.locator('.bill-totals')).toContainText('795.000')
  expect(api.writes).toHaveLength(1)
  await fits(page, 'bill-detail')
  await page.setViewportSize({ width: 375, height: 812 })
  await fits(page, 'bill-mobile')
  await page.emulateMedia({ media: 'print' })
  await expect(page.locator('.admin-header')).toBeHidden()
  await expect(page.locator('.bill-tools').first()).toBeHidden()
  await expect(page.locator('.bill-paper')).toBeVisible()
  await expect(page.locator('.bill-paper .bill-guest')).toContainText('Nguyễn Hải An')
  await expect(page.locator('.bill-paper .bill-guest')).toContainText('0900 000 001')
  await page.emulateMedia({ media: 'screen' })
  await page.getByRole('button', { name: 'Nhận phòng', exact: true }).click()
  await page.getByRole('button', { name: 'Xác nhận nhận phòng' }).click()
  const checkout = page.getByRole('button', { name: 'Trả phòng', exact: true })
  await expect(checkout).toBeDisabled()
  await page.getByRole('button', { name: 'Thanh toán', exact: true }).click()
  await page.getByLabel('Khách đưa (VNĐ)').fill('1000000')
  await expect(page.locator('.settlement')).toContainText('205.000')
  await page.getByRole('button', { name: 'Ghi nhận tiền mặt' }).click()
  expect(api.writes).toHaveLength(2)
  await expect(page.getByRole('dialog', { name: 'Xác nhận thu tiền mặt' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Đã nhận tiền' })).toBeInViewport({ ratio: 1 })
  await page.getByRole('button', { name: 'Đã nhận tiền' }).click()
  await expect(page.locator('.settlement')).toContainText('Đã thanh toán đủ')
  await page.keyboard.press('Escape')
  await checkout.click()
  await page.getByRole('button', { name: 'Xác nhận trả phòng' }).click()
  await expect(page.locator('.bill-sync')).toBeVisible()
  api.invoice.state = 'SETTLED'
  await page.getByRole('button', { name: 'Làm mới' }).click()
  await expect(page.locator('.bill-paper')).toContainText('1.045.000')
  await expect(page.locator('.bill-tag')).toHaveText('Đã tất toán')
  await expect(page.getByRole('button', { name: 'Thêm dịch vụ' })).toHaveCount(0)
  expect(api.writes).toHaveLength(4)
})

test('list filters across pages, shows settled and unpaid amounts, fits mobile', async ({ page }) => {
  const api = await billingApi(page)
  api.count = 11
  await signIn(page, '/admin/invoices')
  await expect(page.locator('.bill-table tbody tr')).toHaveCount(10)
  await expect(page.locator('.bill-table .bill-guest').first()).toContainText('Nguyễn Hải An')
  expect(api.contactBatches).toHaveLength(1)
  expect(api.contactBatches[0]).toHaveLength(10)
  await expect(page.locator('.bill-table')).toContainText('Đã tất toán')
  await expect(page.locator('.bill-table')).toContainText('B120')
  await fits(page, 'bill-list')
  await page.locator('.ant-pagination-item-2').click()
  await expect(page.locator('.bill-table tbody tr')).toHaveCount(1)
  await page.locator('.bill-filter select').selectOption('DEPOSIT_PAID')
  await expect(page.locator('.bill-code')).toHaveText(id)
  await page.locator('.bill-filter input').fill('not-found')
  await expect(page.locator('.admin-empty')).toBeVisible()
  await page.locator('.bill-filter input').fill(id)
  await expect(page.locator('.bill-code')).toHaveText(id)
  await page.setViewportSize({ width: 375, height: 812 })
  await fits(page, 'bill-list-mobile')
  api.booking.state = 'PENDING'
  Object.assign(api.invoice, { state: 'AWAITING_DEPOSIT', deposit_status: 'WAITING', deposit_paid: 0, balance_due: 1000000 })
  await page.locator('.bill-open').click()
  await expect(page.locator('.bill-tag')).toHaveText('Chờ đặt cọc')
  await expect(page.locator('.bill-totals > div').last()).toContainText('1.000.000')
  await expect(page.getByRole('button', { name: 'Thêm dịch vụ' })).toHaveCount(0)
  expect(api.writes).toHaveLength(0)
})

test('invoice 404, failure, review and refund are distinct and redirects never credit money', async ({ page }) => {
  const api = await billingApi(page)
  api.status = 404
  await signIn(page, url + '?status=PAID')
  await expect(page.locator('.bill-sync')).toBeVisible()
  api.status = 503
  await page.getByRole('button', { name: 'Làm mới' }).click()
  await expect(page.locator('.admin-error')).toBeVisible()
  api.status = 200
  api.booking.state = 'CANCELLED'
  Object.assign(api.invoice, { state: 'REFUND_PENDING', deposit_status: 'REVIEW', deposit_paid: 0, balance_due: 0 })
  await page.locator('.admin-error button').click()
  await expect(page.locator('.bill-tag')).toHaveText('Chờ hoàn tiền')
  await expect(page.locator('.bill-memo')).toContainText('đối soát')
  await expect(page.locator('.bill-paper')).not.toContainText('250.000')
  await expect(page.getByRole('button', { name: 'Thêm dịch vụ' })).toHaveCount(0)
  expect(api.writes).toHaveLength(0)
})

test('legacy invoice looks up the deposit by booking and never guesses a missing balance', async ({ page }) => {
  const api = await billingApi(page)
  Object.assign(api.invoice, { deposit_status: undefined, deposit_paid: undefined, balance_due: undefined })
  await page.route('**/api/payments/bookings/' + id, route => {
    expect(route.request().method()).toBe('GET')
    expect(route.request().headers().authorization).toMatch(/^Bearer test-access-/u)
    return route.fulfill({ json: { success: true, data: {
      bookingId: id, amount: 170000, orderCode: 101, status: 'PAID', expiresAt: 1900000000,
    } } })
  })
  await signIn(page, url)
  await expect(page.locator('.bill-totals')).toContainText('170.000')
  await expect(page.locator('.bill-totals > div').last()).toContainText('—')
  await expect(page.locator('.bill-memo')).toContainText('Chưa có số dư')
})

test('a paid deposit cannot confirm a pending booking or authorize a charge while events are in flight', async ({ page }) => {
  const api = await billingApi(page)
  api.booking.state = 'PENDING'
  await signIn(page, url)
  await expect(page.locator('.bill-sync')).toContainText('Đã nhận cọc qua payOS')
  await expect(page.getByRole('button', { name: 'Nhận phòng', exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Thêm dịch vụ' })).toHaveCount(0)
  api.booking.state = 'CONFIRMED'
  await expect(page.locator('.bill-paper')).toBeVisible({ timeout: 9000 })
  await expect(page.getByRole('button', { name: 'Nhận phòng', exact: true })).toBeVisible()
  api.booking.state = 'CHECKED_OUT'
  Object.assign(api.invoice, { state: 'REFUND_PENDING', deposit_paid: 1100000, balance_due: 0, overpayment: 100000 })
  await page.getByRole('button', { name: 'Làm mới' }).click()
  await expect(page.locator('.bill-excess')).toContainText('100.000')
  await expect(page.locator('.bill-totals > div').last().locator('.bill-money')).toHaveText('0 ₫')
  await expect(page.getByRole('button', { name: 'Thêm dịch vụ' })).toHaveCount(0)
  expect(api.writes).toHaveLength(0)
})

test('ambiguous service charge failure prevents blind resubmission', async ({ page }) => {
  await billingApi(page)
  let calls = 0
  await page.route('**/api/invoices/booking/' + id + '/items', route => {
    calls++
    return route.fulfill({ status: 502 })
  })
  await signIn(page, url)
  await page.getByRole('button', { name: 'Thêm dịch vụ' }).click()
  await page.locator('[name=label]').fill('Laundry')
  await page.locator('[name=amount]').fill('10000')
  // The amount preview changes the height of the centered dialog. Wait for that render
  // and assert that the isolated POST actually returned before inspecting the error.
  await expect(page.locator('.bill-form .bill-money')).toHaveText('10.000 ₫')
  const submit = page.getByRole('button', { name: 'Xác nhận thêm phí' })
  const response = page.waitForResponse(r => r.request().method() === 'POST'
    && new URL(r.url()).pathname === '/api/invoices/booking/' + id + '/items')
  await submit.press('Enter')
  expect((await response).status()).toBe(502)
  await expect(page.locator('.bill-form [role=alert]')).toContainText('tránh ghi trùng')
  await expect(submit).toBeDisabled()
  expect(calls).toBe(1)
})

for (const role of ['CUSTOMER'] as const) {
  test(role + ' cannot access the admin invoice UI', async ({ page }) => {
    const api = await adminApi(page, role)
    await signIn(page)
    await page.waitForURL(role === 'CUSTOMER' ? '**/' : '**/receptionist')
    await page.goto(url)
    await expect(page).toHaveURL(/\/403$/u)
    expect(api.calls.some(u => u.pathname.startsWith('/api/invoices') && u.pathname !== '/api/invoices/refunds')).toBe(false)
  })
}

test('receptionist can view final QR and cancellation without crediting a redirect', async ({ page }) => {
  const api = await billingApi(page, 'RECEPTIONIST')
  api.booking.state = 'CHECKED_IN'
  await page.route('**/api/invoices/booking/*/payments/payos', route => route.fulfill({ json: {
    success: true, data: { total: 1000000, deposit: 250000, extras: 0, netPaid: 250000,
      refunded: 0, due: 750000, review: false, frozen: false, history: [],
      pending: { code: 123, expiresAt: Date.parse('2026-11-02T09:15:00+07:00') / 1000, qr: 'MOCK', url: 'https://pay.payos.vn/web/mock' } },
  } }))
  await signIn(page, url)
  await expect(page.locator('.bill-paper .bill-guest')).toContainText('Nguyễn Hải An')
  await expect(page.locator('.bill-paper .bill-guest')).toContainText('0900 000 001')
  await expect(page.locator('.bill-paper .bill-guest')).not.toContainText('@')
  await page.getByRole('button', { name: 'Thanh toán', exact: true }).click()
  await page.getByText('QR payOS', { exact: true }).click()
  await page.getByRole('button', { name: 'Tạo QR payOS' }).click()
  await expect(page.locator('.settlement canvas')).toBeVisible()
  await page.getByRole('button', { name: 'Kiểm tra lại trạng thái' }).click()
  await expect(page.locator('.settlement canvas')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Trả phòng', exact: true })).toBeDisabled()
})

test('a contact outage, missing profile or wrong guest never hides invoice totals or shows another guest', async ({ page }) => {
  const api = await billingApi(page, 'RECEPTIONIST')
  api.contactStatus = 503
  await signIn(page, url)
  const guest = page.locator('.bill-paper .bill-guest')
  await expect(guest).toContainText('Chưa tải được hồ sơ khách')
  await expect(guest).toContainText('Mã khách #1')
  await expect(page.locator('.bill-totals')).toContainText('750.000')
  const refresh = page.getByRole('button', { name: 'Làm mới' })
  api.contactStatus = 404
  await refresh.click()
  await expect(guest).toContainText('Không tìm thấy API hồ sơ khách')
  await expect(guest).not.toContainText('Chưa có tên và số điện thoại')
  api.contactStatus = 200
  api.contacts = []
  await refresh.click()
  await expect(guest).toContainText('Chưa có tên và số điện thoại')
  api.contacts = [{ id: 2, full_name: 'Other guest', phone: '0900 000 002' }]
  await refresh.click()
  await expect(guest).toContainText('Chưa tải được hồ sơ khách')
  await expect(guest).not.toContainText('Other guest')
  api.contacts = [{ id: 1, full_name: 'Nguyễn Hải An', phone: '0900 000 001' }]
  await refresh.click()
  await expect(guest).toContainText('Nguyễn Hải An')
  await expect(guest).toContainText('0900 000 001')
  expect(api.contactBatches.every(ids => ids.length === 1 && ids[0] === id)).toBe(true)
  expect(api.writes).toHaveLength(0)
})

test('payOS returns to the same receptionist tab and waits for the authenticated invoice', async ({ page, baseURL }) => {
  const api = await billingApi(page, 'RECEPTIONIST')
  api.booking.state = 'CHECKED_IN'
  await page.route('**/api/invoices/booking/*/payments/payos', route => {
    Object.assign(api.invoice, { pendingPayment: true })
    return route.fulfill({ json: { success: true, data: {
      total: 1000000, deposit: 250000, extras: 0, netPaid: 250000, refunded: 0, due: 750000,
      review: false, frozen: false, history: [], pending: {
        code: 323, expiresAt: Date.parse('2026-11-02T09:15:00+07:00') / 1000,
        qr: 'MOCK', url: 'https://pay.payos.vn/web/desk-test',
      },
    } } })
  })
  await page.route('**/api/invoices/booking/*/payments/status', route => route.fulfill({
    json: { success: true, data: {
      total: 1000000, deposit: 250000, extras: 0, netPaid: 250000, refunded: 0, due: 750000,
      review: false, frozen: false, history: [], pending: { code: 323, expiresAt: 1800000000 },
    } },
  }))
  let redirects = 0
  await page.route('https://pay.payos.vn/**', route => {
    expect(route.request().headers().authorization).toBeUndefined()
    redirects++
    return route.fulfill({ contentType: 'text/html', body: '<script>location.replace('
      + JSON.stringify(baseURL + url + '?status=PAID&code=00&orderCode=323') + ')</script>' })
  })
  await signIn(page, url)
  await page.getByRole('button', { name: 'Thanh toán', exact: true }).click()
  await page.getByText('QR payOS', { exact: true }).click()
  await page.getByRole('button', { name: 'Tạo QR payOS' }).click()
  const link = page.getByRole('link', { name: 'Mở trang thanh toán payOS' })
  await expect(link).toHaveAttribute('target', '_self')
  await link.click()
  await expect.poll(() => redirects).toBe(1)
  await expect(page).toHaveURL(baseURL + url)
  await expect(page.locator('.bill-memo')).toContainText('Đang chờ payOS')
  expect(page.context().pages()).toHaveLength(1)
  const checkout = page.getByRole('button', { name: 'Trả phòng', exact: true })
  await expect(checkout).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Thêm dịch vụ' })).toHaveCount(0)
  Object.assign(api.invoice, { pendingPayment: false, netPaid: 1000000, balance_due: 0 })
  await expect(checkout).toBeEnabled({ timeout: 12000 })
  await expect(page.locator('.bill-tag')).toHaveText('Đã thu đủ')
  expect(api.writes).toHaveLength(0)
})

test('service picker, quantity controls, conflicts and confirmed removal update a single invoice', async ({ page }) => {
  const state = await servicesApi(page)
  await signIn(page, url)
  const add = page.getByRole('button', { name: 'Thêm dịch vụ', exact: true })
  await add.click()
  const form = page.locator('.bill-form')
  await expect(form.locator('.charge-options button')).toHaveCount(6)
  await form.getByRole('button', { name: /Nước suối/u }).click()
  await expect(form.locator('[name=label]')).toHaveValue('Nước suối')
  await expect(form.locator('[name=amount]')).toHaveValue('10000')
  await form.getByRole('button', { name: 'Tăng số lượng Nước suối' }).click()
  await expect(form.locator('.charge-preview')).toContainText('20.000')
  await page.setViewportSize({ width: 375, height: 812 })
  await fits(page, 'add-services-mobile')
  await form.getByRole('button', { name: 'Xác nhận thêm phí' }).click()
  const items = page.locator('.bill-items')
  const count = items.locator('.charge-stepper strong')
  await expect(count).toHaveText('2')
  await expect(page.locator('.bill-totals')).toContainText('770.000')
  const plus = items.getByRole('button', { name: 'Tăng số lượng Nước suối' })
  const minus = items.getByRole('button', { name: 'Giảm số lượng Nước suối' })
  await plus.evaluate(el => { (el as HTMLButtonElement).click(); (el as HTMLButtonElement).click() })
  await expect(count).toHaveText('3')
  await expect(page.locator('.bill-totals')).toContainText('780.000')
  await expect(items).toContainText('30.000')
  await fits(page, 'invoice-services-mobile')
  await page.reload()
  await expect(count).toHaveText('3')
  await items.getByRole('button', { name: 'Xóa Nước suối' }).click()
  await expect(page.getByRole('dialog')).toContainText('Tổng hóa đơn sẽ giảm 30.000')
  await page.getByRole('button', { name: 'Hủy', exact: true }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(state.quantity).toBe(3)
  await page.emulateMedia({ media: 'print' })
  await expect(plus).toBeHidden()
  await expect(items.locator('.charge-remove')).toBeHidden()
  await expect(count).toHaveText('3')
  await page.emulateMedia({ media: 'screen' })
  state.conflict = true
  await minus.click()
  await expect(page.locator('.charge-error')).toBeVisible()
  await expect(count).toHaveText('3')
  state.conflict = false
  await minus.click()
  await expect(count).toHaveText('2')
  await minus.click()
  await expect(count).toHaveText('1')
  await minus.click()
  await expect(page.getByText('Bỏ Nước suối khỏi hóa đơn?')).toBeVisible()
  expect(state.quantity).toBe(1)
  await page.getByRole('button', { name: 'Bỏ dịch vụ' }).click()
  await expect(items).toContainText('Chưa có dịch vụ phát sinh')
  await expect(page.locator('.bill-totals')).toContainText('750.000')
  expect(state.keys.size).toBe(6)
})

test('a cancelled payOS return releases the invoice only after Billing verifies cancellation', async ({ page }) => {
  const api = await billingApi(page, 'RECEPTIONIST')
  api.booking.state = 'CHECKED_IN'
  await signIn(page, url)
  await expect(page.locator('.bill-paper')).toBeVisible()
  Object.assign(api.invoice, { pendingPayment: true })
  let lookups = 0
  await page.route('**/api/invoices/booking/*/payments/status', route => {
    expect(route.request().headers().authorization).toMatch(/^Bearer test-access-/u)
    lookups++
    Object.assign(api.invoice, { pendingPayment: false })
    return route.fulfill({ json: { success: true, data: {
      total: 1000000, deposit: 250000, extras: 0, netPaid: 250000, refunded: 0, due: 750000,
      review: false, frozen: false, history: [],
    } } })
  })
  await page.goto(url + '?cancel=true&status=CANCELLED')
  await expect(page.getByRole('button', { name: 'Thêm dịch vụ' })).toBeEnabled()
  await expect(page.locator('.bill-tag')).toHaveText('Đã nhận cọc')
  await expect(page.locator('.bill-totals')).toContainText('750.000')
  await expect(page.getByRole('button', { name: 'Trả phòng', exact: true })).toBeDisabled()
  expect(lookups).toBe(1)
  expect(api.writes).toHaveLength(0)
})

test('the receptionist can delete one bottle of water directly on the invoice', async ({ page }) => {
  const state = await servicesApi(page, 1)
  await signIn(page, url)
  await page.getByRole('button', { name: 'Thêm dịch vụ', exact: true }).click()
  const form = page.locator('.bill-form')
  await form.getByRole('button', { name: /Nước suối/u }).click()
  await form.getByRole('button', { name: 'Xác nhận thêm phí' }).click()
  const items = page.locator('.bill-items')
  await expect(items.locator('.charge-stepper strong')).toHaveText('1')
  await expect(page.locator('.bill-totals')).toContainText('760.000')
  const remove = items.getByRole('button', { name: 'Xóa Nước suối' })
  await remove.click()
  const confirm = page.getByRole('dialog')
  await expect(confirm).toContainText('Tổng hóa đơn sẽ giảm 10.000')
  expect(state.keys.size).toBe(1)
  await confirm.getByRole('button', { name: 'Bỏ dịch vụ' }).click()
  await expect(items).not.toContainText('Nước suối')
  await expect(page.locator('.bill-totals')).toContainText('750.000')
  await page.reload()
  await expect(items).toContainText('Chưa có dịch vụ phát sinh')
  expect(state.keys.size).toBe(2)
})

test('removal explains a collected balance and respects a pending payment', async ({ page }) => {
  const state = await servicesApi(page)
  Object.assign(state.api.invoice, { extras: 20000, total: 1020000, balance_due: 10000, netPaid: 1010000,
    items: [{ id: '6b531026-29f6-47eb-a46f-42ee93f51415', booking_id: id, label: 'Nước suối',
      unit_price: 10000, amount: 20000, quantity: 2 }] })
  await signIn(page, url)
  const items = page.locator('.bill-items')
  await expect(items.getByRole('button', { name: 'Xóa Nước suối' })).toBeDisabled()
  await expect(items.getByRole('button', { name: 'Giảm số lượng Nước suối' })).toBeEnabled()
  await expect(items).toContainText('thấp hơn số tiền đã thu')
  Object.assign(state.api.invoice, { pendingPayment: true })
  await page.getByRole('button', { name: 'Làm mới' }).click()
  await expect(items.locator('button')).toHaveCount(0)
  expect(state.keys.size).toBe(0)
})

for (const viewport of [{ width: 1280, height: 720 }, { width: 375, height: 680 }]) {
  test('receptionist sees the cash confirmation on screen and submits once at ' + viewport.width, async ({ page }) => {
    await page.setViewportSize(viewport)
    const api = await billingApi(page, 'RECEPTIONIST')
    api.booking.state = 'CHECKED_IN'
    await signIn(page, url)
    await page.getByRole('button', { name: 'Thanh toán', exact: true }).click()
    const input = page.getByLabel('Khách đưa (VNĐ)')
    const record = page.getByRole('button', { name: 'Ghi nhận tiền mặt' })
    await input.fill('749999')
    await expect(record).toBeDisabled()
    await input.fill('750000')
    await record.click()
    const confirm = page.getByRole('dialog', { name: 'Xác nhận thu tiền mặt' })
    await expect(confirm).toContainText('Tiền thừa trả khách0 ₫')
    await confirm.getByRole('button', { name: 'Quay lại' }).click()
    await expect(input).toHaveValue('750000')
    await input.fill('1000000')
    await record.click()
    await expect(confirm).toContainText('Khách đưa1.000.000')
    await expect(confirm).toContainText('Thực thu750.000')
    await expect(confirm).toContainText('Tiền thừa trả khách250.000')
    const accept = confirm.getByRole('button', { name: 'Đã nhận tiền' })
    // A floating prompt can exist in the DOM while it is far outside the viewport.
    await expect(accept).toBeInViewport({ ratio: 1 })
    expect(api.writes).toHaveLength(0)
    await accept.evaluate(el => { (el as HTMLButtonElement).click(); (el as HTMLButtonElement).click() })
    await expect(page.locator('.settlement')).toContainText('Đã thanh toán đủ')
    await page.getByRole('button', { name: 'Về hóa đơn' }).click()
    await expect(page.getByRole('button', { name: 'Trả phòng', exact: true })).toBeEnabled()
    expect(api.writes).toEqual(['/api/invoices/booking/' + id + '/payments/cash'])
  })
}

test('uncertain cash response requires a status check before a new attempt', async ({ page }) => {
  const api = await billingApi(page, 'RECEPTIONIST')
  api.booking.state = 'CHECKED_IN'
  let attempts = 0
  await page.route('**/api/invoices/booking/*/payments/cash', route => {
    attempts++
    return route.fulfill({ status: 503 })
  })
  await signIn(page, url)
  await page.getByRole('button', { name: 'Thanh toán', exact: true }).click()
  await page.getByLabel('Khách đưa (VNĐ)').fill('1000000')
  await page.getByRole('button', { name: 'Ghi nhận tiền mặt' }).click()
  await page.getByRole('button', { name: 'Đã nhận tiền' }).click()
  await expect(page.locator('.settlement [role=alert]')).toContainText('Không thu lại tiền')
  await expect(page.getByRole('button', { name: 'Ghi nhận tiền mặt' })).toHaveCount(0)
  Object.assign(api.invoice, { balance_due: 0, netPaid: api.invoice.total })
  await page.getByRole('button', { name: 'Kiểm tra lại trạng thái' }).click()
  await expect(page.locator('.settlement')).toContainText('Đã thanh toán đủ')
  expect(attempts).toBe(1)
})

async function reviewApi(page: Page, submitted = false) {
  await billingApi(page)
  const one = { bookingId: id, caseId: 'DEPOSIT', category: 'DEPOSIT', orderCode: 456789012345678,
    reference: 'FT2026018100', amount: 300000, expected: 300000, currency: 'VND',
    observed: '2026-11-02T10:00:00Z', eligible: true }
  const rows = [
    one,
    { ...one, orderCode: 1000000000000001, category: 'FINAL', caseId: 'REVIEW-42', amount: 700000,
      expected: 700000, reference: 'FT2026018101', bookingId: id.slice(0,-1) + '7' },
    { ...one, orderCode: 456789012345679, category: 'DEPOSIT_LINK', caseId: 'LINK-456789012345679',
      eligible: false, reference: null, bookingId: id.slice(0,-1) + '6' },
  ]
  const history: unknown[] = []
  await page.route('**/api/invoices/reconciliation**', route => {
    const req = route.request()
    expect(req.headers().authorization).toMatch(/^Bearer test-access-/u)
    const path = new URL(req.url()).pathname
    const send = (data: unknown) => route.fulfill({ json: { success: true, data } })
    if (path.endsWith('/reconciliation')) return send({ cases: rows, history, submissions: submitted ? [{ bookingId:id, handler:null }] : [] })
    const row = rows.find(v => path.includes(v.bookingId + '/' + v.caseId + '/'))!
    if (path.endsWith('/payos')) return send({ status: 'PAID', received: row.amount, referenceMatched: row.eligible })
    expect(req.method()).toBe('POST')
    expect(req.headers()['idempotency-key']).toBeTruthy()
    expect(path.endsWith('/resolve')).toBeTruthy()
    const body = req.postDataJSON()
    expect(body.expectedAmount).toBe(String(row.amount))
    const entry = { ...row, ...body, recordedAt: '2026-11-02T12:00:00Z', staffId: 2 }
    rows.splice(rows.indexOf(row), 1)
    history.push(entry)
    return send(entry)
  })
  return history
}

test('admin verifies a QR and records a single refund only with proof', async ({ page }) => {
  const history = await reviewApi(page)
  await signIn(page, '/admin/reconciliation')
  const card = page.locator('.recon-card').first()
  await expect(card).toContainText('Hoàn cọc')
  await card.getByRole('button', { name: 'Kiểm tra payOS' }).click()
  await expect(card).toContainText('Khớp tham chiếu gốc')
  await card.getByRole('button', { name: 'Ghi nhận đã hoàn' }).click()
  const modal = page.getByRole('dialog')
  const submit = modal.getByRole('button', { name: 'Ghi nhận đã hoàn' })
  await modal.getByLabel('Ghi chú xử lý').fill('Khách hủy trước khi đến')
  await modal.getByText(/Tôi đã hoàn đủ số tiền/u).click()
  await expect(modal.getByRole('checkbox')).toBeChecked()
  await expect(submit).toBeDisabled()
  await modal.getByLabel('Mã chứng từ hoàn tiền').fill('CT-0089')
  await submit.click()
  await expect(page.locator('.recon-record')).toContainText('CT-0089')
  expect(history).toMatchObject([{ decision: 'REFUND', proof: 'CT-0089', method: 'BANK_TRANSFER' }])
  await page.setViewportSize({ width: 360, height: 800 })
  await page.getByRole('button', { name: /Chờ đối soát/u }).click()
  await card.getByRole('button', { name: 'Kiểm tra payOS' }).click()
  await expect(card).toContainText('Không thu thêm')
  await expect(card.getByRole('button')).toHaveCount(1)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
})

test('debt checkout confirms amount and reason, then exposes collection only to admin', async ({ page }) => {
  const { booking, invoice } = await billingApi(page)
  booking.state = 'CHECKED_IN'
  await page.route('**/api/bookings/' + id + '/check-out-debt', route => {
    expect(route.request().headers().authorization).toMatch(/^Bearer test-access-/u)
    expect(route.request().headers()['idempotency-key']).toBeTruthy()
    expect(route.request().postDataJSON()).toEqual({ reason: 'Chờ ngân hàng', expected: '750000' })
    booking.state = 'CHECKED_OUT'
    Object.assign(invoice, { state: 'BALANCE_DUE', frozen: true })
    return route.fulfill({ json: { success: true, data: null } })
  })
  await signIn(page,url)
  await page.getByRole('button', { name: 'Trả phòng và ghi nợ' }).click()
  const dialog = page.getByRole('dialog')
  const submit = dialog.getByRole('button', { name: 'Trả phòng và ghi nợ' })
  await expect(submit).toBeDisabled()
  await expect(dialog).toContainText('750.000')
  await dialog.getByRole('textbox').fill('Chờ ngân hàng')
  await dialog.getByText(/Tôi xác nhận trả phòng/u).click()
  await expect(dialog.getByRole('checkbox')).toBeChecked()
  await submit.click()
  await expect(page.getByRole('button', { name: 'Thanh toán công nợ' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Trả phòng và ghi nợ' })).toHaveCount(0)
})

test('admin filters receivables by guest and opens the correct invoice', async ({ page }) => {
  const { booking, invoice } = await billingApi(page)
  booking.state = 'CHECKED_OUT'
  invoice.state = 'BALANCE_DUE'
  await page.route('**/api/invoices/reconciliation', route => route.fulfill({ json: { success: true, data: {
    debts: [{ bookingId: id, customer: 1, room: 7, total: 1000000, paid: 250000, due: 750000,
      reason: 'Chờ ngân hàng', staffId: 2, recordedAt: '2026-11-02T02:00:00Z', blocked: false }],
    activities: [], cases: [], history: [],
  } } }))
  await signIn(page, '/admin/reconciliation')
  await expect(page.locator('.recon-card')).toContainText('Nguyễn Hải An')
  await page.locator('.recon-search input').fill('hải an')
  await expect(page.locator('.recon-card')).toContainText('Chờ ngân hàng')
  await page.getByRole('link', { name: 'Thanh toán công nợ' }).click()
  await expect(page.getByRole('dialog')).toContainText('750.000')
  await page.getByRole('dialog').getByText('QR payOS').click()
  await page.getByRole('button', { name: 'Tạo QR payOS' }).click()
  await expect(page.getByRole('dialog')).toContainText('Xác nhận tạo QR')
})

test('stuck order refresh is authenticated, confirmed and keeps a mismatch blocked', async ({ page }) => {
  await billingApi(page)
  const orderCode = 2000000000000010
  let calls = 0
  await page.route('**/api/invoices/reconciliation**', route => {
    const req = route.request()
    expect(req.headers().authorization).toMatch(/^Bearer test-access-/u)
    if (req.method() === 'POST') {
      expect(req.url()).toContain('/' + id + '/orders/' + orderCode + '/refresh')
      calls++
      return route.fulfill({ status: 409 })
    }
    return route.fulfill({ json: { success: true, data: { history: [], cases: [
      { bookingId: id, orderCode, caseId: 'LINK-' + orderCode, category: 'FINAL_LINK',
        customer: 1, eligible: false, payable: false, amount: 750000, expected: 750000, issue: 'MISMATCH' },
    ] } } })
  })
  await signIn(page, '/admin/reconciliation')
  await page.getByRole('button', { name: 'Đối soát và mở khóa nếu an toàn' }).click()
  expect(calls).toBe(0)
  await page.getByRole('dialog').getByRole('button', { name: 'Đối soát và mở khóa nếu an toàn' }).click()
  await expect(page.locator('.recon-card')).toContainText('Chưa xác minh được đơn payOS')
  expect(calls).toBe(1)
})

test('desk has no debt checkout action', async ({ page }) => {
  const api = await billingApi(page, 'RECEPTIONIST')
  api.booking.state = 'CHECKED_IN'
  await signIn(page,url)
  await expect(page.getByRole('button', { name: 'Trả phòng', exact: true })).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Trả phòng và ghi nợ' })).toHaveCount(0)
})

test('admin can apply a late final payment only after checking the provider', async ({ page }) => {
  const history = await reviewApi(page)
  await signIn(page, '/admin/reconciliation')
  const card = page.locator('.recon-card').last()
  await expect(card).toContainText('Cuối kỳ', { ignoreCase: true })
  const apply = card.getByRole('button', { name: 'Ghi có hóa đơn' })
  await expect(apply).toHaveCount(0)
  await card.getByRole('button', { name: 'Kiểm tra payOS' }).click()
  await apply.click()
  const modal = page.getByRole('dialog')
  await modal.getByLabel('Ghi chú xử lý').fill('Khớp sao kê')
  await modal.getByText(/Tôi đã kiểm tra giao dịch/u).click()
  await expect(modal.getByRole('checkbox')).toBeChecked()
  await modal.getByRole('button', { name: 'Ghi có hóa đơn' }).click()
  await expect(page.locator('.recon-record')).toContainText('Đã ghi có hóa đơn')
  expect(history).toMatchObject([{ decision: 'APPLY', method: 'PAYOS', proof: null }])
})

test('reception can cancel before check-in but cannot open payment review', async ({ page }) => {
  const fixture = await billingApi(page, 'RECEPTIONIST')
  await page.route('**/api/bookings/' + id + '/cancel', route => {
    expect(route.request().postDataJSON()).toEqual({ expectedState: 'CONFIRMED', reason: 'Khách yêu cầu hủy' })
    fixture.booking.state = 'CANCELLED'
    Object.assign(fixture.invoice, { state: 'REFUND_PENDING', deposit_paid: 0, deposit_status: 'REVIEW', balance_due: 0 })
    return route.fulfill({ json: { success: true, data: null } })
  })
  await signIn(page, url)
  await page.getByRole('button', { name: 'Hủy đặt phòng' }).click()
  const modal = page.getByRole('dialog')
  await modal.getByRole('textbox').fill('Khách yêu cầu hủy')
  await modal.getByRole('button', { name: 'Xác nhận hủy' }).click()
  await expect(page.locator('.bill-paper')).toContainText('Chờ hoàn tiền')
  await expect(page.locator('a[href*="/admin/reconciliation"]')).toHaveCount(0)
  await page.goto('/admin/reconciliation')
  await expect(page).not.toHaveURL(/reconciliation/u)
  await expect(page.locator('.recon')).toHaveCount(0)
})


test('admin claims the recipient before seeing VietQR and records the same revision', async ({page}) => {
  const history = await reviewApi(page,true)
  const revision = '308e6f74-e29d-44cd-bfff-1b0671620001'
  await page.route('**/api/invoices/refunds/' + id + '/claim', route => route.fulfill({json:{
    success:true, data:{revision,amount:300000,account:{bank:'970436',number:'00123456789',holder:'TEST CUSTOMER'}},
  }}))
  await signIn(page,'/admin/reconciliation')
  await page.getByRole('button',{name:/Hoàn cọc cho khách/u}).click()
  await page.getByRole('button',{name:'Xem tài khoản'}).click()
  const modal = page.getByRole('dialog')
  await expect(modal).not.toContainText('00123456789')
  await modal.getByRole('button',{name:/Bắt đầu xử lý/u}).click()
  await expect(modal).toContainText('00123456789')
  await expect(modal.locator('.ant-qrcode')).toBeVisible()
  await modal.locator('input.ant-input').fill('TEST-REFUND-1')
  await modal.getByLabel('Ghi chú xử lý').fill('Đã kiểm tra')
  await modal.getByRole('checkbox').check()
  await modal.getByRole('button',{name:'Ghi nhận đã hoàn'}).click()
  await expect(modal).toHaveCount(0)
  expect(history).toHaveLength(1)
  expect(history[0]).toMatchObject({refundRevision:revision,expectedAmount:'300000'})
})
