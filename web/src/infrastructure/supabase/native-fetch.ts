import { CapacitorHttp } from '@capacitor/core'

/**
 * Android slows a web page's own requests after 5 minutes in the background,
 * so the two requests that keep sharing alive go through the phone's network
 * code instead: sending a position, and renewing the sign-in.
 */
const isBackgroundRequest = (url: string) => /\/rest\/v1\/rpc\/publish_position$|\/auth\/v1\/token\?/.test(url)

export const nativeFetch: typeof fetch = async (input, init) => {
  const url = input instanceof Request ? input.url : String(input)
  if (!isBackgroundRequest(url) || typeof init?.body !== 'string') return fetch(input, init)
  init.signal?.throwIfAborted()
  try {
    const { data, status } = await CapacitorHttp.request({
      url, method: init.method ?? 'POST', headers: Object.fromEntries(new Headers(init.headers)), data: JSON.parse(init.body) as unknown,
      connectTimeout: 12_000, readTimeout: 12_000, responseType: 'json',
    })
    const body = status === 204 ? null : typeof data === 'string' ? data : JSON.stringify(data)
    return new Response(body, { status, headers: { 'content-type': 'application/json' } })
  } catch {
    // What `fetch` reports when there is no connection, so callers need one rule.
    throw new TypeError('Failed to fetch')
  }
}
