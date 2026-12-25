'use client'

import { useEffect, useState } from 'react'
import type { TripSession } from '@/application/trip-session'
import { TripApp } from '@/features/session/trip-app'
import { createDemoSession } from '@/infrastructure/demo/demo-session'
import { AccountPage } from './account-page'

const loading = <AccountPage title="Opening TaraRelay…" />

export function DemoApp() {
  const [session, setSession] = useState<TripSession | null>(null)
  useEffect(() => {
    const opened = createDemoSession({ storage: window.localStorage })
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the session owns a timer, so it must open and close with this effect
    setSession(opened)
    return () => opened.close()
  }, [])
  return session ? <TripApp session={session} loading={loading} /> : loading
}
