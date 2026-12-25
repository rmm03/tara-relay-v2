import { execFileSync } from 'node:child_process'
import { defineConfig } from '@playwright/test'

/** Drives the installed Android debug app on an emulator, against a local Supabase only. See docs/MOBILE.md. */
const status = JSON.parse(execFileSync('pnpm', ['exec', 'supabase', 'status', '-o', 'json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })) as Record<string, string>
if (new URL(status.API_URL ?? '').hostname !== '127.0.0.1') throw new Error('Native tests run only against a local Supabase.')
process.env.TEST_SUPABASE_URL = status.API_URL
process.env.TEST_SUPABASE_KEY = status.PUBLISHABLE_KEY
process.env.TEST_MAIL_URL = status.MAILPIT_URL ?? status.INBUCKET_URL

export default defineConfig({ testDir: 'tests/native', workers: 1, timeout: 15 * 60_000, expect: { timeout: 30_000 }, reporter: 'list' })
