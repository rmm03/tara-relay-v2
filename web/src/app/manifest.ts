import type { MetadataRoute } from 'next'

export const dynamic = 'force-static'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'TaraRelay', short_name: 'TaraRelay', description: 'Travel together. Stay connected.', start_url: '/', display: 'standalone',
    background_color: '#f5f7fc', theme_color: '#ffffff', icons: [
      { src: '/logo.svg', sizes: 'any', type: 'image/svg+xml' },
      // The artwork sits inside the safe area, so Android can crop these to any shape.
      ...(['any', 'maskable'] as const).flatMap((purpose) => [192, 512].map((size) => ({ src: `/assets/icon-${size}.png`, sizes: `${size}x${size}`, type: 'image/png', purpose }))),
    ],
  }
}
