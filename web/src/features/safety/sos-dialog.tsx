'use client'

import { Phone, Siren } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { ErrorText } from '@/components/ui/fields'
import { Sheet } from '@/components/ui/sheet'
import { ALERTS } from '@/features/connect/alert-kinds'
import { useConvoy, useTrip } from '@/features/session/trip-context'
import { formatAge } from '@/lib/format'

/** Philippine national emergency hotline. */
export function EmergencyCall() {
  return <a href="tel:911" className="flex min-h-12 items-center justify-center gap-2 rounded-[15px] border border-line font-semibold"><Phone size={18} aria-hidden />Call 911 from this phone</a>
}

export function SosDialog({ onClose }: { onClose: () => void }) {
  const { state, nameOf, outbox, session } = useTrip()
  const { mine } = useConvoy()
  const [result, setResult] = useState<'idle' | 'sending' | 'sent' | 'failed'>('idle')
  const recipients = state.members.filter((m) => m.active && m.id !== state.meId)
  const failed = outbox.entries.findLast((e) => e.alert === 'sos' && e.error)
  const demo = session.mode === 'demo'

  async function send() {
    setResult('sending')
    const sent = failed ? await outbox.retry(failed.id) : await outbox.send(ALERTS.sos.text, 'sos')
    setResult(sent ? 'sent' : 'failed')
  }

  if (result === 'sent') {
    return (
      <Sheet title={demo ? 'Demo SOS posted' : 'SOS sent to your group'} onClose={onClose}>
        <div className="grid gap-3">
          <p>{demo ? 'It was added to the demo chat only.' : 'Watch Connect to see who has acknowledged it. Emergency services have not been contacted.'}</p>
          <EmergencyCall />
        </div>
      </Sheet>
    )
  }
  return (
    <Sheet title={demo ? 'SOS preview' : 'Send SOS'} onClose={onClose}>
      <div className="grid gap-3.5">
        <p>{recipients.length === 0 ? 'No one else is on this trip, so no one would receive this.' : <>This alerts <b>{recipients.map((m) => nameOf(m.id)).join(', ')}</b>{demo && ' in the demo chat only'}.</>}</p>
        <p className="text-sm text-muted">
          {mine?.fix ? `They can see your location from ${formatAge(mine.ageMs ?? 0)}.` : 'You are not sharing your location, so tell them where you are.'}
          {' '}This does <b>not</b> contact emergency services.
        </p>
        {result === 'failed' && <ErrorText>SOS was not sent. {failed?.error?.message} It will not send by itself later.</ErrorText>}
        <Button variant="danger" disabled={result === 'sending' || recipients.length === 0} onClick={send}><Siren size={20} aria-hidden />{result === 'sending' ? 'Sending…' : result === 'failed' ? 'Try again' : demo ? 'Post demo SOS' : 'Send SOS to group'}</Button>
        <EmergencyCall />
      </div>
    </Sheet>
  )
}
