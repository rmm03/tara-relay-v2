import type { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'TaraRelay', short_name: 'TaraRelay', description: 'Travel together. Stay connected.', start_url: '/', display: 'standalone',
    background_color: '#f5f7fc', theme_color: '#ffffff', icons: [{ src: '/logo.svg', sizes: 'any', type: 'image/svg+xml' }],
  }
}
