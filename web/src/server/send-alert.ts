import { timingSafeEqual, createHash } from 'node:crypto'
import { sendNotification } from 'web-push'
import { z } from 'zod'

const request = z.object({
  id: z.uuid(),
  alert: z.string().max(40),
  text: z.string().max(280),
  author: z.string().max(60),
  trip: z.string().max(65),
  devices: z.array(z.object({ endpoint: z.url({ protocol: /^https$/ }), keys: z.object({ p256dh: z.string(), auth: z.string() }) })).max(500),
})

export interface PushSettings { secret: string; publicKey: string; privateKey: string; subject: string }

const digest = (value: string) => createHash('sha256').update(value).digest()

/** Called only by the database. Answers with counts, never with addresses. */
export async function sendAlert(incoming: Request, settings: PushSettings | null): Promise<Response> {
  if (!settings) return Response.json({ error: 'not configured' }, { status: 503 })
  if (!timingSafeEqual(digest(incoming.headers.get('authorization') ?? ''), digest(`Bearer ${settings.secret}`))) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const parsed = request.safeParse(await incoming.json().catch(() => null))
  if (!parsed.success) return Response.json({ error: 'invalid' }, { status: 400 })

  const { id, alert, text, author, trip, devices } = parsed.data
  const payload = JSON.stringify({ id, title: `${author}: ${text}`, body: trip, urgent: alert === 'sos' || alert === 'emergency_stop' })
  const { publicKey, privateKey, subject } = settings
  const results = await Promise.allSettled(devices.map((device) => sendNotification(device, payload, {
    vapidDetails: { publicKey, privateKey, subject },
    // Dropped after 5 minutes: an old alert must not arrive looking new.
    TTL: 300, urgency: 'high', timeout: 8_000,
  })))
  const sent = results.filter((r) => r.status === 'fulfilled').length
  return Response.json({ sent, failed: results.length - sent })
}

export function readPushSettings(env: Record<string, string | undefined> = process.env): PushSettings | null {
  const { PUSH_SECRET, VAPID_PRIVATE_KEY, NEXT_PUBLIC_VAPID_PUBLIC_KEY, NEXT_PUBLIC_SITE_URL } = env
  if (!PUSH_SECRET || PUSH_SECRET.length < 32 || !VAPID_PRIVATE_KEY || !NEXT_PUBLIC_VAPID_PUBLIC_KEY || !NEXT_PUBLIC_SITE_URL) return null
  return { secret: PUSH_SECRET, privateKey: VAPID_PRIVATE_KEY, publicKey: NEXT_PUBLIC_VAPID_PUBLIC_KEY, subject: NEXT_PUBLIC_SITE_URL }
}
