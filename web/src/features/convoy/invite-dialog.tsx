'use client'

import { Copy } from 'lucide-react'
import qrcode from 'qrcode-generator'
import { useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { ErrorText } from '@/components/ui/fields'
import { Sheet } from '@/components/ui/sheet'
import { siteOrigin } from '@/config/platform'
import { canManageTrip } from '@/domain/permissions'
import { useTrip } from '@/features/session/trip-context'
import { useAction } from '@/hooks/use-action'

/** The code sits after #, which browsers never send, so it stays out of server logs. */
const joinLink = (code: string) => `${siteOrigin()}/#join=${code}`

export function InviteDialog({ onClose }: { onClose: () => void }) {
  const { session, me, state } = useTrip()
  const [code, setCode] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const { run, pending, error } = useAction()
  const demo = session.mode === 'demo'

  return (
    <Sheet title="Invite members" onClose={onClose}>
      <div className="grid gap-3.5 text-center">
        {!canManageTrip(me) ? <p>Ask the trip organizer for an invite.</p> : state.trip.status === 'ended' ? <p>This trip has ended, so no one new can join.</p> : code ? (
          <>
            {!demo && <QrCode text={joinLink(code)} />}
            <p className="font-mono text-[1.7rem] font-bold tracking-widest">{code}</p>
            <p className="text-sm text-muted">{demo ? 'Sample code. The demo cannot connect to other devices.' : 'Works for 3 days and up to 20 people. Making a new code cancels this one.'}</p>
            <Button onClick={() => run(async () => { await navigator.clipboard.writeText(demo ? code : joinLink(code)); setCopied(true) })}><Copy size={17} aria-hidden />{copied ? 'Copied' : demo ? 'Copy code' : 'Copy link'}</Button>
          </>
        ) : (
          <>
            <p className="text-left">Create a code to let people into this trip. They will see the roster, chat, expenses and any shared locations. Any earlier code stops working.</p>
            <Button disabled={pending} onClick={() => run(async () => setCode(await session.convoy.createInvite()))}>{pending ? 'Creating…' : 'Create invite'}</Button>
          </>
        )}
        <ErrorText>{error?.message}</ErrorText>
      </div>
    </Sheet>
  )
}

function QrCode({ text }: { text: string }) {
  const { path, size } = useMemo(() => {
    const qr = qrcode(0, 'M')
    qr.addData(text)
    qr.make()
    const count = qr.getModuleCount()
    let d = ''
    for (let y = 0; y < count; y++) for (let x = 0; x < count; x++) if (qr.isDark(y, x)) d += `M${x + 4} ${y + 4}h1v1h-1z`
    return { path: d, size: count + 8 }
  }, [text])
  // Always dark on white: many scanners cannot read inverted codes.
  return <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label="QR code to join this trip" className="mx-auto w-52 rounded-xl" shapeRendering="crispEdges"><rect width={size} height={size} fill="#fff" /><path d={path} fill="#182037" /></svg>
}
