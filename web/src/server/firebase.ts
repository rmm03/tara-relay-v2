import { createSign } from 'node:crypto'
import { z } from 'zod'

const TOKEN_URL = 'https://oauth2.googleapis.com/token'
const TIMEOUT_MS = 8_000

const accountFile = z.object({ project_id: z.string().regex(/^[a-z0-9-]+$/), client_email: z.email(), private_key: z.string().includes('PRIVATE KEY') })
export type FirebaseAccount = z.infer<typeof accountFile>

/** Reads the service account file's text. Null when missing or wrong; the contents are never logged. */
export function readFirebaseAccount(text: string | undefined): FirebaseAccount | null {
  try {
    return accountFile.parse(JSON.parse(text ?? ''))
  } catch {
    return null
  }
}

const base64url = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url')

/** Lets this server send notifications for the project, and nothing else, for an hour. */
export async function firebaseAccess(account: FirebaseAccount): Promise<string> {
  const now = Math.floor(Date.now() / 1000)
  const claims = { iss: account.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging', aud: TOKEN_URL, iat: now, exp: now + 3600 }
  const unsigned = `${base64url({ alg: 'RS256', typ: 'JWT' })}.${base64url(claims)}`
  const assertion = `${unsigned}.${createSign('RSA-SHA256').update(unsigned).sign(account.private_key, 'base64url')}`
  const response = await fetch(TOKEN_URL, {
    method: 'POST', signal: AbortSignal.timeout(TIMEOUT_MS),
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }),
  })
  if (!response.ok) throw new Error(`Firebase sign-in answered ${response.status}`)
  return z.object({ access_token: z.string() }).parse(await response.json()).access_token
}

export async function sendToAndroid(projectId: string, access: string, token: string, message: { id: string; title: string; body: string; ttlSeconds: number }): Promise<void> {
  const response = await fetch(`https://fcm.googleapis.com/v1/projects/${projectId}/messages:send`, {
    method: 'POST', signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { authorization: `Bearer ${access}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      message: {
        token,
        notification: { title: message.title, body: message.body },
        // The channel is created in android-push.ts. The tag stops one alert showing twice.
        android: { priority: 'HIGH', ttl: `${message.ttlSeconds}s`, notification: { channel_id: 'alerts', tag: message.id } },
      },
    }),
  })
  if (!response.ok) throw new Error(`Firebase answered ${response.status}`)
}
