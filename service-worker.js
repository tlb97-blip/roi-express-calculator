const CACHE_NAME = 'roi-express-pwa-v2';
const APP_SHELL = ['./', './index.html', './manifest.webmanifest', './icons/icon.svg'];
const MAX_EXTRA_CACHE_ENTRIES = 30;
const APP_SHELL_URLS = new Set(APP_SHELL.map(path => new URL(path, self.registration.scope).href));
const CACHEABLE_EXTENSIONS = ['.html', '.css', '.js', '.svg', '.webmanifest', '.png', '.jpg', '.jpeg', '.webp', '.ico'];

async function trimExtraCacheEntries() {
  const cache = await caches.open(CACHE_NAME);
  const requests = await cache.keys();
  const extraRequests = requests.filter(request => !APP_SHELL_URLS.has(request.url));
  const excessCount = extraRequests.length - MAX_EXTRA_CACHE_ENTRIES;

  if (excessCount > 0) {
    await Promise.all(extraRequests.slice(0, excessCount).map(request => cache.delete(request)));
  }
}

function isCacheableStaticFile(request) {
  const url = new URL(request.url);
  return url.origin === self.location.origin &&
    CACHEABLE_EXTENSIONS.some(extension => url.pathname.endsWith(extension));
}

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const request = event.request;

  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;

  event.respondWith(
    caches.match(request).then(cached => {
      if (cached) return cached;

      return fetch(request).then(response => {
        if (response.ok && response.type === 'basic' && isCacheableStaticFile(request)) {
          const copy = response.clone();
          event.waitUntil(
            caches.open(CACHE_NAME).then(async cache => {
              await cache.put(request, copy);
              await trimExtraCacheEntries();
            })
          );
        }

        return response;
      }).catch(() => {
        if (request.mode === 'navigate') {
          return caches.match(new URL('./index.html', self.registration.scope).href);
        }
        return new Response('', { status: 503, statusText: 'Offline' });
      });
    })
  );
});
