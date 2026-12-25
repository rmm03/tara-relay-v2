'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import type { TripSession } from '@/application/trip-session'
import type { Id } from '@/domain/trip'
import { TripApp } from '@/features/session/trip-app'
import { useTripView } from '@/features/session/trip-context'
import { createSharingService, sharingLocation } from '@/infrastructure/device/location'
import { clearItinerary } from '@/infrastructure/device/saved-itinerary'
import { createWebPush, forgetPushDevice } from '@/infrastructure/device/web-push'
import { createAccount } from '@/infrastructure/supabase/account'
import { createSupabase } from '@/infrastructure/supabase/client'
import { nativeFetch } from '@/infrastructure/supabase/native-fetch'
import { openLiveSession } from '@/infrastructure/supabase/live-session'
import { Button } from '@/components/ui/button'
import { AccountPage } from './account-page'
import { IS_NATIVE, pagePath } from '@/config/platform'
import { SignIn } from './sign-in'
import { Trips } from './trips'

const LAST_TRIP = 'tararelay-last-trip'

/** Reads and clears an invite code from the address bar, so it is not left in history. */
function takeInviteCode(): string {
  const code = new URLSearchParams(window.location.hash.slice(1)).get('join') ?? ''
  if (code) window.history.replaceState(null, '', window.location.pathname + window.location.search)
  return code
}

export function LiveApp({ url, publishableKey, mapboxToken, voiceUrl, vapidKey }: { url: string; publishableKey: string; mapboxToken: string | null; voiceUrl: string | null; vapidKey: string | null }) {
  const client = useMemo(() => createSupabase(url, publishableKey, IS_NATIVE ? nativeFetch : undefined), [url, publishableKey])
  const service = useMemo(() => createSharingService({ url, key: publishableKey }), [url, publishableKey])
  const account = useMemo(() => createAccount(client), [client])
  // The phone apps cannot use browser notifications.
  const push = useMemo(() => (vapidKey && !IS_NATIVE ? createWebPush(client, vapidKey) : null), [client, vapidKey])
  const [userId, setUserId] = useState<Id | null | undefined>(undefined)
  const [tripId, setTripId] = useState<Id | null>(() => localStorage.getItem(LAST_TRIP))
  // `opened` counts links, so opening the same one again shows the dialog again.
  const [invite, setInvite] = useState(() => ({ code: takeInviteCode(), opened: 0 }))

  const openTrip = useCallback((id: Id | null) => {
    if (id) localStorage.setItem(LAST_TRIP, id)
    else localStorage.removeItem(LAST_TRIP)
    setInvite((i) => ({ ...i, code: '' }))
    setTripId(id)
  }, [])

  // A link opened in a tab already showing the app only changes the hash.
  useEffect(() => {
    const onHashChange = () => {
      const code = takeInviteCode()
      if (code) setInvite((i) => ({ code, opened: i.opened + 1 }))
    }
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  useEffect(() => account.onUserChange((id) => {
    setUserId(id)
    if (id !== null) return
    // Signed out, here or in another tab: leave nothing of the trip on this device.
    // An invite stays: a new member opens the link signed out, then signs in.
    localStorage.removeItem(LAST_TRIP)
    setTripId(null)
    void clearItinerary().catch(() => {})
    // The next person on this phone must not see the last one's alerts.
    void forgetPushDevice().catch(() => {})
  }), [account])

  const signOut = async () => {
    // End sharing first; afterwards this device has no right to.
    if (tripId) await client.rpc('stop_sharing', { p_trip_id: tripId })
    await push?.disable().catch(() => {})
    await account.signOut()
  }

  if (userId === undefined) return <AccountPage title="Opening TaraRelay…" />
  if (userId === null) return <SignIn account={account} invited={Boolean(invite.code)} />
  if (!tripId || invite.code) return <Trips key={invite.opened} account={account} push={push} inviteCode={invite.code} onOpen={openTrip} onSignOut={signOut} />
  return <LiveTrip key={tripId} open={() => openLiveSession(client, tripId, sharingLocation, service, voiceUrl)} mapboxToken={mapboxToken} onExit={() => openTrip(null)} />
}

function LiveTrip({ open, mapboxToken, onExit }: { open: () => TripSession; mapboxToken: string | null; onExit: () => void }) {
  const [session, setSession] = useState<TripSession | null>(null)
  useEffect(() => {
    const opened = open()
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the session owns subscriptions, so it must open and close with this effect
    setSession(opened)
    return () => opened.close()
    // The parent remounts this component per trip, so `open` is read once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  if (!session) return <AccountPage title="Loading trip…" />
  return <TripApp session={session} mapboxToken={mapboxToken} onExit={onExit} loading={<TripStatus session={session} onExit={onExit} />} />
}

function TripStatus({ session, onExit }: { session: TripSession; onExit: () => void }) {
  const { accessLost, connection } = useTripView(session)
  const title = accessLost ? 'You are no longer on this trip' : connection === 'offline' ? 'You are offline' : 'Loading trip…'
  return (
    <AccountPage title={title}>
      {accessLost && <p>You left, were removed, or the trip no longer exists. Your location is not being shared.</p>}
      {connection === 'offline' && !accessLost && <p>The trip opens when you reconnect. <a href={pagePath('/saved')} className="font-semibold text-brand-text underline">Open your saved itinerary</a></p>}
      {(accessLost || connection === 'offline') && <Button onClick={onExit}>My trips</Button>}
    </AccountPage>
  )
}
