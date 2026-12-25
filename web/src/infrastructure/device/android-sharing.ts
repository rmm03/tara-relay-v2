import { registerPlugin, type PluginListenerHandle } from '@capacitor/core'
import type { LocationProblem, PublisherEvents, SharingService } from '@/application/trip-session'
import type { Id } from '@/domain/trip'

/** What the Android service reports. Matches SharingService.java. */
type State = 'waiting' | 'publishing' | 'network' | 'ended' | Exclude<LocationProblem, 'unsupported'>
interface Report { sessionId: Id; state: State }

interface SharingPlugin {
  start(options: { url: string; key: string; sessionId: Id; token: string; hours: number }): Promise<void>
  stop(): Promise<void>
  /** Asks a running service to report. Nothing answers when there is none. */
  ask(): Promise<void>
  addListener(event: 'report', listener: (report: Report) => void): Promise<PluginListenerHandle>
}

const plugin = registerPlugin<SharingPlugin>('Sharing')
const ANSWER_MS = 2_000

export function createAndroidSharing({ url, key }: { url: string; key: string }): SharingService {
  /** Passes on this session's reports until stopped. */
  function follow(sessionId: Id, { onStatus, onEnded }: PublisherEvents, onFirst?: () => void) {
    let stopped = false
    const listening = plugin.addListener('report', (report) => {
      if (stopped || report.sessionId !== sessionId) return
      onFirst?.()
      if (report.state === 'ended') {
        unfollow()
        onEnded()
      } else if (report.state === 'waiting' || report.state === 'publishing') onStatus({ kind: report.state })
      else onStatus({ kind: 'problem', problem: report.state })
    })
    const unfollow = () => {
      stopped = true
      void listening.then((handle) => handle.remove()).catch(() => {})
    }
    return { listening, unfollow, stop: () => {
      if (stopped) return
      unfollow()
      void plugin.stop()
    } }
  }

  return {
    start({ sessionId, token, hours }, events) {
      const { listening, stop } = follow(sessionId, events)
      let stopped = false
      events.onStatus({ kind: 'waiting' })
      void listening
        // Stopping early must never leave the phone tracking.
        .then(() => (stopped ? undefined : plugin.start({ url, key, sessionId, token, hours })))
        .catch(() => { if (!stopped) events.onStatus({ kind: 'problem', problem: 'unavailable' }) })
      return () => {
        stopped = true
        stop()
      }
    },
    async resume(sessionId, events) {
      let answered: () => void = () => {}
      const answer = new Promise<true>((resolve) => { answered = () => resolve(true) })
      const { listening, unfollow, stop } = follow(sessionId, events, answered)
      await listening
      await plugin.ask()
      const running = await Promise.race([answer, new Promise<false>((resolve) => setTimeout(() => resolve(false), ANSWER_MS))])
      if (running) return stop
      unfollow()
      return null
    },
  }
}
