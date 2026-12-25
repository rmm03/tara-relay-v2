'use client'

import { Send } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Sheet } from '@/components/ui/sheet'
import { answer } from '@/domain/assistant'
import { balances, totalOf } from '@/domain/money'
import { nextStop } from '@/domain/schedule'
import { useConvoy, useTrip } from '@/features/session/trip-context'
import { useFuel } from '@/features/trips/use-fuel'
import { cn } from '@/lib/cn'
import { formatCash, formatDistance } from '@/lib/format'

const SUGGESTIONS = ['Who’s behind?', 'Fuel needed?', 'Trip spending?', 'Next stop?']

export function TakumiDialog({ onClose }: { onClose: () => void }) {
  const { state, nameOf, clock } = useTrip()
  const { statuses } = useConvoy()
  const { estimate } = useFuel()
  const [log, setLog] = useState<{ mine: boolean; text: string }[]>([{ mine: false, text: 'What would you like to check?' }])
  const [text, setText] = useState('')

  function ask(question: string) {
    const reply = answer(
      question,
      { statuses, nextStop: nextStop(state.stops), spent: totalOf(state.expenses), expenseCount: state.expenses.length, myBalance: balances(state.expenses, state.settlements)[state.meId] ?? 0, fuel: estimate },
      { nameOf, clock, cash: formatCash, distance: formatDistance },
    )
    setLog((l) => [...l, { mine: true, text: question }, { mine: false, text: reply }])
  }
  function submit(e: FormEvent) {
    e.preventDefault()
    if (!text.trim()) return
    ask(text.trim())
    setText('')
  }
  return (
    <Sheet title="Ask Takumi" onClose={onClose}>
      <p className="mb-3 text-sm text-muted">Calculated on this device from your trip data. Takumi only reads: it cannot send alerts, pay or change the trip.</p>
      <div role="log" className="mb-3 flex max-h-[38dvh] flex-col gap-2 overflow-y-auto">
        {log.map((m, i) => <p key={i} className={cn('max-w-[88%] rounded-2xl px-3.5 py-2.5 text-[0.94rem] break-words', m.mine ? 'self-end bg-brand text-white' : 'self-start bg-sunken')}>{m.text}</p>)}
      </div>
      <div className="mb-3 flex flex-wrap gap-2">
        {SUGGESTIONS.map((s) => <Button key={s} variant="outline" className="rounded-full text-sm" onClick={() => ask(s)}>{s}</Button>)}
      </div>
      <form className="flex gap-2" onSubmit={submit}>
        <input value={text} onChange={(e) => setText(e.target.value)} aria-label="Ask about your trip" placeholder="Ask about your trip" maxLength={200} className="min-h-12 min-w-0 flex-1 rounded-xl border border-line bg-page px-3 text-base" />
        <Button type="submit" aria-label="Ask"><Send size={18} /></Button>
      </form>
    </Sheet>
  )
}
