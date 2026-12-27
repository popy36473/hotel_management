import { test, expect, type Page } from './browser'
import type { Role } from '../../src/types/auth'

const email = 'visitor@example.test'
const password = 'sample-only'
const routes = { CUSTOMER: '/', ADMIN: '/admin', RECEPTIONIST: '/receptionist' } as const
type Options = { expired?: boolean; offlineLogout?: boolean; role?: Role }

async function identity(page: Page, options: Options = {}) {
  const role = options.role ?? 'CUSTOMER'
  const user = { id: 8, email, role }
  const calls: string[] = []
  let version = 0
  await page.route('**/api/auth/**', async (route) => {
    const req = route.request()
    const path = new URL(req.url()).pathname.slice(10)
    calls.push(path)
    const body = req.postData() ? req.postDataJSON() : null
    const send = (status: number, data: unknown, message = '', errors: unknown = null) =>
      route.fulfill({ status, json: { data, status: status === 200 ? 'OK' : 'ERROR', success: status < 300, message, errors } })
    const bearer = req.headers().authorization
    const issue = () => {
      version++
      return send(200, { id: user.id, email, roles: [role], type: 'Bearer',
        accessToken: 'access-' + version, refreshToken: 'refresh-' + version })
    }
    if (['register', 'login', 'refresh'].includes(path)) {
      expect(bearer).toBeUndefined()
      expect(req.method()).toBe('POST')
      if (path === 'refresh') {
        expect(body).toEqual({ refreshToken: 'refresh-' + version })
        return options.expired ? send(401, null) : issue()
      }
      expect(Object.keys(body).sort()).toEqual(['email', 'password'])
      if (path === 'register') {
        if (body.email === 'used@example.test') return send(409, null, 'Email đã tồn tại')
        if (body.email === 'invalid@example.test') return send(400, null, '', { email: 'Email không đúng định dạng' })
        return send(201, { id: user.id })
      }
      if (body.password !== password) return send(401, null)
      return issue()
    }
    expect(bearer).toBe('Bearer access-' + version)
    if (path === 'me') {
      expect(req.method()).toBe('GET')
      return send(200, user)
    }
    if (path === 'logout') {
      expect(req.method()).toBe('POST')
      return options.offlineLogout ? send(503, null) : send(200, null)
    }
    expect(path).toBe('change-password')
    expect(req.method()).toBe('PUT')
    expect(Object.keys(body).sort()).toEqual(['newPassword', 'oldPassword'])
    if (body.oldPassword !== password) return send(400, null, 'Mật khẩu hiện tại không chính xác')
    return send(200, null)
  })
  return calls
}

async function signIn(page: Page, path = '/login') {
  await page.goto(path)
  await page.waitForURL('**/login')
  await page.locator('[name=email]').fill(email)
  await page.locator('[name=password]').fill(password)
  await page.locator('[name=password]').press('Enter')
}

async function fits(page: Page) {
  await page.evaluate(() => document.fonts.ready.then(() => true))
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
}

test.beforeEach(async ({ page }) => {
  await page.route('https://images.unsplash.com/**', (route) => route.abort())
  // Keep any extra dashboard reads away from the developer's Gateway and its auth session.
  await page.route(url => url.pathname.startsWith('/api/'), route => route.fulfill({ status: 503 }))
  page.on('pageerror', (error) => { throw error })
})

const room = {
  id: 7, roomNumber: 'A07', floor: 1, roomType: 'Deluxe', roomTypeId: 2, status: 'ACTIVE',
  capacity: 2, pricePerNight: 300000, createdAt: '2026-01-01', updatedAt: '2026-01-01',
}

