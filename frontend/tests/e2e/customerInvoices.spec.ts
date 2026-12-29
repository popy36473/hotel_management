import { test, expect, type Page } from './browser'
import { adminApi, signIn } from './adminApi'

const active = 'cd364cb1-61aa-44f9-a2ec-e50700178490'
const past = '308e6f74-e29d-44cd-bfff-1b0671620001'
const expired = '4aed4112-e660-4851-aef8-293db4de912c'

async function historyApi(page: Page) {
  await adminApi(page, 'CUSTOMER')
  const booking = {
    id: active, room_id: 1, room_number: '302', room_type: 'DELUXE', customer: 10,
    total: 2000000, arrival: '2026-12-26', departure: '2026-12-28', state: 'CHECKED_IN', created: '2026-12-14T01:00:00Z',
  }
  const bookings = [
    { ...booking, id: past, room_number: '205', room_type: 'SUPERIOR', state: 'CHECKED_OUT',
      arrival: '2026-11-10', departure: '2026-11-12', created: '2026-11-08T02:00:00Z' },
    booking,
    { ...booking, id: expired, room_number: '401', room_type: 'SUITE', state: 'EXPIRED',
      arrival: '2026-10-11', departure: '2026-10-13', created: '2026-10-02T03:00:00Z' },
  ]
  const state = { customer: 10, status: 200, deposits: 0, bookings }
  await page.route(/\/api\/(bookings|invoices|payments)\b/u, async route => {
    const req = route.request()
    expect(req.method()).toBe('GET')
    expect(req.headers().authorization).toMatch(/^Bearer test-access-/u)
    const path = new URL(req.url()).pathname
    const id = path.split('/').at(-1)
    if (path === '/api/invoices/refunds') return route.fulfill({ json: { success: true, data: [] } })
    if (path.startsWith('/api/payments')) {
      state.deposits++
      return route.fulfill({ status: 403 })
    }
    if (path.startsWith('/api/bookings')) return route.fulfill({ json: {
      success: true, data: path === '/api/bookings' ? bookings : bookings.find(b => b.id === id),
    } })
    expect(path).toBe('/api/invoices/booking/' + id)
    const voided = id === expired
    return route.fulfill({ status: state.status, json: { success: state.status === 200, data: {
      booking_id: id, customer: state.customer, room_total: 2000000, rev: 2, extras: voided ? 0 : 200000,
      total: voided ? 2000000 : 2200000, netPaid: voided ? 0 : id === active ? 600000 : 2200000,
      state: voided ? 'VOID' : id === past ? 'SETTLED' : 'DEPOSIT_PAID',
      deposit_status: voided ? 'EXPIRED' : 'PAID', deposit_paid: voided ? 0 : 600000,
      balance_due: id === active ? 1600000 : 0,
      items: voided ? [] : [{ id: '1', booking_id: id, label: 'Dịch vụ giặt ủi', amount: 200000, unit_price: 50000, quantity: 4 }],
    } } })
  })
  return state
}

