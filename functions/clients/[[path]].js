// Cloudflare Pages Function: private client deliverable pages at /clients/<job>/.
//
// Everything for a job lives in the private R2 bucket bound as CLIENT_DATA (Pages > Settings > Bindings):
//   <job>/index.html, manifest.json, map layers ...   the interactive page (built by the Novak GS QGIS plugin)
//   <job>/downloads/<file>                            the deliverable files
//   <job>/_access.json                                the password check (salted PBKDF2 hash), never served
// The plugin's "Client Page" button uploads all of it; no website change is needed per job.
//
// A visitor without a valid session sees a Novak-branded password screen. The right password sets an
// HttpOnly cookie for that job only (30 days). The cookie is derived from the stored hash, so setting a
// new password signs everyone out. Map imagery is served with byte ranges (needed for the GeoTIFF layers).

const MAX_AGE = 60 * 60 * 24 * 30;
const COOKIE = 'nv_client';
const TYPES = {
  html: 'text/html; charset=utf-8', json: 'application/json', geojson: 'application/geo+json',
  tif: 'image/tiff', tiff: 'image/tiff', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp',
  pdf: 'application/pdf', csv: 'text/csv; charset=utf-8', kmz: 'application/vnd.google-earth.kmz',
  zip: 'application/zip', dxf: 'application/dxf', gpkg: 'application/geopackage+sqlite3',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', las: 'application/octet-stream',
  laz: 'application/octet-stream',
};

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const unhex = (s) => new Uint8Array((s.match(/../g) || []).map((h) => parseInt(h, 16)));

function safeEqual(a, b) {
  const x = new TextEncoder().encode(a || '');
  const y = new TextEncoder().encode(b || '');
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] || 0) ^ (y[i] || 0);
  return diff === 0;
}

async function pbkdf2(password, saltHex, iterations) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: unhex(saltHex), iterations }, key, 256);
  return hex(bits);
}

async function sessionToken(access, job) {
  const key = await crypto.subtle.importKey('raw', unhex(access.hash), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode('novak-client-session-v1:' + job)));
}

function readCookie(request, name) {
  for (const part of (request.headers.get('Cookie') || '').split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return v.join('=');
  }
  return '';
}

const esc = (s) => String(s || '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function plain(status, text) {
  return new Response(text, {
    status, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' },
  });
}

