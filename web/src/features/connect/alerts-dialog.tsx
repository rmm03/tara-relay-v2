'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { IconTile } from '@/components/ui/card'
import { ErrorText } from '@/components/ui/fields'
import { Sheet } from '@/components/ui/sheet'
import type { AlertKind } from '@/domain/trip'
import { useTrip } from '@/features/session/trip-context'
import { ALERTS, QUICK_ALERTS } from './alert-kinds'

export function AlertsDialog({ onClose }: { onClose: () => void }) {
  const { outbox, session, view } = useTrip()
  const [confirming, setConfirming] = useState(false)
  const [sending, setSending] = useState(false)
  const [failed, setFailed] = useState(false)

  async function send(kind: AlertKind) {
    setSending(true)
    const sent = await outbox.send(ALERTS[kind].text, kind)
    setSending(false)
    if (sent) onClose()
    else setFailed(true)
  }

  if (failed) {
    return (
      <Sheet title="Alert not sent" onClose={onClose}>
        <ErrorText>{outbox.entries.at(-1)?.error?.message ?? 'Your convoy has not seen this alert.'}</ErrorText>
        <p className="mt-3 text-sm text-muted">It is waiting in Connect, where you can retry or discard it. It will not send by itself.</p>
      </Sheet>
    )
  }
  if (confirming) {
    return (
      <Sheet title="Emergency stop" onClose={onClose}>
        <div className="grid gap-3">
          <p>Ask everyone in the convoy to stop when it is safe?</p>
          <Button variant="danger" disabled={sending} onClick={() => send('emergency_stop')}>{sending ? 'Sending…' : 'Send emergency stop'}</Button>
          <Button variant="soft" onClick={() => setConfirming(false)}>Back</Button>
        </div>
      </Sheet>
    )
  }
  return (
    <Sheet title="Quick alerts" onClose={onClose}>
      <p className="mb-3 text-sm text-muted">{session.mode === 'demo' ? 'Posts to the demo chat on this device.' : 'Everyone on the trip sees this and can acknowledge it.'}{view.connection === 'offline' && ' You are offline.'}</p>
      <div className="grid grid-cols-2 gap-3">
        {QUICK_ALERTS.map((kind) => (
          <button key={kind} type="button" disabled={sending} onClick={() => (kind === 'emergency_stop' ? setConfirming(true) : void send(kind))} className="grid content-start justify-items-start gap-2 rounded-[17px] border border-line p-3.5 text-left disabled:opacity-50">
            <IconTile icon={ALERTS[kind].icon} tone={ALERTS[kind].tone} />
            <b className="text-[0.96rem]">{ALERTS[kind].name}</b>
            <span className="text-[0.84rem] text-muted">{ALERTS[kind].text}</span>
          </button>
        ))}
      </div>
    </Sheet>
  )
}
