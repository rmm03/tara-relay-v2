import type { Metadata, Viewport } from 'next'
import localFont from 'next/font/local'
import type { ReactNode } from 'react'
import { OfflineSupport } from '@/components/layouts/offline-support'
import { contentSecurityPolicy } from '@/config/csp'
import { IS_NATIVE } from '@/config/platform'
import './globals.css'

const inter = localFont({ src: './fonts/Inter.woff2', variable: '--font-inter', weight: '100 900', display: 'swap' })

export const metadata: Metadata = {
  title: 'TaraRelay • Road trips together',
  description: 'See your convoy, request a stop and settle up on Philippine road trips.',
  icons: { icon: '/logo.svg', apple: '/assets/apple-icon.png' },
  appleWebApp: { capable: true, title: 'TaraRelay' },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  interactiveWidget: 'resizes-content',
  themeColor: [{ media: '(prefers-color-scheme: light)', color: '#ffffff' }, { media: '(prefers-color-scheme: dark)', color: '#182037' }],
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={inter.variable}>
      {IS_NATIVE && <head><meta httpEquiv="Content-Security-Policy" content={contentSecurityPolicy} /></head>}
      <body className="font-sans antialiased">
        {children}
        <OfflineSupport />
      </body>
    </html>
  )
}
