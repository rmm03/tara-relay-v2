import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

const resolve = { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } }

export default defineConfig({
  test: {
    projects: [
      {
        plugins: [react()],
        resolve,
        test: { name: 'unit', environment: 'jsdom', include: ['tests/unit/**/*.test.{ts,tsx}'] },
      },
      {
        resolve,
        // In-process PostgreSQL (PGlite): runs the real migrations without Docker.
        test: { name: 'db', environment: 'node', include: ['tests/db/**/*.test.ts'], testTimeout: 20_000, hookTimeout: 40_000 },
      },
    ],
  },
})
