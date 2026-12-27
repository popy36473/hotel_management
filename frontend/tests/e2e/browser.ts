import { test as base, expect, type Page } from '@playwright/test'
import { resolve } from 'node:path'

// Optional browser tests of the real production bundle on machines without loopback access.
const test = base.extend({
  page: async ({ page, baseURL }, use) => {
    if (process.env.PLAYWRIGHT_DIST !== '1') return use(page)
    await page.route('**/*', (route) => {
      const url = new URL(route.request().url())
      if (url.origin !== baseURL) return route.abort()
      if (url.pathname.startsWith('/api/')) return route.fulfill({ status: 503 })
      const asset = /^\/(assets|images)\/[\w./-]+$/u.test(url.pathname)
      return route.fulfill({ path: resolve('dist', asset ? url.pathname.slice(1) : 'index.html') })
    })
    await use(page)
  },
})

export { test, expect, type Page }
