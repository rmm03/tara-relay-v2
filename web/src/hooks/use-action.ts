'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { toAppError, type AppError } from '@/application/errors'

/** Runs one async action at a time, exposing its pending and failed states. Resolves true on success. */
export function useAction() {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<AppError | null>(null)
  const busy = useRef(false)
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])

  const run = useCallback(async (action: () => Promise<unknown>): Promise<boolean> => {
    if (busy.current) return false
    busy.current = true
    setPending(true)
    setError(null)
    try {
      await action()
      return true
    } catch (cause) {
      if (mounted.current) setError(toAppError(cause))
      return false
    } finally {
      busy.current = false
      if (mounted.current) setPending(false)
    }
  }, [])

  return { run, pending, error }
}
