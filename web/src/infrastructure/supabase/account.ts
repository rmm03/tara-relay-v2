import type { AuthError, SupabaseClient } from '@supabase/supabase-js'
import { z } from 'zod'
import type { Account } from '@/application/account'
import { AppError, isErrorCode } from '@/application/errors'
import { mapFailure, rpc } from './client'
import { removeFiles } from './photo-files'

const joinResult = z.union([z.object({ tripId: z.string() }), z.object({ error: z.string() })])
const summaries = z.array(z.object({ id: z.string(), name: z.string(), origin: z.string(), destination: z.string(), status: z.enum(['planning', 'active', 'ended']) }))

function check(error: AuthError | null) {
  if (!error) return
  if (error.name === 'AuthRetryableFetchError') throw new AppError('NETWORK')
  if (error.status === 429) throw new AppError('RATE_LIMITED')
  throw new AppError('INVALID_INPUT')
}

export function createAccount(client: SupabaseClient): Account {
  return {
    onUserChange(listener) {
      const { data } = client.auth.onAuthStateChange((_event, session) => listener(session?.user.id ?? null))
      return () => data.subscription.unsubscribe()
    },
    async requestCode(email) {
      check((await client.auth.signInWithOtp({ email })).error)
    },
    async verifyCode(email, token) {
      check((await client.auth.verifyOtp({ email, token, type: 'email' })).error)
    },
    async signOut() {
      // Local scope works offline and never strands someone signed in on a shared phone.
      await client.auth.signOut({ scope: 'local' })
    },
    async getName() {
      const { data, error, status } = await client.from('profiles').select('display_name').maybeSingle()
      if (error) throw new AppError(mapFailure(error, status))
      return z.object({ display_name: z.string() }).nullable().parse(data)?.display_name ?? null
    },
    async saveName(name) {
      await rpc(client, 'save_profile', { p_display_name: name })
    },
    async listTrips() {
      const { data, error, status } = await client.from('trips').select('id, name, origin, destination, status').order('created_at', { ascending: false }).limit(50)
      if (error) throw new AppError(mapFailure(error, status))
      return summaries.parse(data)
    },
    async createTrip(trip, requestId) {
      return z.string().parse(await rpc(client, 'create_trip', {
        p_request_id: requestId, p_name: trip.name, p_origin: trip.origin, p_destination: trip.destination, p_distance_km: trip.distanceKm,
        p_time_zone: trip.timeZone, p_depart_at: trip.departAt === null ? null : new Date(trip.departAt).toISOString(),
      }))
    },
    async joinTrip(code) {
      const result = joinResult.parse(await rpc(client, 'join_trip', { p_code: code }))
      if ('tripId' in result) return result.tripId
      throw new AppError(isErrorCode(result.error) ? result.error : 'UNKNOWN')
    },
    async deleteAccount() {
      await removeFiles(client, z.array(z.string()).parse(await rpc(client, 'account_files', {})))
      await rpc(client, 'delete_account', {})
      await client.auth.signOut({ scope: 'local' })
    },
  }
}
