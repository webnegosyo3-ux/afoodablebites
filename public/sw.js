const IMAGE_CACHE = 'afoodable-images-v1';
const MAX_CACHED_IMAGES = 60;

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== IMAGE_CACHE)
          .map((key) => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

async function trimCache(cacheName, maxItems) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  if (keys.length > maxItems) {
    await cache.delete(keys[0]);
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Cache-first for Supabase Storage public images to save egress
  const isSupabasePublicImage =
    url.pathname.includes('/storage/v1/object/public/') &&
    (request.destination === 'image' || /\.(png|jpe?g|webp|gif)$/i.test(url.pathname));

  // Stale-while-revalidate for local /images/ assets
  const isLocalImage =
    url.origin === self.location.origin &&
    url.pathname.startsWith('/images/');

  if (!isSupabasePublicImage && !isLocalImage) return;

  event.respondWith(
    caches.open(IMAGE_CACHE).then(async (cache) => {
      const cached = await cache.match(request);
      if (isSupabasePublicImage && cached) {
        return cached;
      }

      try {
        const networkResponse = await fetch(request);
        if (networkResponse && networkResponse.ok) {
          cache.put(request, networkResponse.clone()).then(() => {
            trimCache(IMAGE_CACHE, MAX_CACHED_IMAGES);
          });
        }
        return networkResponse;
      } catch (err) {
        if (cached) return cached;
        throw err;
      }
    })
  );
});