test('one card per stay, a compact balance and an itemized invoice for its owner', async ({ page }) => {
  const state = await historyApi(page)
  await signIn(page, '/bookings')
  const cards = page.locator('.stay-card')
  await expect(cards).toHaveCount(3)
  await expect(cards.first()).toContainText('Phòng 302')
  await expect(cards.first()).toContainText('26/12/2026')
  await expect(cards.first().locator('.stay-price')).toContainText('Tổng hóa đơn')
  await expect(cards.first().locator('.stay-price')).toContainText('2.200.000')
  await expect(cards.first().locator('.stay-finance')).toContainText('600.000')
  await expect(cards.first()).toContainText('1.600.000')
  await expect(cards.nth(1)).toContainText('Đã thanh toán đủ')
  await expect(cards.last()).toContainText('Hóa đơn đã hủy')
  await expect(cards.last()).not.toContainText('Đã thanh toán đủ')
  await expect(page.locator('.deposit-panel')).toHaveCount(0)
  await expect(page.locator('.stay-breakdown')).toHaveCount(0)
  await cards.first().getByRole('button', { name: 'Xem hóa đơn' }).click()
  const bill = cards.first().locator('.stay-breakdown')
  await expect(bill).toContainText('Dịch vụ giặt ủi')
  await expect(bill).toContainText('4 × 50.000')
  await expect(bill.locator('.charge-stepper')).toHaveCount(0)
  await expect(bill).toContainText('2.200.000')
  await expect(bill).toContainText('600.000')
  await expect(bill).toContainText('1.600.000')
  await expect(bill).toContainText(active)
  await expect(page.locator('.stay-breakdown')).toHaveCount(1)
  await cards.first().getByRole('button', { name: 'Thu gọn' }).click()
  await expect(bill).toHaveCount(0)
  await page.locator('.stay-filter select').selectOption('CHECKED_OUT')
  await expect(cards).toHaveCount(1)
  await expect(cards.first()).toContainText('Phòng 205')
  expect(state.deposits).toBe(0)
})

test('history link, mobile receipt and print show only the selected stay', async ({ page }) => {
  await historyApi(page)
  await signIn(page, '/account')
  await page.getByRole('link', { name: 'Lịch sử hóa đơn' }).click()
  await expect(page).toHaveURL(/\/bookings\/invoices$/u)
  await page.setViewportSize({ width: 375, height: 812 })
  const row = page.locator('.stay-history').nth(1)
  await row.getByRole('button', { name: 'Xem hóa đơn' }).click()
  await expect(row.locator('.receipt-due')).toContainText('0 ₫')
  await expect(row.locator('.stay-breakdown')).toContainText(past)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await row.getByRole('link').click()
  await expect(page.getByRole('button', { name: 'In hóa đơn' })).toBeEnabled()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.emulateMedia({ media: 'print' })
  await expect(page.locator('.site-header')).toBeHidden()
  await expect(page.locator('.stay-breakdown')).toContainText('Dịch vụ giặt ủi')
  await expect(page.locator('.stay-breakdown')).not.toContainText(active)
})

test('rejects wrong owners and handles a Billing outage without enabling duplicate payment', async ({ page }) => {
  const api = await historyApi(page)
  api.customer = 99
  await signIn(page, '/bookings/invoices')
  await expect(page).toHaveURL(/\/bookings\/invoices$/u)
  const row = page.locator('.stay-history').first()
  await expect(row).toContainText('Chưa tải được hóa đơn')
  await expect(row).not.toContainText('1.600.000')
  api.customer = 10
  api.status = 503
  await row.getByRole('button', { name: 'Thử lại' }).click()
  await expect(row).toContainText('Chưa tải được hóa đơn')
  await expect(page.locator('.deposit-panel')).toHaveCount(0)
  api.status = 200
  await row.getByRole('button', { name: 'Thử lại' }).click()
  await expect(row).toContainText('1.600.000')
  expect(api.deposits).toBe(0)
})

test('a legacy booking with no allocation does not invent a paid balance or deposit', async ({ page }) => {
  await historyApi(page)
  await page.route('**/api/invoices/booking/' + active, route => route.fulfill({ json: {
    success: true, data: {
      booking_id: active, customer: 10, room_total: 2000000, total: 2000000, rev: 1,
      extras: 0, items: [], state: 'PAID', deposit_status: null, deposit_paid: 0, netPaid: 0, balance_due: null,
    },
  } }))
  await signIn(page, '/bookings/' + active)
  const card = page.locator('.stay-card')
  await expect(card).toContainText('Chưa xác định được số dư')
  await expect(card).not.toContainText('Đã thanh toán đủ')
  await expect(card.locator('.receipt-due')).toHaveCount(0)
  await expect(card.locator('.stay-breakdown')).not.toContainText('payOS')
})

