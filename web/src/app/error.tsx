'use client'

import { Button } from '@/components/ui/button'
import { AccountPage } from '@/features/account/account-page'
import { pagePath } from '@/config/platform'

/** Shown when a screen crashes. A crash also ends this device's location updates, so it says so. */
export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <AccountPage title="Something went wrong">
      <p>Your trip is safe, but this screen stopped working. If you were sharing your location, it has paused. Reopen the trip and share again.</p>
      <Button onClick={reset}>Try again</Button>
      <a href={pagePath('/saved')} className="inline-flex min-h-11 items-center justify-center font-semibold text-brand-text">Open saved itinerary</a>
      <p className="text-sm text-muted">In an emergency, call 911.</p>
    </AccountPage>
  )
}