test('customer selects an available room, completes the profile and retries with one booking key', async ({ page }) => {
  await identity(page)
  const id = 'f00383d5-dcff-49ef-99dc-960d7d1081ae'
  const arrival = '2099-04-10'
  const departure = '2099-04-12'
  const booking = { id, customer: 8, room_id: room.id, total: 600001, arrival, departure,
    created: new Date().toISOString(), state: 'PENDING' }
  const keys: string[] = []
  let edits = 0
  let profiles = 0
  await page.route('**/api/availability/search?*', route => {
    const request = route.request()
    const query = new URL(request.url()).searchParams
    expect(request.headers().authorization).toMatch(/^Bearer access-/u)
    expect(query.get('arrival')).toBe(arrival)
    expect(query.get('departure')).toBe(departure)
    return route.fulfill({ json: { success: true, data: [room] } })
  })
  await page.route('**/api/rooms/7', route => route.fulfill({ json: { success: true, data: room } }))
  await page.route('**/api/guests/me', route => {
    const req = route.request()
    expect(req.headers().authorization).toMatch(/^Bearer access-/u)
    if (req.method() === 'GET') {
      if (++profiles === 1) return route.fulfill({ status: 404 })
      return route.fulfill({ json: { success: true, data: { id: 8, full_name: 'An', phone: null } } })
    }
    expect(req.method()).toBe('PUT')
    expect(req.postDataJSON()).toEqual({ fullName: 'An', phone: '0900000000' })
    edits++
    return route.fulfill({ json: { success: true, data: null } })
  })
  await page.route('**/api/bookings**', route => {
    const req = route.request()
    expect(req.headers().authorization).toMatch(/^Bearer access-/u)
    if (req.method() === 'POST') {
      expect(edits).toBe(1)
      expect(req.postDataJSON()).toEqual({ stay: { roomId: 7, arrival, departure } })
      const key = req.headers()['idempotency-key']
      expect(key).toBeTruthy()
      keys.push(key)
      if (keys.length === 1) return route.fulfill({ status: 504 })
      return route.fulfill({ status: 202, json: { success: true, data: booking } })
    }
    expect(req.url()).toContain('/api/bookings/' + id)
    return route.fulfill({ json: { success: true, data: booking } })
  })
  await page.route('**/api/payments/bookings/' + id, route => route.fulfill({ json: { success: true, data: {
    bookingId: id, orderCode: 100001, amount: 180001, percent: 30, expiresAt: Math.floor(Date.now() / 1000) + 900,
    status: 'WAITING',
  } } }))
  await signIn(page)
  await page.waitForURL('**/')
  await page.goto('/rooms?arrival=' + arrival + '&departure=' + departure + '&capacity=2')
  await page.locator('#results .room-card a').click()
  await page.locator('.estimate > .button').click()
  const dialog = page.getByRole('dialog', { name: 'Kiểm tra đặt phòng' })
  await expect(dialog).toContainText('Hồ sơ khách hàng chưa sẵn sàng')
  await dialog.locator('.text-action').click()
  await expect(dialog.locator('[name=fullName]')).toHaveValue('An')
  await fits(page)
  await page.setViewportSize({ width: 375, height: 812 })
  await fits(page)
  expect(await dialog.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true)
  const submit = dialog.locator('[type=submit]')
  await submit.click()
  await expect(dialog.locator('label [role=alert]')).toBeVisible()
  expect(keys).toHaveLength(0)
  await dialog.locator('[name=phone]').fill(' 0900000000 ')
  await submit.click()
  await expect(dialog.getByRole('alert')).toContainText('Đặt phòng & tiền cọc')
  await submit.click()
  await expect(page.locator('.deposit-value')).toContainText('Tiền cọc (30%)')
  await expect(page.locator('.deposit-value')).toContainText('180.001')
  await expect(page.locator('.booking-summary')).toContainText('600.001')
  await expect(page.getByRole('button', { name: 'Tiếp tục thanh toán cọc' })).toBeEnabled()
  expect(keys).toEqual([keys[0], keys[0]])
  expect(edits).toBe(1)
})

test('customer keeps dates through login and cannot reserve a room lost to another customer', async ({ page }) => {
  await identity(page)
  let held = false
  await page.route('**/api/rooms/7', route => route.fulfill({ json: { success: true, data: room } }))
  await page.route('**/api/availability/search?*', route => route.request().headers().authorization
    ? route.fulfill({ json: { success: true, data: held ? [] : [room] } })
    : route.fulfill({ status: 401 }))
  await page.route('**/api/guests/me', route => {
    expect(route.request().method()).toBe('GET')
    return route.fulfill({ json: { success: true, data: { id: 8, full_name: 'An', phone: '0900000000' } } })
  })
  await page.route('**/api/bookings', route => {
    held = true
    return route.fulfill({ status: 409 })
  })
  const path = '/rooms/7?arrival=2099-04-10&departure=2099-04-12&capacity=2'
  await page.goto(path)
  await page.locator('.estimate a[href="/login"]').click()
  await page.locator('[name=email]').fill(email)
  await page.locator('[name=password]').fill(password)
  await page.locator('[name=password]').press('Enter')
  await expect(page).toHaveURL(path)
  await page.locator('.estimate > .button').click()
  await page.locator('.reservation-form [type=submit]').click()
  await expect(page.locator('.reservation-form [role=alert]')).toContainText('Chưa thể giữ phòng')
  await page.keyboard.press('Escape')
  await expect(page.locator('.availability')).toContainText('không còn trống')
  await expect(page.locator('.estimate > .button')).toBeDisabled()
})

