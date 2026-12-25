'use client'

import { AudioLines, Mic } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { useTrip } from '@/features/session/trip-context'
import { cn } from '@/lib/cn'
import { useRadio } from './use-radio'

const MIN_HOLD_MS = 350

/**
 * Demo: shows the interaction and records nothing. Live: opens the microphone
 * while held, once this person has joined the radio.
 */
export function TalkButton({ className }: { className?: string }) {
  const { session, outbox } = useTrip()
  const { radio, view } = useRadio()

  if (session.mode === 'demo') {
    return <HoldButton className={className} label="Hold to talk" activeLabel="Demo · release" onStart={() => {}} onEnd={(held) => { if (held >= MIN_HOLD_MS) void outbox.send(`Radio demo · ${Math.ceil(held / 1000)}s · No audio recorded`) }} />
  }
  if (!radio) return <Button disabled className={className} title="This app has no voice server"><Mic size={19} aria-hidden />Voice not set up</Button>
  if (view.status === 'off') return <Button className={className} onClick={() => void radio.join()}><Mic size={19} aria-hidden />Join radio</Button>
  if (view.status !== 'on') return <Button disabled className={className}><Mic size={19} aria-hidden />{view.status === 'joining' ? 'Joining…' : 'Reconnecting…'}</Button>
  return <HoldButton className={className} label="Hold to talk" activeLabel={view.talking ? 'Talking · release' : 'Opening microphone…'} onStart={() => void radio.talk(true)} onEnd={() => void radio.talk(false)} />
}

interface HoldProps {
  className?: string
  label: string
  activeLabel: string
  onStart: () => void
  /** Always called once per start. `held` is 0 when the hold was cancelled. */
  onEnd: (held: number) => void
}

function HoldButton({ className, label, activeLabel, onStart, onEnd }: HoldProps) {
  const startedAt = useRef<number | null>(null)
  const [holding, setHolding] = useState(false)
  const latestEnd = useRef(onEnd)
  useEffect(() => { latestEnd.current = onEnd })

  const end = (cancelled: boolean) => {
    if (startedAt.current === null) return
    const held = cancelled ? 0 : performance.now() - startedAt.current
    startedAt.current = null
    setHolding(false)
    latestEnd.current(held)
  }
  const begin = () => {
    if (startedAt.current !== null) return
    startedAt.current = performance.now()
    setHolding(true)
    onStart()
  }
  // Losing focus, hiding the page or leaving this screen always ends the transmission.
  useEffect(() => {
    const cancel = () => {
      if (startedAt.current === null) return
      startedAt.current = null
      setHolding(false)
      latestEnd.current(0)
    }
    const onHide = () => { if (document.hidden) cancel() }
    window.addEventListener('blur', cancel)
    document.addEventListener('visibilitychange', onHide)
    return () => {
      window.removeEventListener('blur', cancel)
      document.removeEventListener('visibilitychange', onHide)
      cancel()
    }
  }, [])

  return (
    <Button
      variant={holding ? 'transmitting' : 'primary'}
      className={cn('touch-none select-none', className)}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); begin() }}
      onPointerUp={() => end(false)}
      onPointerCancel={() => end(true)}
      onKeyDown={(e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) begin() }}
      onKeyUp={(e) => { if (e.key === ' ' || e.key === 'Enter') end(false) }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {holding ? <AudioLines size={19} aria-hidden /> : <Mic size={19} aria-hidden />}
      {holding ? activeLabel : label}
    </Button>
  )
}
