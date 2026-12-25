import { defineConfig, devices } from '@playwright/test'

const PORT = 3100
const size = (width: number, height: number) => ({ ...devices['Pixel 7'], viewport: { width, height }, deviceScaleFactor: 1 })

/** Demo app, production build, no keys. Layout tests run at every supported size. */
export default defineConfig({
  testDir: 'tests/e2e/demo',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? 'github' : 'list',
  use: { baseURL: `http://127.0.0.1:${PORT}`, trace: 'retain-on-failure' },
  projects: [
    { name: '390x844', use: size(390, 844) },
    { name: '320x600', testMatch: /layout/, use: size(320, 600) },
    { name: '360x720', testMatch: /layout/, use: size(360, 720) },
    { name: '430x932', testMatch: /layout/, use: size(430, 932) },
    { name: 'desktop', testMatch: /layout/, use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } },
  ],
  webServer: { command: `NEXT_PUBLIC_APP_MODE=demo pnpm exec next build && pnpm exec next start -p ${PORT}`, url: `http://127.0.0.1:${PORT}/demo`, reuseExistingServer: false, timeout: 120_000 },
})
