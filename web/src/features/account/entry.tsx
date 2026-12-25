'use client'

import dynamic from 'next/dynamic'
import { readEnv } from '@/config/env'
import { pagePath } from '@/config/platform'
import { AccountPage } from './account-page'

const loading = () => <AccountPage title="Opening TaraRelay…" />
// Browser-only: both read storage and the address bar as they start.
const DemoApp = dynamic(() => import('./demo-app').then((m) => m.DemoApp), { ssr: false, loading })
const LiveApp = dynamic(() => import('./live-app').then((m) => m.LiveApp), { ssr: false, loading })

export function Entry() {
  const config = readEnv()
  if (!config.ok) {
    return (
      <AccountPage title="TaraRelay needs setup">
        <p>Live mode is on, but these settings are missing or wrong:</p>
        <ul className="list-disc pl-5 text-sm break-words">{config.problems.map((p) => <li key={p}>{p}</li>)}</ul>
        <p>Copy <code>.env.example</code> to <code>.env.local</code>, fill them in, then rebuild.</p>
        <a href={pagePath('/demo')} className="font-semibold text-brand-text underline">Open the demo instead</a>
      </AccountPage>
    )
  }
  const { env } = config
  return env.mode === 'demo' ? <DemoApp /> : <LiveApp url={env.supabaseUrl} publishableKey={env.supabaseKey} mapboxToken={env.mapboxToken ?? null} voiceUrl={env.voiceUrl ?? null} vapidKey={env.vapidKey ?? null} />
}

export const DemoEntry = () => <DemoApp />
