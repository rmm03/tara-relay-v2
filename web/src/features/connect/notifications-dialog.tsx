'use client'

import type { TripState } from '@/application/trip-session'
import { Button } from '@/components/ui/button'
import { Empty, Row } from '@/components/ui/card'
import { ErrorText } from '@/components/ui/fields'
import { Sheet } from '@/components/ui/sheet'
import { useTrip } from '@/features/session/trip-context'
import { useAction } from '@/hooks/use-action'
import { ALERTS } from './alert-kinds'

/** Alerts from others that I have not acknowledged yet. */
export const unseenAlerts = (state: TripState) => state.messages.filter((m) => m.alert && m.authorId !== state.meId && !m.acknowledgedBy.includes(state.meId))

export function NotificationsDialog({ onClose }: { onClose: () => void }) {
  const { state, session, nameOf, clock } = useTrip()
  const { run, pending, error } = useAction()
  const waiting = unseenAlerts(state).reverse()
  return (
    <Sheet title="Notifications" onClose={onClose}>
      {waiting.length === 0 && <Empty>No alerts are waiting for you.</Empty>}
      {waiting.map((m) => (
        <Row key={m.id} icon={ALERTS[m.alert!].icon} tone={ALERTS[m.alert!].tone} title={m.text} detail={`${nameOf(m.authorId)} · ${clock(m.sentAt)}`}
          end={<Button variant="soft" disabled={pending} onClick={() => run(() => session.chat.acknowledge(m.id))}>Got it</Button>} />
      ))}
      <ErrorText>{error?.message}</ErrorText>
    </Sheet>
  )
}
