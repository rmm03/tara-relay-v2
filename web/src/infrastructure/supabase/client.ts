import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { AppError, isErrorCode, type ErrorCode } from '@/application/errors'

const TIMEOUT_MS = 12_000

export const createSupabase = (url: string, key: string, customFetch?: typeof fetch): SupabaseClient => createClient(url, key, customFetch && { global: { fetch: customFetch } })

interface Failure {
  message: string
  code?: string
}

/** Database messages never reach the UI: they are mapped to known codes. */
export function mapFailure({ message, code = '' }: Failure, status: number): ErrorCode {
  if (isErrorCode(message)) return message
  if (status === 0) return 'NETWORK'
  if (status === 401 || code === 'PGRST301' || code === '42501') return 'UNAUTHENTICATED'
  if (status === 429) return 'RATE_LIMITED'
  // 22xxx: malformed value. 23xxx: constraint violation.
  if (/^2[23]/.test(code)) return 'INVALID_INPUT'
  return 'UNKNOWN'
}

/** Calls one database function. Rejects with AppError. */
export async function rpc(client: SupabaseClient, name: string, args: Record<string, unknown>): Promise<unknown> {
  const { data, error, status } = await client.rpc(name, args).abortSignal(AbortSignal.timeout(TIMEOUT_MS))
  if (error) throw new AppError(mapFailure(error, status))
  return data
}
