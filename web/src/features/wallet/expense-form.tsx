'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { ErrorText, Field, Select } from '@/components/ui/fields'
import { Sheet } from '@/components/ui/sheet'
import { parsePesos, sharesMatch, splitEqually } from '@/domain/money'
import { EXPENSE_CATEGORIES, type Centavos, type Expense, type ExpenseCategory, type Id } from '@/domain/trip'
import { useTrip } from '@/features/session/trip-context'
import { useAction } from '@/hooks/use-action'
import { formatCash } from '@/lib/format'

const toText = (amount: Centavos | undefined) => (amount ? (amount / 100).toFixed(2) : '')

function isEqualSplit({ amount, shares }: Expense): boolean {
  const values = Object.values(shares)
  return Math.max(...values) - Math.min(...values) <= 1 && sharesMatch(amount, shares)
}

export function ExpenseForm({ expense, onClose }: { expense: Expense | null; onClose: () => void }) {
  const { state, session, nameOf } = useTrip()
  // People who left can only appear on expenses they were already part of.
  const people = state.members.filter((m) => m.active || (expense && (m.id in expense.shares || m.id === expense.payerId))).map((m) => m.id)
  const [draft, setDraft] = useState(() => ({
    id: expense?.id ?? crypto.randomUUID(), revision: expense?.revision ?? 0, name: expense?.name ?? '', amount: toText(expense?.amount),
    category: expense?.category ?? ('Fuel' as ExpenseCategory), payerId: expense?.payerId ?? state.meId, custom: expense ? !isEqualSplit(expense) : false,
    included: expense ? Object.keys(expense.shares) : people, shares: Object.fromEntries(people.map((id) => [id, toText(expense?.shares[id])])) as Record<Id, string>,
  }))
  // One id per version of the form: retrying the same values cannot charge twice.
  const [requestId, setRequestId] = useState(() => crypto.randomUUID())
  const [problem, setProblem] = useState('')
  const { run, pending, error } = useAction()
  const edit = (change: Partial<typeof draft>) => { setDraft((d) => ({ ...d, ...change })); setRequestId(crypto.randomUUID()); setProblem('') }

  const amount = parsePesos(draft.amount)
  // Roster order, not click order, so leftover centavos always land on the same people.
  const included = people.filter((id) => draft.included.includes(id))

  function sharesFor(total: Centavos): Record<Id, Centavos> | null {
    if (!draft.custom) return included.length ? splitEqually(total, included) : null
    const entries = people.map((id) => [id, parsePesos(draft.shares[id] || '0')] as const)
    if (entries.some(([, share]) => share === null)) return null
    const shares = Object.fromEntries(entries.filter(([, share]) => share! > 0)) as Record<Id, Centavos>
    return sharesMatch(total, shares) ? shares : null
  }
  async function save() {
    if (!amount) return setProblem('Enter an amount above zero, such as 1800 or 1800.50.')
    const shares = sharesFor(amount)
    if (!shares) return setProblem(draft.custom ? `The shares must add up to ${formatCash(amount)}.` : 'Choose at least one person to split with.')
    const { id, revision, category, payerId } = draft
    if (await run(() => session.wallet.saveExpense({ id, revision, category, payerId, name: draft.name.trim(), amount, shares }, requestId))) onClose()
  }

  return (
    <Sheet title={expense ? 'Edit expense' : 'Add expense'} onClose={onClose}>
      <form className="grid gap-3.5" onSubmit={(e) => { e.preventDefault(); void save() }}>
        <Field label="Description" value={draft.name} onChange={(e) => edit({ name: e.target.value })} required pattern=".*\S.*" maxLength={65} />
        <Field label="Amount (₱)" inputMode="decimal" value={draft.amount} onChange={(e) => edit({ amount: e.target.value })} required />
        <div className="grid grid-cols-2 gap-3">
          <Select label="Category" value={draft.category} onChange={(e) => edit({ category: e.target.value as ExpenseCategory })} options={EXPENSE_CATEGORIES.map((c) => ({ value: c, label: c }))} />
          <Select label="Paid by" value={draft.payerId} onChange={(e) => edit({ payerId: e.target.value })} options={people.map((id) => ({ value: id, label: nameOf(id) }))} />
        </div>
        <Select label="Split" value={draft.custom ? 'custom' : 'equal'} onChange={(e) => edit({ custom: e.target.value === 'custom' })} options={[{ value: 'equal', label: 'Equally' }, { value: 'custom', label: 'Custom amounts' }]} />
        {draft.custom ? people.map((id) => <Field key={id} label={`${nameOf(id)} (₱)`} inputMode="decimal" value={draft.shares[id]} onChange={(e) => edit({ shares: { ...draft.shares, [id]: e.target.value } })} />) : (
          <fieldset>
            <legend className="text-sm font-semibold">Split with</legend>
            {people.map((id) => (
              <label key={id} className="flex min-h-11 items-center gap-3">
                <input type="checkbox" className="size-5 accent-brand" checked={included.includes(id)} onChange={(e) => edit({ included: e.target.checked ? [...included, id] : included.filter((x) => x !== id) })} />{nameOf(id)}
              </label>
            ))}
            {amount && included.length > 0 ? <p className="text-sm text-muted">About {formatCash(Math.round(amount / included.length))} each</p> : null}
          </fieldset>
        )}
        <ErrorText>{problem || error?.message}</ErrorText>
        <Button type="submit" disabled={pending}>{pending ? 'Saving…' : error?.retryable ? 'Try again' : 'Save expense'}</Button>
        {expense && <Button variant="textDanger" disabled={pending} onClick={async () => { if (await run(() => session.wallet.voidExpense(expense.id, expense.revision))) onClose() }}>Remove expense</Button>}
      </form>
    </Sheet>
  )
}
