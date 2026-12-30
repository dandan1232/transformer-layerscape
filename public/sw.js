const CACHE_NAME = 'transformer-layerscape-v1'

self.addEventListener('install', () => {
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((names) =>
      Promise.all(
        names
          .filter((name) => /^transformer-layerscape-v\d+$/.test(name) && name !== CACHE_NAME)
          .map((name) => caches.delete(name)),
      ),
    ).then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return
  const scope = self.registration.scope
  if (!event.request.url.startsWith(scope)) return
  const path = new URL(event.request.url).pathname.slice(new URL(scope).pathname.length)
  if (!path.startsWith('assets/') && path !== '' && !path.endsWith('.html')) return

  event.respondWith(
    caches.match(event.request).then((cached) => {
      const fetchPromise = fetch(event.request).then((response) => {
        if (response.ok && response.type === 'basic') {
          const clone = response.clone()
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone))
        }
        return response
      }).catch(() => cached)
      return cached || fetchPromise
    }),
  )
})
