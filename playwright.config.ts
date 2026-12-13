import { defineConfig } from '@playwright/test'
import path from 'node:path'
export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: 'list',
  outputDir: process.env.BOARDLY_E2E_OUTPUT_DIR ?? path.join(process.env.TEMP ?? process.cwd(), 'boardly-e2e-results'),
  use: {
    baseURL: 'http://127.0.0.1:5173',
    browserName: 'chromium',
    headless: true,
    trace: 'off',
    screenshot: 'off',
    actionTimeout: 10_000,
  },
  expect: { timeout: 5_000 },
})
