import type { SupabaseClient } from '@supabase/supabase-js'
import { AppError, toAppError } from '@/application/errors'
import { startLocationPublisher } from '@/application/location-publisher'
import { MAX_PHOTOS_EACH, type LocationReading, type LocationSource, type PublisherEvents, type PublisherStatus, type SharingService, type TripSession, type TripState, type TripView } from '@/application/trip-session'
import { supersedes } from '@/domain/tracking'
import type { Id, PositionFix } from '@/domain/trip'
import { createRadio } from '@/infrastructure/livekit/radio'
import { rpc } from './client'
import { photoFiles } from './photo-files'
import { parseSnapshot } from './snapshot'

/** Bursts of change hints collapse into one refetch per window. */
const REFRESH_WINDOW_MS = 1_000
/** Safety net for missed hints. */
const POLL_MS = 20_000

const NOTHING: TripView = { state: null, connection: 'connecting', accessLost: false, lastSyncedAt: null }

export function openLiveSession(client: SupabaseClient, tripId: Id, source: LocationSource, service: SharingService | null, voiceUrl: string | null): TripSession {
  let view = NOTHING
  let clockOffset = 0
  let closed = false
  let publisher: { stop: () => void; status: PublisherStatus } | null = null
  let resumeChecked = false
  /** While waiting to hear from a service started before this page opened. Stops the service too. */
  let stopLooking: (() => void) | null = null
  let requested = 0
  let applied = 0
  let scheduled: ReturnType<typeof setTimeout> | null = null
  const listeners = new Set<() => void>()
  const files = photoFiles(client, tripId)
  const now = () => Date.now() + clockOffset
  const radio = voiceUrl ? createRadio({ url: voiceUrl, getToken: async () => String(await rpc(client, 'voice_token', { p_trip_id: tripId })) }) : undefined

  const set = (next: Partial<TripView>) => {
    if (closed) return
    view = { ...view, ...next }
    listeners.forEach((listener) => listener())
  }

  function stopPublisher() {
    stopLooking?.()
    stopLooking = null
    publisher?.stop()
    publisher = null
  }

  async function refresh(): Promise<void> {
    const request = ++requested
    const sentAt = Date.now()
    try {
      const snapshot = parseSnapshot(await rpc(client, 'get_trip_snapshot', { p_trip_id: tripId }))
      if (closed || request < applied) return // a newer answer already landed
      applied = request
      files.keepOnly(new Set(snapshot?.state.photos.map((p) => p.id)))
      if (!snapshot) {
        stopPublisher()
        radio?.leave()
        return set({ state: null, accessLost: true, connection: 'online' })
      }
      // Half the round trip approximates when the server read its clock.
      clockOffset = snapshot.serverNow - (sentAt + Date.now()) / 2
      const { state } = snapshot
      if (state.trip.status === 'ended') radio?.leave()
      else if (someoneLeft(view.state, state)) radio?.changeRoom()
      set({ state: { ...state, positions: keepNewest(state, view.state) }, connection: 'online', accessLost: false, lastSyncedAt: snapshot.serverNow })
      resumeSharing(state)
    } catch (error) {
      if (request >= applied) set({ connection: toAppError(error).code === 'NETWORK' ? 'offline' : view.connection })
      if (!(error instanceof AppError)) throw error
    }
  }

  function refreshSoon() {
    scheduled ??= setTimeout(() => {
      scheduled = null
      void refresh()
    }, REFRESH_WINDOW_MS)
  }

  /** Runs a mutation, then waits until its result is visible here. */
  async function act(name: string, args: Record<string, unknown> = {}): Promise<unknown> {
    try {
      const result = await rpc(client, name, { p_trip_id: tripId, ...args })
      await refresh()
      return result
    } catch (error) {
      const failure = toAppError(error)
      // Show the version that won, so the person can review it.
      if (failure.code === 'CONFLICT') await refresh()
      if (failure.code === 'NETWORK') set({ connection: 'offline' })
      throw failure
    }
  }
  const run = async (name: string, args?: Record<string, unknown>) => void (await act(name, args))

  const channel = client
    .channel(`trip:${tripId}`, { config: { private: true } })
    .on('broadcast', { event: 'changed' }, refreshSoon)
    .subscribe((status) => {
      if (status === 'SUBSCRIBED') refreshSoon()
    })
  const poll = setInterval(refreshSoon, POLL_MS)
  const goOffline = () => set({ connection: 'offline' })
  window.addEventListener('online', refreshSoon)
  window.addEventListener('offline', goOffline)
  document.addEventListener('visibilitychange', refreshSoon)
  void refresh()

  async function startSharing(hours: number) {
    stopPublisher()
    const { id } = (await act('start_sharing', { p_hours: hours })) as { id: Id }
    const { current, events } = newPublisher()
    publisher = current
    try {
      if (service) {
        const token = String(await rpc(client, 'create_publish_token', { p_session_id: id }))
        if (closed || publisher !== current) return
        current.stop = service.start({ sessionId: id, token, hours }, events)
      } else current.stop = startLocationPublisher({ source, now, ...events, publish: (reading, seq) => publish(id, reading, seq) })
    } catch (error) {
      if (publisher === current) publisher = null
      set({})
      throw error
    }
    if (closed || publisher !== current) current.stop()
  }

  function newPublisher() {
    const current = { stop: () => {}, status: { kind: 'waiting' } as PublisherStatus }
    const events: PublisherEvents = {
      onStatus: (status) => {
        current.status = status
        set({})
      },
      onEnded: () => {
        if (publisher === current) publisher = null
        refreshSoon()
      },
    }
    return { current, events }
  }

  /** The phone may have closed this page while its service kept sharing. Looked for once, when the trip opens. */
  function resumeSharing(state: TripState) {
    if (!service || resumeChecked) return
    resumeChecked = true
    const mine = state.vehicles.find((v) => v.driverId === state.meId)
    const active = state.sharing.find((s) => s.vehicleId === mine?.id)
    if (!active || publisher) return
    const { current, events } = newPublisher()
    current.stop = service.resume(active.id, events, () => {
      stopLooking = null
      publisher = current
      set({})
    })
    stopLooking = current.stop
  }

  async function publish(sessionId: Id, reading: LocationReading, seq: number) {
    await rpc(client, 'publish_position', {
      p_session_id: sessionId, p_seq: seq, p_lat: reading.location.lat, p_lng: reading.location.lng, p_accuracy_m: reading.accuracyM,
      p_speed_mps: reading.speedMps, p_heading_deg: reading.headingDeg, p_captured_at: new Date(reading.capturedAt + clockOffset).toISOString(),
    })
  }

  return {
    mode: 'live',
    getView: () => view,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    now,
    radio,
    getPublisherStatus: () => publisher?.status ?? null,
    close() {
      closed = true
      stopPublisher()
      radio?.leave()
      clearInterval(poll)
      if (scheduled) clearTimeout(scheduled)
      window.removeEventListener('online', refreshSoon)
      window.removeEventListener('offline', goOffline)
      document.removeEventListener('visibilitychange', refreshSoon)
      listeners.clear()
      void client.removeChannel(channel)
    },
    convoy: {
      saveVehicle: (model, icon) => run('save_vehicle', { p_model: model, p_icon: icon }),
      setConvoyRole: (id, role) => run('set_convoy_role', { p_vehicle_id: id, p_role: role }),
      setMemberRole: (id, role) => run('set_member_role', { p_member_id: id, p_role: role }),
      removeMember: (id) => run('remove_member', { p_member_id: id }),
      createInvite: async () => String(await act('create_invite')),
      saveRoute: (route) => run('set_route', { p_route: route, p_expected_revision: view.state?.route?.revision ?? 0 }),
      leave: () => run('leave_trip'),
      endTrip: () => run('end_trip', { p_expected_revision: view.state?.trip.revision }),
      startSharing,
      async stopSharing() {
        // Stop the device first: even if the request fails, nothing more is sent.
        stopPublisher()
        await run('stop_sharing')
      },
    },
    chat: {
      send: (m) => run('send_message', { p_id: m.id, p_body: m.text, p_alert: m.alert, p_composed_at: new Date(m.composedAt).toISOString() }),
      acknowledge: (id) => run('ack_alert', { p_message_id: id }),
    },
    plan: {
      saveStop: (s, requestId) => run('save_stop', {
        p_id: s.id, p_name: s.name, p_activity: s.activity, p_scheduled_at: new Date(s.scheduledAt).toISOString(), p_visited: s.visited, p_expected_revision: s.revision, p_request_id: requestId,
      }),
      removeStop: (id) => run('remove_stop', { p_id: id }),
      savePackingItem: (i, requestId) => run('save_packing_item', {
        p_id: i.id, p_name: i.name, p_category: i.category, p_assignee_id: i.assigneeId, p_packed: i.packed, p_expected_revision: i.revision, p_request_id: requestId,
      }),
      removePackingItem: (id) => run('remove_packing_item', { p_id: id }),
      createPoll: (id, question, options) => run('create_poll', { p_id: id, p_question: question, p_options: options }),
      vote: (pollId, optionId) => run('cast_vote', { p_poll_id: pollId, p_option_id: optionId }),
      closePoll: (pollId) => run('close_poll', { p_poll_id: pollId }),
    },
    wallet: {
      saveExpense: (e, requestId) => run('save_expense', {
        p_id: e.id, p_name: e.name, p_category: e.category, p_payer_id: e.payerId, p_amount: e.amount, p_shares: e.shares, p_expected_revision: e.revision, p_request_id: requestId,
      }),
      voidExpense: (id, revision) => run('void_expense', { p_id: id, p_expected_revision: revision }),
      recordSettlement: (id, toId, amount) => run('record_settlement', { p_id: id, p_to_id: toId, p_amount: amount }),
      confirmSettlement: (id) => run('confirm_settlement', { p_id: id }),
    },
    album: {
      async add({ id, caption, place }, file) {
        const { photos = [], meId } = view.state ?? {}
        if (photos.filter((p) => p.authorId === meId).length >= MAX_PHOTOS_EACH) throw new AppError('ALBUM_FULL')
        await files.upload(id, file)
        await run('add_photo', { p_id: id, p_caption: caption, p_place: place })
      },
      async remove(id) {
        // The file goes first; the database refuses to drop the entry while it exists.
        await files.remove(id)
        await run('remove_photo', { p_id: id })
      },
      load: files.load,
    },
  }
}

const someoneLeft = (before: TripState | null, after: TripState) =>
  before?.members.some((m) => m.active && !after.members.some((n) => n.id === m.id && n.active)) ?? false

/** Snapshots can overlap; never let an older sample move a marker backwards. Vehicles missing from `next` stopped sharing. */
function keepNewest(next: TripState, previous: TripState | null): Record<Id, PositionFix> {
  return Object.fromEntries(
    Object.entries(next.positions).map(([id, fix]) => {
      const held = previous?.positions[id]
      return [id, held && held.sessionId === fix.sessionId && !supersedes(fix, held) ? held : fix]
    }),
  )
}
