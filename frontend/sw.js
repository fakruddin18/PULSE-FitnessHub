// Pulse Fitness & Wellness Hub - Service Worker
const CACHE_NAME = 'pulse-fitness-v41';

const STATIC_ASSETS = [
  './',
  './index.html',
  './workouts.html',
  './nutrition.html',
  './analytics.html',
  './settings.html',
  './offline.html',
  './css/style.css',
  './js/offline-db.js',
  './js/api.js',
  './js/auth.js',
  './js/store.js',
  './js/liquid-scrollbar.js',
  './js/dashboard.js',
  './js/workouts.js',
  './js/nutrition.js',
  './js/analytics.js',
  './js/settings.js',
  './js/notifications.js',
  './js/pwa.js',
  './js/mobile-navigation.js',
  './manifest.json',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-192.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
  './icons/favicon.png',
  './images/workouts/core.jpg',
  './images/workouts/upper.jpg',
  './images/workouts/run.jpg',
  './images/workouts/mobility.jpg',
  './images/workouts/legs.jpg',
  './images/workouts/tabata.jpg'
];

// Install: Pre-cache static shell assets
self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      // Use map with individual error catching to avoid one failed asset blocking install
      const cachePromises = STATIC_ASSETS.map(async (url) => {
        try {
          const response = await fetch(url);
          if (response.ok) {
            await cache.put(url, response);
          }
        } catch (err) {
          console.warn(`[Pulse PWA] Failed to pre-cache ${url}:`, err);
        }
      });
      return Promise.all(cachePromises);
    })
  );
});

// Activate: Clean up old caches and claim clients immediately
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME) {
            return caches.delete(key);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

// Fetch: Smart cache-first for assets, network-first for navigation
self.addEventListener('fetch', (event) => {
  const req = event.request;

  // Only handle GET requests
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // Never cache backend API responses
  if (url.pathname.startsWith('/api/')) return;

  // For navigation (HTML page changes), use Network-First with Cache fallback
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((networkRes) => {
          if (networkRes && networkRes.status === 200) {
            const clone = networkRes.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
          }
          return networkRes;
        })
        .catch(async () => {
          const cachedRes = await caches.match(req);
          if (cachedRes) return cachedRes;
          // Fallback to dedicated offline page (never serves stale private API responses)
          const offlinePage = await caches.match('./offline.html');
          if (offlinePage) return offlinePage;
          const fallback = await caches.match('./index.html');
          return fallback || new Response('Offline - Pulse Fitness Hub', {
            headers: { 'Content-Type': 'text/plain' }
          });
        })
    );
    return;
  }

  // Internal mobile SPA page requests: serve the pre-cached HTML immediately.
  // The cache is refreshed whenever the service-worker version changes.
  if (req.mode !== 'navigate' && /(index|workouts|nutrition|analytics|settings)\.html$/.test(url.pathname)) {
    event.respondWith(
      caches.match(req).then((cached) => cached || fetch(req).then((response) => {
        if (response && response.status === 200) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
        }
        return response;
      }))
    );
    return;
  }

  // For static local assets (CSS, JS, images, fonts): Network-First, fallback to Cache
  event.respondWith(
    fetch(req)
      .then((networkRes) => {
        if (networkRes && networkRes.status === 200) {
          const clone = networkRes.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
        }
        return networkRes;
      })
      .catch(() => caches.match(req))
  );
});
