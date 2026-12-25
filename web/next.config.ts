import { existsSync } from 'node:fs'
import type { NextConfig } from 'next'
import { contentSecurityPolicy } from './src/config/csp'

const shared: NextConfig = {
  // Lets the live end-to-end build sit beside the demo build.
  distDir: process.env.NEXT_DIST_DIR || '.next',
  poweredByHeader: false,
  devIndicators: false,
}

const web: NextConfig = {
  ...shared,
  // Server routes end in .server.ts, so the phone build leaves them out.
  pageExtensions: ['server.ts', 'tsx', 'ts'],
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'Content-Security-Policy', value: `${contentSecurityPolicy}; frame-ancestors 'none'` },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Permissions-Policy', value: 'geolocation=(self), microphone=(self), camera=(), payment=()' },
        ],
      },
      { source: '/sw.js', headers: [{ key: 'Cache-Control', value: 'no-cache' }] },
    ]
  },
}

/** Static files for the phone apps, written to `out/`. */
const native: NextConfig = {
  ...shared, distDir: 'out', output: 'export',
  images: { unoptimized: true }, // resizing needs a server
  env: { NEXT_PUBLIC_HAS_FIREBASE: existsSync('android/app/google-services.json') ? '1' : '' },
}

export default process.env.NEXT_PUBLIC_NATIVE === '1' ? native : web
