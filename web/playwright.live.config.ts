import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { defineConfig, devices } from '@playwright/test'
import { generateVAPIDKeys } from 'web-push'

/**
 * Live mode against a disposable local Supabase (`pnpm db:start`).
 * Refuses any other address, so it cannot touch a real project.
 */
const status = JSON.parse(execFileSync('pnpm', ['exec', 'supabase', 'status', '-o', 'json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })) as Record<string, string>
const url = status.API_URL ?? ''
if (new URL(url).hostname !== '127.0.0.1') throw new Error('Live tests run only against a local Supabase.')
process.env.TEST_SUPABASE_URL = url
process.env.TEST_SUPABASE_KEY = status.PUBLISHABLE_KEY
process.env.TEST_MAIL_URL = status.MAILPIT_URL ?? status.INBUCKET_URL

const PORT = 3200
/** Throwaway keys, new each run. */
const vapid = generateVAPIDKeys()
process.env.TEST_PUSH_SECRET ??= randomBytes(24).toString('hex')
const env = { NEXT_DIST_DIR: '.next-live', NEXT_PUBLIC_APP_MODE: 'live', NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: status.PUBLISHABLE_KEY ?? '', NEXT_PUBLIC_MAPBOX_TOKEN: process.env.TEST_MAPBOX_TOKEN ?? '', NEXT_PUBLIC_LIVEKIT_URL: process.env.TEST_LIVEKIT_URL ?? '', NEXT_PUBLIC_SITE_URL: 'https://example.test', NEXT_PUBLIC_VAPID_PUBLIC_KEY: vapid.publicKey, VAPID_PRIVATE_KEY: vapid.privateKey, PUSH_SECRET: process.env.TEST_PUSH_SECRET }

export default defineConfig({
  testDir: 'tests/e2e/live',
  fullyParallel: true,
  timeout: 90_000,
  expect: { timeout: 12_000 },
  reporter: process.env.CI ? 'github' : 'list',
  use: { ...devices['Pixel 7'], baseURL: `http://127.0.0.1:${PORT}`, trace: 'retain-on-failure', launchOptions: { args: ['--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'] } },
  webServer: { command: `pnpm exec next build && pnpm exec next start -p ${PORT}`, env, url: `http://127.0.0.1:${PORT}`, reuseExistingServer: false, timeout: 120_000 },
})