test('owner cancels before check-in and can follow the refund in invoice history', async ({ page }) => {
  const api = await historyApi(page)
  const booking = api.bookings.find(row => row.id === active)!
  booking.state = 'CONFIRMED'
  const reason = 'Đổi lịch công tác'
  let refunded = false
  let writes = 0
  await page.route('**/api/bookings/' + active + '/cancel', route => {
    const req = route.request()
    expect(req.headers().authorization).toMatch(/^Bearer test-access-/u)
    expect(req.method()).toBe('POST')
    expect(req.postDataJSON()).toEqual({ expectedState: 'CONFIRMED', reason })
    writes++
    Object.assign(booking, { state: 'CANCELLED', cancellationReason: reason, cancelledAt: '2026-12-15T03:00:00Z' })
    return route.fulfill({ json: { success: true, data: null } })
  })
  await page.route('**/api/invoices/booking/' + active, route => {
    const cancelled = booking.state === 'CANCELLED'
    return route.fulfill({ json: { success: true, data: {
      booking_id: active, customer: 10, room_total: 2000000, rev: 2, extras: 0, items: [],
      total: 2000000, netPaid: refunded ? 0 : 600000, refunded: refunded ? 600000 : 0,
      state: refunded ? 'REFUNDED' : cancelled ? 'REFUND_PENDING' : 'DEPOSIT_PAID',
      deposit_status: refunded ? 'REFUNDED' : cancelled ? 'REVIEW' : 'PAID',
      deposit_paid: cancelled ? 0 : 600000, balance_due: cancelled ? 0 : 1400000,
    } } })
  })
  await page.setViewportSize({ width: 375, height: 800 })
  await signIn(page, '/bookings')
  const cancel = page.getByRole('button', { name: 'Hủy đặt phòng' })
  await expect(cancel).toHaveCount(1)
  await cancel.click()
  const dialog = page.getByRole('dialog')
  const confirm = dialog.getByRole('button', { name: 'Xác nhận hủy' })
  await expect(confirm).toBeDisabled()
  await dialog.getByRole('textbox').fill(reason)
  await confirm.click()
  const card = page.locator('.stay-card').first()
  await expect(card).toContainText(reason)
  await expect(card).toContainText('Chờ hoàn tiền')
  await expect(card).toContainText('Hủy phòng không tự động chuyển tiền')
  await expect(card).toContainText('600.000')
  await expect(cancel).toHaveCount(0)
  refunded = true
  await page.locator('.stay-controls a[href="/bookings/invoices"]').click()
  await expect(card).toContainText('Đã hoàn')
  await expect(card).not.toContainText('Hủy phòng không tự động chuyển tiền')
  await expect(card).not.toContainText('Đã thanh toán đủ')
  await expect(card).toContainText('600.000')
  expect(writes).toBe(1)
})


test('customer supplies a refund account and sees only the masked suffix', async ({page}) => {
  const api = await historyApi(page)
  const booking = api.bookings.find(v => v.id === active)!
  booking.state = 'CANCELLED'
  let submitted = false
  await page.route('**/api/invoices/booking/' + active, route => route.fulfill({json:{ success:true, data:{
    booking_id:active, customer:10, room_total:2000000, total:2000000, rev:2, extras:0, items:[],
    netPaid:600000, state:'REFUND_PENDING', deposit_status:'REVIEW', deposit_paid:0, balance_due:0,
  }}}))
  await page.route('**/api/invoices/refunds', route => route.fulfill({json:{success:true, data:[{
    bookingId:active, amount:600000, revision:submitted ? past : '', status:submitted ? 'ready' : 'missing',
    suffix:submitted ? '6789' : null,
  }]}}))
  await page.route('**/api/invoices/refunds/' + active, route => {
    expect(route.request().headers().authorization).toMatch(/^Bearer test-access-/u)
    expect(route.request().method()).toBe('PUT')
    expect(route.request().postDataJSON()).toEqual({
      revision:'', confirmed:true, account:{bank:'970436',number:'00123456789',holder:'TEST CUSTOMER'},
    })
    submitted = true
    return route.fulfill({json:{success:true,data:null}})
  })
  await page.setViewportSize({width:375,height:800})
  await signIn(page,'/bookings')
  await page.locator('.refund-notice a').click()
  await page.getByRole('button',{name:'Nhập tài khoản nhận tiền'}).click()
  const modal = page.getByRole('dialog')
  await modal.getByRole('combobox').click()
  await modal.getByRole('combobox').fill('Vietcombank')
  await modal.getByLabel('Số tài khoản',{exact:true}).fill('00123456789')
  await modal.getByLabel('Tên chủ tài khoản').fill('TEST CUSTOMER')
  const send = modal.getByRole('button',{name:'Gửi thông tin'})
  await expect(send).toBeDisabled()
  await modal.getByRole('checkbox').check()
  await send.click()
  await expect(page.locator('.refund-panel')).toContainText('•••• 6789')
  await expect(page.locator('body')).not.toContainText('00123456789')
})