test('returning customer can retry delayed deposits and sees payment restrictions', async ({ page }) => {
  await identity(page)
  const id = '66046f9e-32f8-4e50-9453-522f22c8c588'
  const booking = { id, customer: 8, room_id: 1, total: 600000, created: '2026-01-01T10:00:00Z',
    arrival: '2026-04-01', departure: '2026-04-03', state: 'PENDING' }
  let code = 404
  let configured = true
  let status = 'WAITING'
  await page.route('**/api/bookings**', route => route.fulfill({ json: { success: true,
    data: route.request().url().endsWith(id) ? booking : [booking] } }))
  await page.route('**/api/payments/**', route => {
    if (route.request().method() === 'POST') return route.fulfill({ status: 503 })
    return route.fulfill({ status: code, json: { success: code === 200, data: {
      bookingId: id, orderCode: 100001, amount: 180000, expiresAt: Math.floor(Date.now() / 1000) + 900,
      status, paymentConfigured: configured,
    } } })
  })
  await signIn(page, '/account')
  await page.locator('.profile-actions button').click()
  await expect(page.locator('.hero')).toBeVisible()
  await signIn(page, '/account')
  await page.getByRole('link', { name: 'Đặt phòng & tiền cọc' }).click()
  const panel = page.locator('.deposit-panel')
  const pay = page.getByRole('button', { name: 'Tiếp tục thanh toán cọc' })
  await expect(panel).toContainText('Đang cập nhật')
  code = 200
  await expect(pay).toBeEnabled({ timeout: 9000 })
  await page.locator('.booking-list a').click()
  await expect(page.locator('.booking-detail')).toBeVisible()
  await pay.click()
  await expect(panel).toContainText('Chưa lấy được liên kết')
  code = 503
  await panel.locator('.text-action').click()
  await expect(panel).toContainText('Tạm thời không tải')
  await expect(pay).toHaveCount(0)
  configured = false
  code = 200
  await panel.locator('.text-action').click()
  await expect(panel).toContainText('chưa cấu hình payOS')
  await expect(pay).toHaveCount(0)
  configured = true
  status = 'EXPIRED'
  await panel.locator('.text-action').click()
  await expect(panel).toContainText('Đã hết hạn thanh toán')
  await expect(pay).toHaveCount(0)
})

