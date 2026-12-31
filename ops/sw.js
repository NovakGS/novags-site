// Lets the app install and open without a connection. It never keeps anything from /ops/api/, so an old weather check can
// never come back as if it were new, and it only keeps the page itself when it is the signed-in app.
const CACHE = 'novak-ops-v4';
const FILES = ['/ops/ops.css', '/ops/app.js', '/ops/score.js', '/ops/compass.js', '/ops/install.js', '/ops/screens/gonogo.js', '/ops/screens/calendars.js', '/ops/screens/links.js', '/ops/screens/newjob.js', '/ops/manifest.webmanifest', '/ops/icons/icon-192.png', '/logo-dark.png'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('novak-ops-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url), nav = e.request.mode === 'navigate';
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/ops/api/') || u.pathname.startsWith('/ops/_')) return;
  if (nav && u.pathname !== '/ops/') return;
  if (!nav && !FILES.includes(u.pathname)) return;
  const key = nav ? '/ops/' : u.pathname;
  e.respondWith(fetch(e.request).then((r) => {
    if (r.ok && (!nav || r.headers.get('X-Ops-App') === '1')) { const c = r.clone(); e.waitUntil(caches.open(CACHE).then((x) => x.put(key, c))); }
    return r;
  }).catch(async () => (await caches.match(key)) || Response.error()));
});
