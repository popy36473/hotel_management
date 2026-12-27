import { defineConfig } from '@playwright/test'

const port = Number(process.env.PLAYWRIGHT_PORT ?? 5173)
const baseURL = 'http://localhost:' + port

export default defineConfig({
  testDir: './tests/e2e',
  outputDir: 'test-results/e2e',
  workers: 1,
  reporter: 'list',
  use: {
    baseURL,
    browserName: 'chromium',
    channel: process.env.PLAYWRIGHT_CHANNEL || 'chrome',
    timezoneId: 'Asia/Ho_Chi_Minh',
    contextOptions: { reducedMotion: 'reduce' },
    screenshot: 'only-on-failure',
  },
  webServer: process.env.PLAYWRIGHT_DIST === '1' ? undefined : {
    command: 'npm run dev -- --port ' + port,
    url: baseURL,
    reuseExistingServer: true,
    timeout: 60_000,
  },
})
