'use client'

import { useEffect } from 'react'
import { IS_NATIVE } from '@/config/platform'

/** Registers the app-shell cache. Development builds skip it, since they change constantly. The phone apps already hold every file. */
export function OfflineSupport() {
  useEffect(() => {
    if (process.env.NODE_ENV === 'production' && !IS_NATIVE && 'serviceWorker' in navigator) void navigator.serviceWorker.register('/sw.js')
  }, [])
  return null
}
