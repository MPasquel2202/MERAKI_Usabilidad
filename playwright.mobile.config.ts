import { existsSync } from 'node:fs'
import { defineConfig } from '@playwright/test'

const serverPort = Number(process.env.MERAKI_MOBILE_TEST_API_PORT ?? 4182)
const mobilePort = Number(process.env.MERAKI_MOBILE_TEST_WEB_PORT ?? 4183)
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ??
  (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined)

export const desktopOrigin = `http://127.0.0.1:${serverPort}`
export const androidBundleOrigin = `http://127.0.0.1:${mobilePort}`

export default defineConfig({
  testDir: 'tests/mobile',
  testMatch: '*.mobile.ts',
  outputDir: 'test-results/mobile',
  workers: 1,
  reporter: 'list',
  timeout: 60_000,
  use: {
    browserName: 'chromium',
    launchOptions: { executablePath },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: `node tests/mobile/start-server.ts ${serverPort} ${mobilePort}`,
    url: androidBundleOrigin,
    timeout: 120_000,
    stdout: 'pipe',
    gracefulShutdown: { signal: 'SIGTERM', timeout: 5000 },
    reuseExistingServer: false,
  },
})
