import type { Centavos, Expense, Id, Settlement } from './trip'

/** Splits evenly; leftover centavos go one each to the earliest participants. */
export function splitEqually(amount: Centavos, participants: Id[]): Record<Id, Centavos> {
  if (!Number.isSafeInteger(amount) || amount <= 0) throw new RangeError('Amount must be a positive number of centavos')
  if (participants.length === 0) throw new RangeError('Choose at least one person')
  const base = Math.floor(amount / participants.length)
  const extra = amount % participants.length
  return Object.fromEntries(participants.map((id, i) => [id, base + (i < extra ? 1 : 0)]))
}

export function sharesMatch(amount: Centavos, shares: Record<Id, Centavos>): boolean {
  const values = Object.values(shares)
  return (
    values.length > 0 &&
    values.every((v) => Number.isSafeInteger(v) && v >= 0) &&
    values.reduce((a, b) => a + b, 0) === amount
  )
}

/** Paid minus allocated, plus confirmed transfers sent, minus confirmed received. Positive means owed money. */
export function balances(expenses: Expense[], settlements: Settlement[]): Record<Id, Centavos> {
  const net: Record<Id, Centavos> = {}
  const add = (id: Id, amount: Centavos) => {
    net[id] = (net[id] ?? 0) + amount
  }
  for (const expense of expenses) {
    add(expense.payerId, expense.amount)
    for (const [id, share] of Object.entries(expense.shares)) add(id, -share)
  }
  for (const s of settlements) {
    if (!s.confirmed) continue
    add(s.fromId, s.amount)
    add(s.toId, -s.amount)
  }
  return net
}

export interface Transfer {
  fromId: Id
  toId: Id
  amount: Centavos
}

/** A short list of transfers that clears every balance, largest debts first. */
export function suggestTransfers(net: Record<Id, Centavos>): Transfer[] {
  const bySize = (a: { left: number }, b: { left: number }) => b.left - a.left
  const entries = Object.entries(net)
  const debtors = entries.filter(([, v]) => v < 0).map(([id, v]) => ({ id, left: -v })).sort(bySize)
  const creditors = entries.filter(([, v]) => v > 0).map(([id, v]) => ({ id, left: v })).sort(bySize)
  const transfers: Transfer[] = []
  for (const debtor of debtors) {
    for (const creditor of creditors) {
      const amount = Math.min(debtor.left, creditor.left)
      if (amount === 0) continue
      transfers.push({ fromId: debtor.id, toId: creditor.id, amount })
      debtor.left -= amount
      creditor.left -= amount
    }
  }
  return transfers
}

export function totalOf(expenses: Pick<Expense, 'amount'>[]): Centavos {
  return expenses.reduce((sum, e) => sum + e.amount, 0)
}

/** Parses "1,800.50" to centavos without float arithmetic. Null when malformed. */
export function parsePesos(text: string): Centavos | null {
  const match = /^(\d{1,9})(?:\.(\d{1,2}))?$/.exec(text.replace(/[₱,\s]/g, ''))
  if (!match) return null
  return Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'))
}
