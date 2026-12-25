// Caches the app shell only. Trip data, sign-in and maps always use the network.
const CACHE = 'tararelay-shell-v1'
const PAGES = ['/', '/demo', '/saved']

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE)
      for (const page of PAGES) {
        const response = await fetch(page, { cache: 'reload' })
        await cache.put(page, response.clone())
        // Fetch what the page needs too, or it would open offline without its scripts.
        const html = await response.text()
        const assets = new Set([...html.matchAll(/(?:src|href)="(\/(?:_next\/static|logo)[^"]+)"/g)].map((m) => m[1]))
        await cache.addAll([...assets])
      }
      await self.skipWaiting()
    })(),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) if (name !== CACHE) await caches.delete(name)
      await self.clients.claim()
    })(),
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== location.origin) return

  if (request.mode === 'navigate') {
    if (PAGES.includes(url.pathname)) event.respondWith(networkFirst(request, url.pathname))
    return
  }
  // These paths are content-hashed or versioned with the app, so a cached copy is never wrong.
  if (/^\/(_next\/static|vehicles|assets)\/|^\/logo\.svg$/.test(url.pathname)) event.respondWith(cacheFirst(request))
})

async function networkFirst(request, key) {
  const cache = await caches.open(CACHE)
  try {
    const response = await fetch(request)
    if (response.ok) await cache.put(key, response.clone())
    return response
  } catch {
    return (await cache.match(key)) ?? Response.error()
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(CACHE)
  const hit = await cache.match(request)
  if (hit) return hit
  const response = await fetch(request)
  if (response.ok) await cache.put(request, response.clone())
  return response
}

// Alerts from a trip, sent while the app is closed. Browsers require one visible notification per push.
self.addEventListener('push', (event) => {
  const { id, title, body, urgent } = event.data.json()
  event.waitUntil(self.registration.showNotification(title, { body, tag: id, icon: '/assets/icon-192.png', requireInteraction: urgent }))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil(
    (async () => {
      const [open] = await self.clients.matchAll({ type: 'window' })
      await (open ? open.focus() : self.clients.openWindow('/'))
    })(),
  )
})
