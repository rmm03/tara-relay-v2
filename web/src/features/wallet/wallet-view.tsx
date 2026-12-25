'use client'

import { BedDouble, Fuel, Plus, ReceiptText, Tickets, UserRound, Utensils, type LucideIcon } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, Columns, Empty, Page, Row, Stack } from '@/components/ui/card'
import { ErrorText } from '@/components/ui/fields'
import { balances, totalOf } from '@/domain/money'
import { EXPENSE_CATEGORIES, type Expense, type ExpenseCategory } from '@/domain/trip'
import { useTrip } from '@/features/session/trip-context'
import { useAction } from '@/hooks/use-action'
import { formatCash } from '@/lib/format'
import { ExpenseForm } from './expense-form'
import { SettleDialog } from './settle-dialog'

const ICONS: Record<ExpenseCategory, LucideIcon> = { Fuel, Tolls: Tickets, Food: Utensils, Stay: BedDouble, Other: ReceiptText }

export function WalletView() {
  const { state, session, nameOf } = useTrip()
  const { expenses, settlements, members, meId } = state
  const [editing, setEditing] = useState<Expense | 'new' | null>(null)
  const [settling, setSettling] = useState(false)
  const { run, pending, error } = useAction()
  const net = balances(expenses, settlements)
  const myShare = expenses.reduce((sum, e) => sum + (e.shares[meId] ?? 0), 0)
  // Someone who left still appears while money is owed.
  const shown = members.filter((m) => m.active || (net[m.id] ?? 0) !== 0)

  return (
    <Page title="Wallet" action={<Button variant="soft" onClick={() => setEditing('new')}><Plus size={17} aria-hidden />Add expense</Button>}>
      <Columns>
        <Stack>
          <section className="rounded-[22px] bg-[#2346cd] p-5 text-white">
            <p className="text-sm text-[#d7e3ff]">Total trip expenses</p>
            <p className="text-[2.2rem] font-bold tracking-tight">{formatCash(totalOf(expenses))}</p>
            <div className="mt-2 flex items-end justify-between gap-3">
              <div><p className="text-sm text-[#d7e3ff]">Your share</p><p className="text-lg font-bold">{formatCash(myShare)}</p></div>
              <Button variant="inverse" onClick={() => setSettling(true)}>Settle up</Button>
            </div>
          </section>
          <Card title="Balances">
            {shown.map((m) => {
              const amount = net[m.id] ?? 0
              return <Row key={m.id} icon={UserRound} tone={amount < 0 ? 'orange' : 'green'} title={nameOf(m.id)} detail={amount > 0 ? 'Gets back' : amount < 0 ? 'Owes' : 'Settled'} end={<b className="shrink-0">{formatCash(Math.abs(amount))}</b>} />
            })}
          </Card>
          {settlements.length > 0 && (
            <Card title="Settlements">
              {settlements.map((s) => (
                <Row key={s.id} icon={ReceiptText} tone={s.confirmed ? 'green' : 'orange'} title={`${nameOf(s.fromId)} to ${nameOf(s.toId)}`} detail={`${formatCash(s.amount)} · ${s.confirmed ? 'Confirmed' : `Waiting for ${s.toId === meId ? 'you' : nameOf(s.toId)} to confirm`}`}
                  end={!s.confirmed && (s.toId === meId || session.mode === 'demo') && <Button variant="soft" disabled={pending} onClick={() => run(() => session.wallet.confirmSettlement(s.id))}>{s.toId === meId ? 'I received it' : 'Simulate confirm'}</Button>} />
              ))}
              <ErrorText>{error?.message}</ErrorText>
            </Card>
          )}
        </Stack>
        <Stack>
          <Card title="Expenses">
            {expenses.length === 0 && <Empty>No expenses yet.</Empty>}
            {expenses.map((e) => <Row key={e.id} icon={ICONS[e.category]} title={e.name} detail={`${e.category} · Paid by ${nameOf(e.payerId)}`} end={<b className="shrink-0">{formatCash(e.amount)}</b>} onClick={() => setEditing(e)} />)}
          </Card>
          <Card title="Breakdown">
            <dl>{EXPENSE_CATEGORIES.map((c) => <div key={c} className="flex justify-between py-1.5"><dt className="text-sm text-muted">{c}</dt><dd className="font-bold">{formatCash(totalOf(expenses.filter((e) => e.category === c)))}</dd></div>)}</dl>
          </Card>
        </Stack>
      </Columns>
      {editing && <ExpenseForm expense={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      {settling && <SettleDialog onClose={() => setSettling(false)} />}
    </Page>
  )
}