test('refund tab accepts bank details independently of the invoice list', async ({page}) => {
  await historyApi(page)
  let saved = false
  await page.route('**/api/invoices/refunds', route => route.fulfill({json:{success:true,data:[{
    bookingId:active, amount:600000, revision:saved ? past : '', status:saved ? 'ready' : 'missing',
    suffix:saved ? '6789' : null,
  }]}}))
  await page.route('**/api/invoices/refunds/' + active, route => {
    expect(route.request().postDataJSON().account).toEqual({
      bank:'970436',number:'00123456789',holder:'TEST CUSTOMER',
    })
    saved = true
    return route.fulfill({json:{success:true,data:null}})
  })
  await page.setViewportSize({width:375,height:800})
  await signIn(page,'/bookings')
  await page.locator('.stay-controls a[href="/bookings/refunds"]').click()
  await expect(page.getByRole('heading',{name:'Tài khoản nhận hoàn cọc'})).toBeVisible()
  const form = page.locator('.refund-card')
  await form.getByRole('combobox').click()
  await form.getByRole('combobox').fill('Viet')
  await expect(form.getByRole('alert')).toBeVisible()
  await form.getByRole('combobox').fill('vietcombank')
  await expect(form.getByRole('alert')).toHaveCount(0)
  const number = form.getByLabel('Số tài khoản',{exact:true})
  await number.fill('123')
  await expect(form.getByRole('alert')).toBeVisible()
  await number.fill('00123456789')
  await form.getByLabel('Tên chủ tài khoản').fill('TEST CUSTOMER')
  await form.getByRole('checkbox').check()
  await form.getByRole('button',{name:'Gửi thông tin'}).click()
  await expect(form).toContainText('•••• 6789')
  await expect(form.getByRole('combobox')).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
})

test('refund page distinguishes a failed request from an empty queue', async ({page}) => {
  await adminApi(page,'CUSTOMER')
  let offline = true
  await page.route('**/api/invoices/refunds', route => offline
    ? route.fulfill({status:503})
    : route.fulfill({json:{success:true,data:[]}}))
  await signIn(page,'/bookings/refunds')
  await expect(page.locator('.refund-panel')).toContainText('Không tải được')
  offline = false
  await page.locator('.refund-panel button').click()
  await expect(page.locator('.refund-panel')).toContainText('Hiện chưa có khoản hoàn cọc')
})

test('customer can open refund accounts directly from the avatar', async ({page}) => {
  await adminApi(page,'CUSTOMER')
  await signIn(page,'/account')
  await page.locator('.avatar-trigger').click()
  await page.locator('.account-popover a[href="/bookings/refunds"]').click()
  await expect(page).toHaveURL(/\/bookings\/refunds$/u)
  await expect(page.locator('.refund-panel')).toContainText('Hiện chưa có khoản hoàn cọc')
})
