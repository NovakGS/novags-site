// The Novak app's service worker: lets the app install on Android, and opens the app's own screens without a
// connection. It never stores the API's answers (projects, files, sign-in): those always come fresh from the server.
const CACHE = 'novak-app-v1';
const SHELL = ['/app/', '/app/manifest.webmanifest', '/app/icons/icon-192.png', '/app/icons/mark.svg'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || !u.pathname.startsWith('/app/') || u.pathname.startsWith('/app/api/')) return;
  // the page itself: network first, so an update shows at once; the saved copy only when offline
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).then((r) => { const c = r.clone(); caches.open(CACHE).then((x) => x.put('/app/', c)); return r; })
      .catch(() => caches.match('/app/')));
    return;
  }
  // built files have their content's hash in the name, so a saved copy is always right
  if (u.pathname.startsWith('/app/assets/') || u.pathname.startsWith('/app/icons/')) {
    e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request).then((r) => {
      if (r.ok) { const c = r.clone(); caches.open(CACHE).then((x) => x.put(e.request, c)); }
      return r;
    })));
  }
});
