'use client'

import { useEffect } from 'react'

/** Registers the app-shell cache. Development builds skip it, since they change constantly. */
export function OfflineSupport() {
  useEffect(() => {
    if (process.env.NODE_ENV === 'production' && 'serviceWorker' in navigator) void navigator.serviceWorker.register('/sw.js')
  }, [])
  return null
}
