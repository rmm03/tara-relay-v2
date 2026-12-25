import { z } from 'zod'

/** Next inlines NEXT_PUBLIC_ values at build time, so each must be named in full. */
const raw = {
  mode: process.env.NEXT_PUBLIC_APP_MODE || 'demo',
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL || undefined,
  supabaseKey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || undefined,
  mapboxToken: process.env.NEXT_PUBLIC_MAPBOX_TOKEN || undefined,
  vapidKey: process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || undefined,
  voiceUrl: process.env.NEXT_PUBLIC_LIVEKIT_URL || undefined,
}

const schema = z.discriminatedUnion('mode', [
  z.object({ mode: z.literal('demo') }),
  z.object({
    mode: z.literal('live'),
    supabaseUrl: z.url(),
    supabaseKey: z.string().min(20).refine((key) => !key.startsWith('sb_secret_'), 'This is a secret key. Use the publishable key.'),
    mapboxToken: z.string().startsWith('pk.', 'Use a public token that starts with pk.').optional(),
    vapidKey: z.string().min(80).optional(),
    voiceUrl: z.url({ protocol: /^wss?$/ }).optional(),
  }),
])

export type Env = z.infer<typeof schema>

const NAMES: Record<string, string> = {
  mode: 'NEXT_PUBLIC_APP_MODE', supabaseUrl: 'NEXT_PUBLIC_SUPABASE_URL', supabaseKey: 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', mapboxToken: 'NEXT_PUBLIC_MAPBOX_TOKEN', voiceUrl: 'NEXT_PUBLIC_LIVEKIT_URL', vapidKey: 'NEXT_PUBLIC_VAPID_PUBLIC_KEY',
}

/** Incomplete live settings are reported, never replaced with sample data. */
export function readEnv(input: unknown = raw): { ok: true; env: Env } | { ok: false; problems: string[] } {
  const result = schema.safeParse(input)
  if (result.success) return { ok: true, env: result.data }
  return { ok: false, problems: result.error.issues.map((i) => `${NAMES[String(i.path[0])] ?? 'Settings'}: ${i.message}`) }
}
