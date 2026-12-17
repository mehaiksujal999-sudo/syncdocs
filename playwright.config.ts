import { defineConfig } from '@playwright/test'
import { useTestDatabase } from './scripts/test-db.ts'
useTestDatabase()
Object.assign(process.env, {
  NODE_ENV: 'test',
  APP_ORIGIN: 'http://127.0.0.1:5174',
  API_PORT: '4011',
  WS_PORT: '1235',
})
export default defineConfig({
  testDir: 'tests/e2e',
  workers: 1,
  timeout: 100000,
  expect: { timeout: 12000 },
  reporter: 'list',
  use: {
    baseURL: process.env.APP_ORIGIN,
    launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE },
    actionTimeout: 12000,
  },
  webServer: {
    command: 'npm run dev:web -- --host 127.0.0.1',
    url: process.env.APP_ORIGIN!,
    reuseExistingServer: false,
    timeout: 60000,
  },
})