test('deposit checkout ignores redirect parameters and waits for authenticated backend state', async ({ page, baseURL }) => {
  await identity(page)
  const id = '66046f9e-32f8-4e50-9453-522f22c8c588'
  const url = '/bookings/' + id
  const hosted = 'https://pay.payos.vn/web/test-only'
  let paid = false
  let awaitingHook = false
  let confirmed = false
  let redirects = 0
  let links = 0
  const booking = {
    id, customer: 8, room_id: 1, total: 600000, created: '2026-01-01T10:00:00Z',
    arrival: '2026-04-01', departure: '2026-04-03', state: 'PENDING',
  }
  await page.route('**/api/bookings**', route => {
    expect(route.request().headers().authorization).toMatch(/^Bearer access-/u)
    return route.fulfill({ json: { success: true, data: route.request().url().endsWith(id)
      ? { ...booking, state: confirmed ? 'CONFIRMED' : 'PENDING' } : [booking] } })
  })
  await page.route('**/api/payments/**', route => {
    const request = route.request()
    expect(request.headers().authorization).toMatch(/^Bearer access-/u)
    const link = request.method() === 'POST'
    if (link) {
      expect(request.postData()).toBeNull()
      expect(request.url()).toContain('/api/payments/bookings/' + id + '/link')
      links++
    }
    return route.fulfill({ json: { success: true, data: {
      bookingId: id, orderCode: 100001, amount: 180000, expiresAt: Math.floor(Date.now() / 1000) + 900,
      webhookPending: awaitingHook && !paid, status: paid ? 'PAID' : links ? 'PENDING' : 'WAITING', checkoutUrl: link ? hosted : null,
    } } })
  })
  // Intercept the whole provider origin. No test request leaves the browser.
  await page.route('https://pay.payos.vn/**', route => {
    redirects++
    const target = baseURL + url + '?status=PAID&code=00'
    // A 302 bypasses page.route for the next request. Keep the return inside the offline bundle.
    if (process.env.PLAYWRIGHT_DIST === '1') {
      return route.fulfill({ contentType: 'text/html', body: '<script>location.replace(' + JSON.stringify(target) + ')</script>' })
    }
    return route.fulfill({ status: 302, headers: { location: target } })
  })
  await signIn(page, '/account')
  await page.getByRole('link', { name: 'Đặt phòng & tiền cọc' }).click()
  await expect(page.locator('.booking-list .deposit-state')).toContainText('Đang chờ thanh toán')
  await expect(page.locator('.deposit-value')).toContainText('180.000')
  await fits(page)
  await page.getByRole('button', { name: 'Tiếp tục thanh toán cọc' }).click()
  await expect.poll(() => redirects).toBe(1)
  await expect(page.locator('.deposit-state')).toContainText('Đang chờ payOS')
  await expect(page).toHaveURL(baseURL + url)
  await page.setViewportSize({ width: 375, height: 812 })
  await fits(page)
  awaitingHook = true
  await page.locator('.deposit-panel .text-action').click()
  await expect(page.locator('.deposit-state')).toContainText('Vui lòng không chuyển lại')
  await expect(page.locator('.deposit-panel .button-dark')).toHaveCount(0)
  paid = true
  await page.locator('.deposit-panel .text-action').click()
  await expect(page.locator('.deposit-state')).toContainText('Đã nhận tiền cọc')
  await expect(page.locator('.deposit-value')).toHaveCount(0)
  await expect(page.locator('.deposit-panel')).toContainText('Đang chờ khách sạn xác nhận')
  await expect(page.locator('.booking-summary')).toContainText('Đang giữ phòng')
  confirmed = true
  await page.locator('.deposit-panel .text-action').click()
  await expect(page.locator('.booking-summary')).toContainText('Đã xác nhận đặt phòng')
  await expect(page.getByRole('button', { name: 'Tiếp tục thanh toán cọc' })).toHaveCount(0)
  expect(links).toBe(1)
})

test('registration validates, preserves language and only forwards email on success', async ({ page }) => {
  const calls = await identity(page)
  await page.goto('/register')
  const submit = page.locator('.auth-submit')
  const address = page.locator('[name=email]')
  const secret = page.locator('[name=password]')
  const repeat = page.locator('[name=confirmPassword]')
  await address.fill('wrong')
  await secret.fill('short')
  await repeat.fill('other')
  await submit.click()
  await expect(page.locator('.field-error')).toHaveCount(3)
  expect(calls).toHaveLength(0)
  await address.fill('used@example.test')
  await secret.fill(password)
  await repeat.fill(password)
  await submit.click()
  await expect(page.getByRole('alert')).toContainText('Email đã tồn tại')
  await address.fill('invalid@example.test')
  await submit.click()
  await expect(page.getByRole('alert')).toContainText('Email không đúng')
  await address.fill(email)
  await page.getByRole('button', { name: 'English' }).click()
  await expect(secret).toHaveValue(password)
  await page.locator('.auth-control button').first().click()
  await expect(secret).toHaveAttribute('type', 'text')
  await submit.click()
  await expect(page).toHaveURL(/\/login$/u)
  await expect(page.getByRole('status')).toContainText('Account created')
  await expect(address).toHaveValue(email)
  await expect(secret).toHaveValue('')
  await secret.fill('wrong-password')
  await submit.click()
  await expect(page.getByRole('alert')).toContainText('Incorrect email or password')
  expect(calls).toEqual(['register', 'register', 'register', 'login'])
})

