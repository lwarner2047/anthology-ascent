// Offline support: serve the app shell from cache, refresh it in the background.
// Bump VERSION whenever you deploy changes so phones pick up the new files.
const VERSION = 'ascent-v3.2';
const SHELL = [
  './', 'index.html', 'css/style.css', 'icon.svg', 'manifest.webmanifest', 'matterhorn.webp',
  'js/app.js', 'js/store.js', 'js/fieldscore.js', 'js/garmin.js', 'js/sports.js', 'js/climb.js', 'js/routine.js', 'js/firebase-config.js',
  'js/stats.js', 'js/charts.js', 'js/icons.js', 'js/fmt.js', 'js/live.js', 'js/goals.js', 'js/inbox.js', 'js/exercises.js', 'js/sets.js', 'js/reps.js', 'js/scale.js', 'js/workings.js', 'js/muscles.js', 'js/journal.js', 'js/measure.js', 'js/estimate.js', 'js/strength.js',
];
const CACHEABLE_HOSTS = ['www.gstatic.com', 'fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  const sameOrigin = url.origin === self.location.origin;
  // Only the app's own files, the Firebase SDK and fonts. Never Firestore/auth traffic.
  if (!sameOrigin && !CACHEABLE_HOSTS.includes(url.hostname)) return;
  if (url.hostname === 'www.gstatic.com' && !url.pathname.startsWith('/firebasejs/')) return;

  e.respondWith(
    caches.open(VERSION).then(async (cache) => {
      const cached = await cache.match(e.request, { ignoreSearch: sameOrigin });
      const fresh = fetch(e.request)
        .then((res) => { if (res.ok) cache.put(e.request, res.clone()); return res; })
        .catch(() => cached);
      return cached || fresh;
    }),
  );
});
