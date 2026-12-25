'use client'

import { Bell } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { Push, PushState } from '@/application/push'
import { Button } from '@/components/ui/button'
import { Card, Row } from '@/components/ui/card'
import { ErrorText } from '@/components/ui/fields'
import { useAction } from '@/hooks/use-action'

const DETAIL: Record<PushState, string> = {
  on: 'This device tells you when someone on your trips sends an alert.',
  off: 'Get alerts from your trips when the app is closed. They show the sender, the alert and the trip name, even on a locked screen.',
  blocked: 'Notifications are blocked. Allow them for TaraRelay in this device’s settings.',
  unsupported: 'Not available in this browser. On an iPhone, add TaraRelay to your home screen and open it from there.',
}

export function PushCard({ push }: { push: Push }) {
  const [state, setState] = useState<PushState | null>(null)
  const { run, pending, error } = useAction()
  useEffect(() => {
    let current = true
    push.state().then((s) => { if (current) setState(s) }, () => { if (current) setState('off') })
    return () => { current = false }
  }, [push])
  if (!state) return null
  return (
    <Card>
      <Row icon={Bell} title="Alert notifications" detail={DETAIL[state]} end={
        state === 'on' ? <Button variant="soft" disabled={pending} onClick={() => run(async () => { setState('off'); await push.disable() })}>Turn off</Button>
          : state === 'off' ? <Button variant="soft" disabled={pending} onClick={() => run(async () => setState(await push.enable()))}>Turn on</Button> : undefined
      } />
      <ErrorText>{error?.message}</ErrorText>
    </Card>
  )
}