for (const role of Object.keys(routes) as Role[]) {
  test(role + ' redirects, restores, exposes only allowed menu items and signs out', async ({ page }) => {
    const calls = await identity(page, { role })
    await signIn(page)
    const target = routes[role]
    await expect(page).toHaveURL(new URL(target, page.url()).href)
    if (role === 'ADMIN') await expect(page.locator('.admin-identity')).toContainText(email)
    if (role === 'RECEPTIONIST') await expect(page.getByRole('heading', { name: 'Sơ đồ phòng' })).toBeVisible()
    await page.reload()
    const avatar = page.locator('.avatar-trigger')
    await expect(avatar).toBeVisible()
    expect(calls).toEqual(['login', 'refresh', 'me'])
    expect(await page.evaluate(() => Object.values(localStorage))).toEqual(['vi'])
    expect(await page.evaluate(() => Object.values(sessionStorage))).toEqual(['refresh-2'])
    await avatar.click()
    const menu = page.locator('.account-popover')
    await expect(menu).toContainText(email)
    await expect(menu.locator('a')).toHaveCount(role === 'CUSTOMER' ? 2 : 3)
    await page.keyboard.press('Escape')
    await expect(menu).toHaveCount(0)
    await avatar.click()
    await page.mouse.click(340, 110)
    await expect(menu).toHaveCount(0)
    await avatar.click()
    await menu.locator('[href="/account"]').click()
    await expect(page.locator('.profile-person')).toContainText(email)
    await page.getByRole('button', { name: 'English' }).click()
    await page.locator('.profile-actions button').click()
    await expect(page.locator('.hero')).toBeVisible()
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    await expect(avatar).toHaveCount(0)
    expect(calls.at(-1)).toBe('logout')
    expect(await page.evaluate(() => sessionStorage.length)).toBe(0)
  })
}

test('mobile customer cannot enter staff areas or form routes as a signed-in user', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await identity(page)
  await signIn(page, '/admin')
  await expect(page.locator('.hero')).toBeVisible()
  await page.locator('.avatar-trigger').click()
  await expect(page.locator('.account-popover')).toContainText(email)
  await fits(page)
  for (const url of ['/admin', '/receptionist']) {
    await page.goto(url)
    await expect(page).toHaveURL(/\/403$/u)
    await expect(page.locator('main')).toContainText('403')
  }
  await page.goto('/register')
  await expect(page.locator('.hero')).toBeVisible()
  await page.goto('/missing')
  await expect(page.locator('main')).toContainText('404')
})

test('protected return, incorrect current password, successful change and reauthentication', async ({ page }) => {
  await identity(page)
  await signIn(page, '/account/change-password')
  await expect(page).toHaveURL(/\/account\/change-password$/u)
  const old = page.locator('[name=oldPassword]')
  await old.fill('wrong')
  await page.locator('[name=newPassword]').fill('next-password')
  await page.locator('[name=confirmPassword]').fill('next-password')
  await page.locator('.auth-submit').click()
  await expect(page.getByRole('alert')).toContainText('Mật khẩu hiện tại không chính xác')
  await old.fill(password)
  await page.locator('.auth-submit').click()
  await expect(page).toHaveURL(/\/login$/u)
  await expect(page.locator('.session-notice')).toContainText('Đổi mật khẩu thành công')
  expect(await page.evaluate(() => sessionStorage.length)).toBe(0)
})

test('expired refresh returns to login without showing cached account', async ({ page }) => {
  const calls = await identity(page, { expired: true })
  await signIn(page, '/account')
  await expect(page.locator('.profile-person')).toContainText(email)
  await page.reload()
  await expect(page).toHaveURL(/\/login$/u)
  expect(calls).toEqual(['login', 'me', 'refresh'])
  await expect(page.locator('.session-notice')).toContainText('hết hạn')
  await expect(page.locator('body')).not.toContainText(email)
  expect(await page.evaluate(() => sessionStorage.length)).toBe(0)
})

test('logout failure still clears session and shows a warning', async ({ page }) => {
  await identity(page, { offlineLogout: true })
  await signIn(page, '/account')
  await page.locator('.profile-actions button').click()
  await expect(page.locator('.hero')).toBeVisible()
  await expect(page.locator('.session-notice')).toContainText('Không thể xác nhận')
  expect(await page.evaluate(() => sessionStorage.length)).toBe(0)
})

test('auth pages fit VI/EN desktop and mobile screens', async ({ page }) => {
  for (const path of ['/login', '/register']) {
    await page.goto(path)
    await expect(page.locator('.auth-form')).toBeVisible()
    for (const width of [1920, 1440, 1280, 768, 390, 375]) {
      await page.setViewportSize({ width, height: 850 })
      for (const language of ['en', 'vi']) {
        await page.locator('button[lang="' + language + '"]').click()
        await expect(page.locator('html')).toHaveAttribute('lang', language)
        await fits(page)
      }
    }
  }
})

