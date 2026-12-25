'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Empty } from '@/components/ui/card'
import { ErrorText } from '@/components/ui/fields'
import { Sheet } from '@/components/ui/sheet'
import { balances, suggestTransfers, type Transfer } from '@/domain/money'
import { useTrip } from '@/features/session/trip-context'
import { useAction } from '@/hooks/use-action'
import { formatCash } from '@/lib/format'

/** Records transfers made elsewhere. No money moves through this app. */
export function SettleDialog({ onClose }: { onClose: () => void }) {
  const { state, nameOf } = useTrip()
  const transfers = suggestTransfers(balances(state.expenses, state.settlements))
  return (
    <Sheet title="Settle up" onClose={onClose}>
      <p className="mb-3 text-sm text-muted">Pay each other by cash, GCash or Maya outside this app, then record it here. A balance changes only after the person paid confirms it. TaraRelay never moves money.</p>
      {transfers.length === 0 && <Empty>Everyone is settled up.</Empty>}
      {transfers.map((t) => <TransferRow key={`${t.fromId}-${t.toId}`} transfer={t} from={nameOf(t.fromId)} to={nameOf(t.toId)} />)}
    </Sheet>
  )
}

function TransferRow({ transfer, from, to }: { transfer: Transfer; from: string; to: string }) {
  const { state, session } = useTrip()
  const [id] = useState(() => crypto.randomUUID())
  const { run, pending, error } = useAction()
  const mine = transfer.fromId === state.meId
  const waiting = state.settlements.some((s) => !s.confirmed && s.fromId === transfer.fromId && s.toId === transfer.toId)
  return (
    <div className="grid gap-2 border-line py-3 not-first:border-t">
      <div className="flex items-center justify-between gap-3">
        <span className="min-w-0 break-words"><b>{from}</b> {mine ? 'pay' : 'pays'} <b>{to}</b></span>
        <b>{formatCash(transfer.amount)}</b>
      </div>
      {waiting ? <p className="text-sm text-muted">Recorded. Waiting for {to === 'You' ? 'you' : to} to confirm.</p>
        : mine && <Button variant="soft" disabled={pending} onClick={() => run(() => session.wallet.recordSettlement(id, transfer.toId, transfer.amount))}>I paid this</Button>}
      <ErrorText>{error?.message}</ErrorText>
    </div>
  )
}
