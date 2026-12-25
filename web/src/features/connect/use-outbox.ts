'use client'

import { useCallback, useState } from 'react'
import { toAppError, type AppError } from '@/application/errors'
import type { OutgoingMessage, TripSession } from '@/application/trip-session'
import type { AlertKind, Id } from '@/domain/trip'

export interface OutboxEntry extends OutgoingMessage {
  /** Null while sending. */
  error: AppError | null
}

export interface Outbox {
  entries: OutboxEntry[]
  send: (text: string, alert?: AlertKind | null) => Promise<boolean>
  retry: (id: Id) => Promise<boolean>
  discard: (id: Id) => void
}

/**
 * Messages not yet accepted by the server. A failed one waits for the person
 * to press Retry: nothing here is ever re-sent on its own, least of all an SOS.
 */
export function useOutbox(session: TripSession): Outbox {
  const [entries, setEntries] = useState<OutboxEntry[]>([])
  const discard = useCallback((id: Id) => setEntries((all) => all.filter((e) => e.id !== id)), [])

  const deliver = useCallback(async (message: OutgoingMessage) => {
    const put = (error: AppError | null) =>
      setEntries((all) => (all.some((e) => e.id === message.id) ? all.map((e) => (e.id === message.id ? { ...message, error } : e)) : [...all, { ...message, error }]))
    put(null)
    try {
      await session.chat.send(message)
      discard(message.id)
      return true
    } catch (cause) {
      put(toAppError(cause))
      return false
    }
  }, [session, discard])

  const send = useCallback((text: string, alert: AlertKind | null = null) => deliver({ id: crypto.randomUUID(), text, alert, composedAt: session.now() }), [deliver, session])

  const retry = useCallback(async (id: Id) => {
    const entry = entries.find((e) => e.id === id)
    // Same id, so the server stores it once. New time, because pressing Retry is a fresh decision.
    return entry?.error ? deliver({ id, text: entry.text, alert: entry.alert, composedAt: session.now() }) : false
  }, [deliver, entries, session])

  return { entries, send, retry, discard }
}
