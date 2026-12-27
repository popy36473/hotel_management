import { test, expect } from './browser'

test('the guest directory redirects anonymous visitors before loading any accounts', async ({ page }) => {
  const calls: string[] = []
  page.on('request', (request) => {
    const { pathname } = new URL(request.url())
    if (pathname.startsWith('/api/')) calls.push(pathname)
  })
  await page.goto('/admin/guests?page=1')
  await expect(page).toHaveURL(/\/login$/u)
  await expect(page.locator('[name=email]')).toBeVisible()
  expect(calls).toEqual([])
})

test('ADMIN browses customer accounts through the live Gateway without changing any accounts', async ({ page }) => {
  const email = process.env.PLAYWRIGHT_ADMIN_EMAIL ?? ''
  const password = process.env.PLAYWRIGHT_ADMIN_PASSWORD ?? ''
  test.skip(process.env.PLAYWRIGHT_LIVE_API !== '1' || process.env.PLAYWRIGHT_DIST === '1' || !email || !password,
    'Requires a running Gateway and an admin test account')

  const roles: (string | null)[] = []
  const unexpected: string[] = []
  page.on('request', (request) => {
    const { pathname, searchParams } = new URL(request.url())
    if (pathname === '/api/users') roles.push(searchParams.get('role'))
    if (pathname.startsWith('/api/guests') || pathname.startsWith('/internal/') ||
        (request.method() !== 'GET' && pathname.startsWith('/api/') && pathname !== '/api/auth/login')) {
      unexpected.push(pathname)
    }
  })

  await page.goto('/admin/guests?role=ADMIN&size=5')
  await page.locator('[name=email]').fill(email)
  await page.locator('[name=password]').fill(password)
  await page.locator('[name=password]').press('Enter')
  await expect(page.locator('h1')).toHaveText('Quản lý khách hàng')
  await expect(page.locator('.admin-sidebar a.active')).toHaveAttribute('href', '/admin/guests')
  await expect(page.locator('.role-filter')).toHaveCount(0)
  await expect(page.locator('.user-pages select')).toHaveValue('5')
  const rows = page.locator('.users-table tbody tr')
  const modal = page.locator('.admin-modal')
  let keyword = email
  if (await rows.count()) {
    const first = rows.first()
    keyword = await first.locator('td').nth(2).innerText()
    await expect(first.locator('.role-CUSTOMER')).toBeVisible()
    await first.locator('.user-action').first().click()
    await expect(page.locator('.user-detail')).toContainText(keyword)
    await page.keyboard.press('Escape')
    await first.locator('.remove').click()
    await expect(modal).toContainText(keyword)
    await modal.getByRole('button', { name: 'Hủy' }).click()
  } else {
    await expect(page.locator('.admin-empty')).toBeVisible()
  }

  await page.locator('.users-heading .primary').click()
  await expect(modal).toContainText('Tạo tài khoản khách hàng')
  await modal.locator('[type=submit]').click()
  await expect(modal.locator('.field-error')).toHaveCount(3)
  await page.keyboard.press('Escape')
  await page.setViewportSize({ width: 375, height: 812 })
  await page.locator('.users-table th button').click()
  await expect(page.locator('th[aria-sort]')).toHaveAttribute('aria-sort', 'ascending')
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  const search = page.waitForResponse((response) => {
    const url = new URL(response.url())
    return url.pathname === '/api/users' && url.searchParams.get('email') === keyword
  })
  await page.locator('.user-filter input').fill(keyword)
  expect((await search).ok()).toBe(true)
  if (keyword === email) await expect(page.locator('.admin-empty')).toContainText('Không tìm thấy khách hàng')
  else await expect(rows.filter({ hasText: keyword }).first()).toBeVisible()
  await page.locator('.clear-filters').click()
  await expect(page.locator('.user-filter input')).toHaveValue('')
  await expect(page.locator('.users-panel')).toHaveAttribute('aria-busy', 'false')
  expect(new Set(roles)).toEqual(new Set(['CUSTOMER']))
  expect(unexpected).toEqual([])
})
