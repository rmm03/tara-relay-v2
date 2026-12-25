'use client'

import { AudioLines, Mic } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { useTrip } from '@/features/session/trip-context'
import { cn } from '@/lib/cn'

const MIN_HOLD_MS = 350

/**
 * Demo: shows the hold-to-talk interaction and records nothing.
 * Live: disabled with a reason, because voice needs a LiveKit server (M7).
 */
export function TalkButton({ className }: { className?: string }) {
  const { session, outbox } = useTrip()
  const startedAt = useRef<number | null>(null)
  const [talking, setTalking] = useState(false)

  const end = (cancelled: boolean) => {
    if (startedAt.current === null) return
    const held = performance.now() - startedAt.current
    startedAt.current = null
    setTalking(false)
    if (!cancelled && held >= MIN_HOLD_MS) void outbox.send(`Radio demo · ${Math.ceil(held / 1000)}s · No audio recorded`)
  }
  const begin = () => {
    startedAt.current ??= performance.now()
    setTalking(true)
  }
  // Losing focus always ends the transmission.
  useEffect(() => {
    const cancel = () => { startedAt.current = null; setTalking(false) }
    window.addEventListener('blur', cancel)
    return () => window.removeEventListener('blur', cancel)
  }, [])

  if (session.mode === 'live') return <Button disabled className={className} title="Voice is not available yet"><Mic size={19} aria-hidden />Voice coming later</Button>
  return (
    <Button
      variant={talking ? 'transmitting' : 'primary'}
      className={cn('touch-none select-none', className)}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); begin() }}
      onPointerUp={() => end(false)}
      onPointerCancel={() => end(true)}
      onKeyDown={(e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) begin() }}
      onKeyUp={(e) => { if (e.key === ' ' || e.key === 'Enter') end(false) }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {talking ? <AudioLines size={19} aria-hidden /> : <Mic size={19} aria-hidden />}
      {talking ? 'Demo · release' : 'Hold to talk'}
    </Button>
  )
}
