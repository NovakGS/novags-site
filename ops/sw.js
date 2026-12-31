// Lets the app install and open without a connection. It never keeps anything from /ops/api/, so an old weather check can
// never come back as if it were new, and it only keeps the page itself when it is the signed-in app.
// Every file is checked with the site each time ('no-cache'), because a browser may otherwise hold on to its own copy for hours
// (Gregg, Dec 31 2026: the wind compass was live but not on his screen). Replacing an older version reloads the open app once.
const CACHE = 'novak-ops-v5';
const FILES = ['/ops/ops.css', '/ops/app.js', '/ops/score.js', '/ops/compass.js', '/ops/install.js', '/ops/screens/gonogo.js', '/ops/screens/calendars.js', '/ops/screens/links.js', '/ops/screens/newjob.js', '/ops/manifest.webmanifest', '/ops/icons/icon-192.png', '/logo-dark.png'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  const old = (await caches.keys()).filter((k) => k.startsWith('novak-ops-') && k !== CACHE);
  await Promise.all(old.map((k) => caches.delete(k)));
  await self.clients.claim();
  if (old.length) for (const c of await self.clients.matchAll({ type: 'window' })) if (new URL(c.url).pathname === '/ops/') c.navigate(c.url).catch(() => {});
})()));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url), nav = e.request.mode === 'navigate';
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/ops/api/') || u.pathname.startsWith('/ops/_')) return;
  if (nav && u.pathname !== '/ops/') return;
  if (!nav && !FILES.includes(u.pathname)) return;
  const key = nav ? '/ops/' : u.pathname;
  e.respondWith(fetch(nav ? e.request : new Request(e.request.url, { cache: 'no-cache' })).then((r) => {
    if (r.ok && (!nav || r.headers.get('X-Ops-App') === '1')) { const c = r.clone(); e.waitUntil(caches.open(CACHE).then((x) => x.put(key, c))); }
    return r;
  }).catch(async () => (await caches.match(key)) || Response.error()));
});
