import type { Room } from 'livekit-client'
import { AppError, toAppError } from '@/application/errors'
import type { Radio, RadioView } from '@/application/radio'

interface Options {
  url: string
  /** A pass for the trip's current room. Rejects with AppError. */
  getToken: () => Promise<string>
}

export interface ManagedRadio extends Radio {
  /** Moves to the trip's new room, because someone left the old one. */
  changeRoom(): void
}

const OFF: RadioView = { status: 'off', talkers: [], talking: false, error: null }

export function createRadio({ url, getToken }: Options): ManagedRadio {
  let view = OFF
  let room: Room | null = null
  /** Changes on every join and leave, so an attempt overtaken by a newer one gives up. */
  let attempt = 0
  let wantsToTalk = false
  /** Audio players on the page, by track. Kept here because LiveKit forgets them when a room closes. */
  const players = new Map<object, HTMLMediaElement>()
  const listeners = new Set<() => void>()
  const set = (next: Partial<RadioView>) => {
    view = { ...view, ...next }
    listeners.forEach((listener) => listener())
  }

  function hangUp() {
    attempt++
    wantsToTalk = false
    const old = room
    room = null
    players.forEach((player) => player.remove())
    players.clear()
    void old?.disconnect()
  }

  async function connect(status: 'joining' | 'reconnecting') {
    hangUp()
    const mine = attempt
    set({ status, talkers: [], talking: false, error: null })
    try {
      // Loaded on demand: most visits never use the radio.
      const [{ Room, RoomEvent, Track }, token] = await Promise.all([import('livekit-client'), getToken()])
      if (mine !== attempt) return
      const next = new Room({ publishDefaults: { stopMicTrackOnMute: true, dtx: true }, audioCaptureDefaults: { echoCancellation: true, noiseSuppression: true } })
      const current = () => room === next
      const showTalkers = () => { if (current()) set({ talkers: [...next.remoteParticipants.values()].filter((p) => p.isMicrophoneEnabled).map((p) => p.identity) }) }
      next
        .on(RoomEvent.TrackSubscribed, (track) => {
          if (track.kind !== Track.Kind.Audio || !current()) return
          const player = track.attach()
          player.hidden = true
          document.body.append(player)
          players.set(track, player)
          showTalkers()
        })
        .on(RoomEvent.TrackUnsubscribed, (track) => {
          track.detach()
          players.get(track)?.remove()
          players.delete(track)
          showTalkers()
        })
        .on(RoomEvent.TrackMuted, showTalkers)
        .on(RoomEvent.TrackUnmuted, showTalkers)
        .on(RoomEvent.ParticipantDisconnected, showTalkers)
        .on(RoomEvent.Reconnecting, () => { if (current()) { stopTalking(); set({ status: 'reconnecting' }) } })
        .on(RoomEvent.Reconnected, () => { if (current()) set({ status: 'on' }) })
        .on(RoomEvent.Disconnected, () => {
          if (!current()) return
          hangUp()
          set({ ...OFF, error: new AppError('NETWORK') })
        })
      room = next
      await next.connect(url, token)
      if (mine !== attempt) return void next.disconnect()
      await next.startAudio()
      if (current()) set({ status: 'on' })
    } catch (error) {
      if (mine !== attempt) return
      hangUp()
      set({ ...OFF, error: error instanceof AppError ? error : new AppError('NETWORK') })
    }
  }

  function stopTalking() {
    wantsToTalk = false
    set({ talking: false })
    void room?.localParticipant.setMicrophoneEnabled(false).catch(() => {})
  }

  return {
    getView: () => view,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    join: () => (view.status === 'off' ? connect('joining') : Promise.resolve()),
    leave() {
      hangUp()
      set(OFF)
    },
    changeRoom() {
      if (view.status !== 'off') void connect('reconnecting')
    },
    async talk(on) {
      if (!on) return stopTalking()
      const active = room
      if (!active || view.status !== 'on' || wantsToTalk) return
      wantsToTalk = true
      set({ error: null })
      try {
        await active.localParticipant.setMicrophoneEnabled(true)
        // Released, or moved room, while the microphone was opening.
        if (!wantsToTalk || room !== active) await active.localParticipant.setMicrophoneEnabled(false)
        else set({ talking: true })
      } catch (error) {
        if (room !== active) return
        stopTalking()
        const refused = error instanceof DOMException && error.name === 'NotAllowedError'
        set({ error: refused ? new AppError('MICROPHONE_DENIED') : error instanceof DOMException ? new AppError('MICROPHONE_UNAVAILABLE') : toAppError(error) })
      }
    },
  }
}
