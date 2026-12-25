const supabase = process.env.NEXT_PUBLIC_SUPABASE_URL ?? ''
const voice = process.env.NEXT_PUBLIC_LIVEKIT_URL ?? ''
const dev = process.env.NODE_ENV === 'development'
const connect = ["'self'", supabase, supabase.replace(/^http/, 'ws'), 'https://api.mapbox.com', 'https://events.mapbox.com', voice, voice.replace(/^ws/, 'http')].filter(Boolean)

/** Sent as a header on the web, and as a meta tag in the phone apps, which have no server. */
export const contentSecurityPolicy = [
  "default-src 'self'",
  // Next injects inline bootstrap scripts; a nonce would force every page to render per request.
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  `connect-src ${connect.join(' ')}${dev ? ' ws:' : ''}`,
  "media-src 'self' blob:",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ')
