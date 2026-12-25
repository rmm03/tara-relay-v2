import type { SupabaseClient } from '@supabase/supabase-js'
import { AppError, type ErrorCode } from '@/application/errors'
import type { Id } from '@/domain/trip'

const BUCKET = 'trip-photos'

/** The storage service answers 400 for most refusals and puts the real code in `statusCode`. */
export function mapStorageFailure(error: { status?: number; statusCode?: string }): ErrorCode {
  if (!error.status) return 'NETWORK'
  const code = Number(error.statusCode) || error.status
  if (code === 401) return 'UNAUTHENTICATED'
  if (code === 403) return 'FORBIDDEN'
  if (code === 404) return 'NOT_FOUND'
  if (code === 413 || code === 415) return 'INVALID_PHOTO'
  return code === 429 ? 'RATE_LIMITED' : 'UNKNOWN'
}

/** Removes files by full name, in batches the storage service accepts. */
export async function removeFiles(client: SupabaseClient, names: string[]) {
  for (let i = 0; i < names.length; i += 100) {
    const { error } = await client.storage.from(BUCKET).remove(names.slice(i, i + 100))
    if (error) throw new AppError(mapStorageFailure(error))
  }
}

/** Files of one trip's album. Always fetched with the member's own token: no public or signed links exist to leak. */
export function photoFiles(client: SupabaseClient, tripId: Id) {
  const bucket = client.storage.from(BUCKET)
  const path = (id: Id) => `${tripId}/${id}.jpg`
  const held = new Map<Id, Promise<Blob | null>>()

  async function download(id: Id): Promise<Blob | null> {
    const { data, error } = await bucket.download(path(id))
    if (!error) return data
    const code = mapStorageFailure(error)
    if (code === 'NOT_FOUND') return null
    throw new AppError(code)
  }

  return {
    async upload(id: Id, file: Blob) {
      const { error } = await bucket.upload(path(id), file, { contentType: 'image/jpeg', cacheControl: '0' })
      // A retry after a lost reply finds its own earlier upload.
      if (error && Number((error as { statusCode?: string }).statusCode) !== 409) throw new AppError(mapStorageFailure(error))
      held.set(id, Promise.resolve(file))
    },
    async remove(id: Id) {
      const { error } = await bucket.remove([path(id)])
      if (error) throw new AppError(mapStorageFailure(error))
      held.delete(id)
    },
    load(id: Id): Promise<Blob | null> {
      const existing = held.get(id)
      if (existing) return existing
      const request = download(id)
      held.set(id, request)
      request.catch(() => held.delete(id))
      return request
    },
    /** Drops copies of anything no longer in the album. */
    keepOnly(ids: Set<Id>) {
      for (const id of held.keys()) if (!ids.has(id)) held.delete(id)
    },
  }
}