test('front desk room map and housekeeping', async ({ page }) => {
  await identity(page, { role: 'RECEPTIONIST' })
  const content = ['ACTIVE', 'ACTIVE', 'CLEANING', 'MAINTENANCE', 'ACTIVE'].map((status, i) => ({
    status, id: i + 1, roomNumber: String(i === 4 ? 201 : 101 + i), floor: i === 4 ? 2 : 1,
    roomTypeId: 1, roomType: 'Deluxe', capacity: 2, pricePerNight: 500000, createdAt: '', updatedAt: '2026-12-01T14:00:00',
  }))
  const ok = (data: unknown) => ({ json: { success: true, data, status: 'OK', message: '', errors: null } })
  await page.route('**/api/rooms?*', route => route.fulfill(ok({
    content, size: 50, page: 0, totalPages: 1, totalElements: 5, last: true,
  })))
  await page.route('**/api/bookings/desk-stays', route => {
    expect(route.request().headers().authorization).toMatch(/^Bearer access-/u)
    return route.fulfill(ok([2, 3, 5].map(room_id => ({
      room_id, id: '10000000-0000-4000-8000-00000000000' + room_id,
      arrival: '2020-01-01', departure: '2099-01-01', state: room_id === 2 ? 'CHECKED_IN' : 'CONFIRMED',
    }))))
  })
  await page.route('**/api/rooms/1/status', route => {
    expect(route.request().method()).toBe('PATCH')
    content[0].status = route.request().postDataJSON().status
    return route.fulfill(ok(content[0]))
  })
  await page.route('**/api/rooms/3/status', route => {
    expect(route.request().postDataJSON()).toEqual({ status: 'ACTIVE', expectedUpdatedAt: content[2].updatedAt })
    content[2].status = 'ACTIVE'
    return route.fulfill(ok(content[2]))
  })
  await signIn(page)
  const rooms = page.locator('.board-floor button')
  await expect(rooms).toHaveCount(5)
  for (const [i, state] of ['ready', 'occupied', 'cleaning', 'maintenance', 'arriving'].entries()) {
    await expect(rooms.nth(i)).toHaveAttribute('data-state', state)
  }
  await page.locator('a[href="/receptionist/housekeeping"]').click()
  await expect(page.locator('.cleaning-queue .urgent li')).toContainText('Phòng 103')
  await expect(rooms).toHaveCount(0)
  await expect(page.locator('.board-filters')).toHaveCount(0)
  await page.getByRole('button', { name: 'Đã dọn xong' }).click()
  await page.getByRole('button', { name: 'Xác nhận' }).click()
  await expect(page.getByText('Không còn phòng chờ dọn')).toBeVisible()
  await page.locator('.admin-sidebar a[href="/receptionist"]').click()
  await expect(rooms.nth(2)).toHaveAttribute('data-state', 'arriving')
  for (const [label, state] of [
    ['Chuyển sang chờ dọn', 'cleaning'], ['Đã dọn xong', 'ready'],
    ['Chuyển sang bảo trì', 'maintenance'], ['Kết thúc bảo trì và chuyển sang chờ dọn', 'cleaning'],
  ]) {
    await rooms.first().click()
    await page.getByRole('dialog').getByRole('button', { name: label }).click()
    await expect(rooms.first()).toHaveAttribute('data-state', state)
  }
  // A second operator moved this room to maintenance after the list was loaded.
  await page.route('**/api/rooms/1/status', route => {
    expect(route.request().postDataJSON().expectedUpdatedAt).toBe(content[0].updatedAt)
    content[0].status = 'MAINTENANCE'
    content[0].updatedAt = '2026-12-01T14:05:00'
    return route.fulfill({ status: 409, json: { success: false } })
  })
  await rooms.first().click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Đã dọn xong' }).click()
  await expect(dialog).toContainText('Hãy kiểm tra lại sơ đồ')
  await expect(rooms.first()).toHaveAttribute('data-state', 'maintenance')
  await expect(dialog.getByRole('button', { name: 'Đã dọn xong' })).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await page.setViewportSize({ width: 375, height: 800 })
  await fits(page)
})
