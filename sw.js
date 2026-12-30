// Offline support: the app's own files come from the phone, never from the signal.
// Bump VERSION whenever you deploy changes: that is the only way phones pick up new files. They arrive as a
// complete set or not at all, so a weak signal can't leave a phone with half of one version and half of another.
const VERSION = 'ascent-v3.3';
const SHELL = [
  './', 'index.html', 'css/style.css', 'icon.svg', 'manifest.webmanifest', 'matterhorn.webp',
  'js/app.js', 'js/store.js', 'js/fieldscore.js', 'js/garmin.js', 'js/sports.js', 'js/climb.js', 'js/routine.js', 'js/firebase-config.js',
  'js/stats.js', 'js/charts.js', 'js/icons.js', 'js/fmt.js', 'js/live.js', 'js/goals.js', 'js/inbox.js', 'js/exercises.js', 'js/sets.js', 'js/reps.js', 'js/scale.js', 'js/workings.js', 'js/muscles.js', 'js/journal.js', 'js/measure.js', 'js/estimate.js', 'js/strength.js',
];
// The Firebase library and fonts have their own store, so an update doesn't have to fetch them again.
const LIB = 'ascent-lib-1', SDK = 'https://www.gstatic.com/firebasejs/11.0.1/';
const LIBS = [`${SDK}firebase-app.js`, `${SDK}firebase-auth.js`, `${SDK}firebase-firestore.js`,
  'https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,100..900&family=Courier+Prime:wght@400;700&display=swap'];
const CACHEABLE_HOSTS = ['www.gstatic.com', 'fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', (e) => {
  e.waitUntil(Promise.all([
    caches.open(VERSION).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))),
    // kept if they come, fetched on use if they don't
    caches.open(LIB).then((c) => Promise.all(LIBS.map(async (u) => { if (!(await c.match(u))) await c.add(u); }))).catch(() => {}),
  ]).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION && k !== LIB).map((k) => caches.delete(k))))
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

  e.respondWith((async () => {
    const cache = await caches.open(sameOrigin ? VERSION : LIB);
    const cached = await cache.match(e.request, { ignoreSearch: sameOrigin });
    if (cached) return cached;
    const fresh = fetch(e.request).then((res) => { if (res.ok) cache.put(e.request, res.clone()); return res; });
    // the page can't draw until this answers, so go without the typefaces rather than wait
    if (url.hostname === 'fonts.googleapis.com') return Promise.race([fresh, new Promise((ok) => setTimeout(() => ok(new Response('', { headers: { 'Content-Type': 'text/css' } })), 2500))]);
    return fresh;
  })());
});
