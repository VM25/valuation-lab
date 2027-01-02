import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'tests',
  fullyParallel: true,
  workers: 4,
  use: { baseURL: 'http://localhost:5184', channel: 'chrome' },
  webServer: {
    command: 'npm run build && npm run preview',
    url: 'http://localhost:5184',
    reuseExistingServer: false,
  },
})
