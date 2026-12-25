import { timingSafeEqual, createHash } from 'node:crypto'
import { sendNotification } from 'web-push'
import { z } from 'zod'
import { firebaseAccess, readFirebaseAccount, sendToAndroid, type FirebaseAccount } from './firebase'

/** Dropped after 5 minutes: an old alert must not arrive looking new. */
const TTL = 300

const request = z.object({
  id: z.uuid(),
  alert: z.string().max(40),
  text: z.string().max(280),
  author: z.string().max(60),
  trip: z.string().max(65),
  devices: z.array(z.union([
    z.object({ endpoint: z.url({ protocol: /^https$/ }), keys: z.object({ p256dh: z.string(), auth: z.string() }) }),
    // The Android app: a Firebase token.
    z.object({ endpoint: z.string().startsWith('fcm:'), keys: z.object({ p256dh: z.null(), auth: z.null() }) }),
  ])).max(500),
})

export interface PushSettings { secret: string; publicKey: string; privateKey: string; subject: string; firebase: FirebaseAccount | null }

const digest = (value: string) => createHash('sha256').update(value).digest()

/** Called only by the database. Answers with counts, never with addresses. */
export async function sendAlert(incoming: Request, settings: PushSettings | null): Promise<Response> {
  if (!settings) return Response.json({ error: 'not configured' }, { status: 503 })
  if (!timingSafeEqual(digest(incoming.headers.get('authorization') ?? ''), digest(`Bearer ${settings.secret}`))) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const parsed = request.safeParse(await incoming.json().catch(() => null))
  if (!parsed.success) return Response.json({ error: 'invalid' }, { status: 400 })

  const { id, alert, text, author, trip, devices } = parsed.data
  const title = `${author}: ${text}`
  const payload = JSON.stringify({ id, title, body: trip, urgent: alert === 'sos' || alert === 'emergency_stop' })
  const { publicKey, privateKey, subject, firebase } = settings
  const access = firebase && devices.some(({ keys }) => !keys.auth) ? firebaseAccess(firebase) : null
  const results = await Promise.allSettled(devices.map(async ({ endpoint, keys }) => {
    if (keys.auth !== null) return sendNotification({ endpoint, keys }, payload, { vapidDetails: { publicKey, privateKey, subject }, TTL, urgency: 'high', timeout: 8_000 })
    if (!firebase || !access) throw new Error('Firebase is not set up')
    return sendToAndroid(firebase.project_id, await access, endpoint.slice('fcm:'.length), { id, title, body: trip, ttlSeconds: TTL })
  }))
  const sent = results.filter((r) => r.status === 'fulfilled').length
  return Response.json({ sent, failed: results.length - sent })
}

export function readPushSettings(env: Record<string, string | undefined> = process.env): PushSettings | null {
  const { PUSH_SECRET, VAPID_PRIVATE_KEY, NEXT_PUBLIC_VAPID_PUBLIC_KEY, NEXT_PUBLIC_SITE_URL, FIREBASE_SERVICE_ACCOUNT } = env
  if (!PUSH_SECRET || PUSH_SECRET.length < 32 || !VAPID_PRIVATE_KEY || !NEXT_PUBLIC_VAPID_PUBLIC_KEY || !NEXT_PUBLIC_SITE_URL) return null
  return { secret: PUSH_SECRET, privateKey: VAPID_PRIVATE_KEY, publicKey: NEXT_PUBLIC_VAPID_PUBLIC_KEY, subject: NEXT_PUBLIC_SITE_URL, firebase: readFirebaseAccount(FIREBASE_SERVICE_ACCOUNT) }
}