function loginPage(base, access, status, error) {
  const general = !!access.general;
  const title = esc(access.title || 'Project Deliverables');
  const sub = esc(access.subtitle || '');
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>${title} | Novak Geospatial Solutions</title>
<link rel="icon" href="/favicon.ico" sizes="any">
${general ? '<link rel="canonical" href="https://novakgs.com/clients/">' : ''}
<script src="/topo-fine.js" defer></script>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Roboto:wght@400;500;600;700&family=Roboto+Mono:wght@400;500&display=swap">
<style>
  :root { color-scheme: dark; }
  * { box-sizing: border-box; }
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 24px 16px;
    background: #0a0d12; color: #eef1f3; font-family: Roboto, "Segoe UI", system-ui, Arial, sans-serif; -webkit-font-smoothing: antialiased; }
  body > [data-topo-fine] { position: fixed !important; inset: 0; z-index: 0; pointer-events: none; }
  .card { position: relative; z-index: 1; width: 100%; max-width: 440px; background: rgba(12,16,22,.9); border: 1px solid rgba(255,255,255,.12);
    border-top: 2px solid #e8711a; border-radius: 14px; padding: 28px 24px; display: flex; flex-direction: column; gap: 16px; }
  img { height: 72px; width: auto; align-self: flex-start; }
  .kicker { margin: 0; font-size: 12px; font-weight: 600; letter-spacing: .24em; text-transform: uppercase; color: #e8711a; }
  h1 { margin: 0; font-size: 26px; line-height: 1.15; }
  .sub { margin: -8px 0 0; color: #a4adb6; font-size: 14px; }
  p { margin: 0; color: #bec6ce; font-size: 15px; line-height: 1.55; }
  label { font-family: "Roboto Mono", Consolas, monospace; font-size: 11px; letter-spacing: .14em; text-transform: uppercase; color: #c3cad1; }
  input { width: 100%; min-height: 48px; padding: 0 14px; border-radius: 10px; border: 1px solid rgba(255,255,255,.25);
    background: #05070a; color: #eef1f3; font: 16px Roboto, system-ui, sans-serif; margin-top: 6px; }
  input:focus-visible, button:focus-visible { outline: 2px solid #e8711a; outline-offset: 2px; }
  button { min-height: 48px; border: 0; border-radius: 999px; background: #e8711a; color: #12161c; font: 600 15px Roboto, system-ui, sans-serif; cursor: pointer; }
  .err { color: #ffb38a; font-size: 14px; }
  .help { font-size: 13px; color: #a4adb6; }
  .help a { color: #eef1f3; }
</style>
</head>
<body>
<div data-topo-fine aria-hidden="true"></div>
<main class="card">
  <img src="/logo-dark.png" alt="Novak Geospatial Solutions">
  <p class="kicker">${general ? 'Client Login' : 'Private Project Deliverables'}</p>
  <h1>${title}</h1>
  ${sub ? `<p class="sub">${sub}</p>` : ''}
  <p>${general ? 'Enter the password Novak Geospatial Solutions&trade; gave you for your project. It opens your interactive map and all of your files.' : 'This page and its files were prepared for you by Novak Geospatial Solutions&trade;. Enter the password you were given to open them.'}</p>
  <form method="post" action="${base}" style="display: flex; flex-direction: column; gap: 14px">
    <div><label for="pw">Password</label><input id="pw" name="password" type="password" autocomplete="current-password" required autofocus></div>
    ${error ? '<p class="err" role="alert">That password didn’t work. Please try again.</p>' : ''}
    <button type="submit">${general ? 'Open My Project' : 'Open the Deliverables'}</button>
  </form>
  ${general ? '<p class="help"><a href="/">&larr; Back to novakgs.com</a></p>' : ''}
  <p class="help">Need the password? Call or text <a href="tel:+16088200224">(608) 820-0224</a> or email <a href="mailto:info@novakgs.com">info@novakgs.com</a>.</p>
</main>
</body>
</html>`;
  return new Response(html, {
    status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' },
  });
}

function parseRange(header, size) {
  const m = /^bytes=(\d*)-(\d*)$/.exec((header || '').trim());
  if (!m || (m[1] === '' && m[2] === '')) return null;
  let start, end;
  if (m[1] === '') { const n = Number(m[2]); start = Math.max(0, size - n); end = size - 1; }
  else { start = Number(m[1]); end = m[2] === '' ? size - 1 : Math.min(Number(m[2]), size - 1); }
  if (start > end || start >= size) return 'bad';
  return { offset: start, length: end - start + 1 };
}

// /clients/ itself: one login for every client. The password is checked against each job's _access.json
// (each job has its own unique password), and a match signs the visitor in to that job and opens it.
const MAX_JOBS = 40;
async function generalLogin(request, bucket) {
  const page = { general: true, title: 'Project Login' };
  if (request.method === 'GET' || request.method === 'HEAD') return loginPage('/clients/', page, 200, false);
  if (request.method !== 'POST') return plain(405, 'Not allowed.');
  let given = '';
  try { given = String((await request.formData()).get('password') || ''); } catch { return loginPage('/clients/', page, 400, true); }
  if (!given) return loginPage('/clients/', page, 401, true);
  const listed = await bucket.list({ delimiter: '/', limit: 1000 });
  const jobs = (listed.delimitedPrefixes || []).map((p) => p.replace(/\/$/, '')).filter((j) => /^[a-z0-9][a-z0-9-]{2,80}$/.test(j));
  const recent = await Promise.all(jobs.map(async (job) => {
    const o = await bucket.get(`${job}/_access.json`);
    if (!o) return null;
    try { const a = await o.json(); return a.hash && a.salt ? { job, a, t: o.uploaded.getTime() } : null; } catch { return null; }
  }));
  const candidates = recent.filter(Boolean).sort((x, y) => y.t - x.t).slice(0, MAX_JOBS);
  for (const { job, a } of candidates) {
    if (safeEqual(await pbkdf2(given, a.salt, a.iter || 100000), a.hash)) {
      const base = `/clients/${job}/`;
      return new Response(null, {
        status: 303,
        headers: {
          Location: base,
          'Set-Cookie': `${COOKIE}=${await sessionToken(a, job)}; Path=${base}; Max-Age=${MAX_AGE}; HttpOnly; Secure; SameSite=Lax`,
          'Cache-Control': 'no-store',
        },
      });
    }
  }
  return loginPage('/clients/', page, 401, true);
}

export async function onRequest({ request, env, params }) {
  const bucket = env.CLIENT_DATA;
  if (!bucket) return plain(503, 'Client pages are not available right now.');

  const parts = (Array.isArray(params.path) ? params.path : [params.path || '']).filter(Boolean);
  const job = parts[0] || '';
  if (!job) return generalLogin(request, bucket);
  if (!/^[a-z0-9][a-z0-9-]{2,80}$/.test(job)) return plain(404, 'Not found.');
  const url = new URL(request.url);
  const base = `/clients/${job}/`;
  if (parts.length === 1 && !url.pathname.endsWith('/')) return Response.redirect(url.origin + base, 301);
  const rest = parts.slice(1);
  if (rest.some((p) => p.startsWith('_') || p.startsWith('.') || p === '..')) return plain(404, 'Not found.');

  const accessObj = await bucket.get(`${job}/_access.json`);
  if (!accessObj) return plain(404, 'Not found.');
  let access;
  try { access = await accessObj.json(); } catch { return plain(503, 'This page is not available right now.'); }
  if (!access.hash || !access.salt) return plain(503, 'This page is not available right now.');
  const expected = await sessionToken(access, job);

  if (request.method === 'POST') {
    let given = '';
    try { given = String((await request.formData()).get('password') || ''); } catch { return loginPage(base, access, 400, true); }
    const ok = given && safeEqual(await pbkdf2(given, access.salt, access.iter || 100000), access.hash);
    if (!ok) return loginPage(base, access, 401, true);
    return new Response(null, {
      status: 303,
      headers: {
        Location: base,
        'Set-Cookie': `${COOKIE}=${expected}; Path=${base}; Max-Age=${MAX_AGE}; HttpOnly; Secure; SameSite=Lax`,
        'Cache-Control': 'no-store',
      },
    });
  }
  if (request.method !== 'GET' && request.method !== 'HEAD') return plain(405, 'Not allowed.');

  const page = rest.length === 0 || (rest.length === 1 && rest[0] === 'index.html');
  if (!safeEqual(readCookie(request, COOKIE), expected)) {
    return page ? loginPage(base, access, 401, false) : plain(401, 'Not authorized.');
  }

  const key = `${job}/${rest.length ? rest.map(decodeURIComponent).join('/') : 'index.html'}`;
  const ext = (key.split('.').pop() || '').toLowerCase();
  const head = await bucket.head(key);
  if (!head) return plain(404, 'Not found.');
  const size = head.size;

  const h = new Headers();
  head.writeHttpMetadata(h);
  if (!h.get('Content-Type')) h.set('Content-Type', TYPES[ext] || 'application/octet-stream');
  h.set('ETag', head.httpEtag);
  h.set('Accept-Ranges', 'bytes');
  h.set('X-Robots-Tag', 'noindex, nofollow');
  h.set('Cache-Control', ['html', 'json'].includes(ext) ? 'private, no-cache' : 'private, max-age=3600');

  const range = parseRange(request.headers.get('Range'), size);
  if (range === 'bad') { h.set('Content-Range', `bytes */${size}`); return new Response(null, { status: 416, headers: h }); }
  if (request.method === 'HEAD') { h.set('Content-Length', String(size)); return new Response(null, { status: 200, headers: h }); }
  if (range) {
    const obj = await bucket.get(key, { range });
    if (!obj) return plain(404, 'Not found.');
    h.set('Content-Range', `bytes ${range.offset}-${range.offset + range.length - 1}/${size}`);
    h.set('Content-Length', String(range.length));
    return new Response(obj.body, { status: 206, headers: h });
  }
  const obj = await bucket.get(key);
  if (!obj) return plain(404, 'Not found.');
  h.set('Content-Length', String(size));
  return new Response(obj.body, { status: 200, headers: h });
}
