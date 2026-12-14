// Cloudflare Pages Function: private client deliverable pages at /clients/<job>/.
//
// Everything for a job lives in the private R2 bucket bound as CLIENT_DATA (Pages > Settings > Bindings):
//   <job>/index.html, manifest.json, map layers ...   the interactive page (built by the Novak GS QGIS plugin)
//   <job>/index.html, manifest.json, model/ ...         a 3D model page (Make 3D Client Page tool; viewer at /viewer3d/v1/)
//   <job>/downloads/<file>                            the deliverable files
//   <job>/_access.json                                the password check (salted PBKDF2 hash), never served
//   <job>/_account.json                               the client's own settings (see "client accounts" below), never served
// The plugin's "Client Page" button uploads all of it; no website change is needed per job.
//
// A visitor without a valid session sees a Novak-branded password screen. The right password sets an
// HttpOnly cookie for that job only (30 days). The cookie is derived from the stored hash, so setting a
// new password signs everyone out. Map imagery is served with byte ranges (needed for the GeoTIFF layers).
//
// /clients/        one login box for everyone. A client's password opens their project; Gregg's admin password
//                  (Cloudflare secret ADMIN_PASSWORD) opens /clients/admin/. Admin sign-in lasts 24 hours from the
//                  moment you sign in, in that browser, even if it is closed and reopened (Sign Out ends it sooner).
// /clients/admin/  every project, its activity (visits, devices, features used, downloads) and password reset.
// Activity is stored in the D1 database bound as NOVAK_DB. Without that binding the pages still work, untracked.
// The admin home also lists scans of the printed QR codes (functions/q/[code].js)
// and visits to the short links (functions/go/[[path]].js, table go_clicks).
// Saved file links (table go_links) are added from this admin page. The label stays here.

import { QR_CODES, qrDb, purgeScans } from '../q/[code].js';
import { readPackageOrder, packageOrderLines, savePackageOrder, readPackageAccess, packageAccessLines, savePackageAccess, QuoteUserError,
  sendSiteMail, EMAIL_OK } from '../api/quote.js';
import { addGoLink, destinationNote, goCatalog, goDb, isGoSlug, listGoLinks, lookupGo, purgeGo, setGoLinkActive } from '../_lib/go-links.js';

const MAX_AGE = 60 * 60 * 24 * 30;
// Client portals: a company's own address for a job's page, novakgs.com/clientportal/<name>/ (functions/clientportal).
// The job still lives in R2 under its job slug, and its old /clients/<job>/ address sends visitors to the portal.
export const PORTALS = { 'united-country': 'hamele-26-244' };
const portalOf = (job) => Object.keys(PORTALS).find((n) => PORTALS[n] === job) || '';
const jobBase = (job) => (portalOf(job) ? `/clientportal/${portalOf(job)}/` : `/clients/${job}/`);
const COOKIE = 'nv_client';
const TYPES = {
  html: 'text/html; charset=utf-8', json: 'application/json', geojson: 'application/geo+json',
  tif: 'image/tiff', tiff: 'image/tiff', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp',
  pdf: 'application/pdf', csv: 'text/csv; charset=utf-8', kmz: 'application/vnd.google-earth.kmz',
  zip: 'application/zip', dxf: 'application/dxf', gpkg: 'application/geopackage+sqlite3',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', las: 'application/octet-stream',
  laz: 'application/octet-stream',
  // 3D models (DJI Terra 3D Tiles and model downloads) and fly-thru video
  b3dm: 'application/octet-stream', i3dm: 'application/octet-stream', pnts: 'application/octet-stream',
  cmpt: 'application/octet-stream', subtree: 'application/octet-stream', glb: 'model/gltf-binary',
  gltf: 'model/gltf+json', bin: 'application/octet-stream', ktx2: 'image/ktx2', obj: 'text/plain; charset=utf-8',
  mtl: 'text/plain; charset=utf-8', mp4: 'video/mp4', mov: 'video/quicktime',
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

export function readCookie(request, name) {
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

// The Novak-branded card every sign-in screen uses (login, first sign-in, lost password).
const CARD_CSS = `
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
  .opt { font-family: Roboto, system-ui, sans-serif; letter-spacing: 0; text-transform: none; color: #8d97a1; font-size: 12px; }
  input { width: 100%; min-height: 48px; padding: 0 14px; border-radius: 10px; border: 1px solid rgba(255,255,255,.25);
    background: #05070a; color: #eef1f3; font: 16px Roboto, system-ui, sans-serif; margin-top: 6px; }
  input:focus-visible, button:focus-visible, a:focus-visible { outline: 2px solid #e8711a; outline-offset: 2px; }
  button { min-height: 48px; border: 0; border-radius: 999px; background: #e8711a; color: #12161c; font: 600 15px Roboto, system-ui, sans-serif; cursor: pointer; }
  button.alt { background: transparent; color: #eef1f3; border: 1px solid rgba(255,255,255,.3); }
  button.alt:hover { border-color: #e8711a; }
  .btns { display: flex; flex-direction: column; gap: 10px; }
  .err { color: #ffb38a; font-size: 14px; }
  .ok { color: #a8e0b6; font-size: 15px; }
  .note { font-size: 13px; line-height: 1.5; color: #d5dbe0; background: rgba(232,113,26,.1); border: 1px solid rgba(232,113,26,.4); border-radius: 10px; padding: 10px 12px; }
  .help { font-size: 13px; color: #a4adb6; }
  .help a { color: #eef1f3; }
  .sec { margin: 4px 0 0; font-size: 13px; font-weight: 600; letter-spacing: .08em; text-transform: uppercase; color: #eef1f3; }
`;
function cardPage({ status = 200, title, kicker, heading, sub = '', body, canonical = '', cookies = [] }) {
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>${title} | Novak Geospatial Solutions</title>
<link rel="icon" href="/favicon.ico" sizes="any">
${canonical ? `<link rel="canonical" href="${canonical}">` : ''}
<script src="/track.js?v=20261208"></script>
<script src="/topo-fine.js" defer></script>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Roboto:wght@400;500;600;700&family=Roboto+Mono:wght@400;500&display=swap">
<style>${CARD_CSS}</style>
</head>
<body>
<div data-topo-fine aria-hidden="true"></div>
<main class="card">
  <img src="/logo-dark.png" alt="Novak Geospatial Solutions">
  <p class="kicker">${kicker}</p>
  <h1>${heading}</h1>
  ${sub ? `<p class="sub">${sub}</p>` : ''}
  ${body}
</main>
</body>
</html>`;
  const h = new Headers({ 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' });
  cookies.forEach((c) => h.append('Set-Cookie', c));
  return new Response(html, { status, headers: h });
}
const HELP_CONTACT = '<p class="help">Need help? Call or text <a href="tel:+16088200224">(608) 820-0224</a> or email <a href="mailto:info@novakgs.com">info@novakgs.com</a>.</p>';
const PREVIEW_NOTE = '<p class="note" role="status">Preview only: nothing was saved and no email was sent. On novakgs.com this step goes through.</p>';
const ERRORS = {
  locked: 'Too many tries. Please wait 15 minutes and try again.',
  short: 'Passwords need at least 8 characters.',
  match: 'The two passwords don’t match.',
  taken: 'That password can’t be used here. Please choose a different one.',
  email: 'That email address doesn’t look right.',
  bad: 'Something went wrong with that form. Please try again.',
  admin: 'Admin view: nothing is saved from here.',
};
const errLine = (e) => (e && ERRORS[e] ? `<p class="err" role="alert">${ERRORS[e]}</p>` : '');

export function loginPage(base, access, status, error) {
  const general = !!access.general;
  const title = esc(access.title || 'Project Deliverables');
  const sub = esc(access.subtitle || '');
  const body = `<p>${general ? 'Enter the password Novak Geospatial Solutions&trade; gave you for your project. It opens your interactive map and all of your files.' : 'This page and its files were prepared for you by Novak Geospatial Solutions&trade;. Enter the password you were given to open them.'}</p>
  <form method="post" action="${base}" style="display: flex; flex-direction: column; gap: 14px">
    <div><label for="pw">Password</label><input id="pw" name="password" type="password" autocomplete="current-password" required autofocus></div>
    ${error === 'locked' ? '<p class="err" role="alert">Too many tries. Please wait 15 minutes and try again.</p>' : error ? '<p class="err" role="alert">That password didn’t work. Please try again.</p>' : ''}
    <button type="submit">${general ? 'Open My Project' : 'Open the Deliverables'}</button>
  </form>
  <p class="help"><a href="${base}_reset/">Forgot Your Password?</a></p>
  ${general ? '<p class="help"><a href="/">&larr; Back to novakgs.com</a></p>' : ''}
  <p class="help">Need the password? Call or text <a href="tel:+16088200224">(608) 820-0224</a> or email <a href="mailto:info@novakgs.com">info@novakgs.com</a>.</p>
  <p class="help">Visits, page use, and downloads are logged for project support. <a href="/privacy/">Privacy</a></p>`;
  return cardPage({ status, title, kicker: general ? 'Client Login' : 'Private Project Deliverables', heading: title, sub, body,
    canonical: general ? 'https://novakgs.com/clients/' : '' });
}

// First sign-in: the client may choose their own password and leave an email for lost-password links.
export function welcomePage(base, access, { email = '', portal = false, error = '', notice = '', status = 200 } = {}) {
  const title = esc(access.title || 'Project Deliverables');
  const body = `<p>You’re signed in. You can keep the password you were given, or choose your own now. Add your email so you can reset the password yourself if it’s ever lost.</p>
  ${portal ? '<p class="note">Everyone at your company signs in to this portal with the same password. If you change it, everyone else is signed out and will need the new one.</p>' : ''}
  ${notice === 'preview' ? PREVIEW_NOTE : ''}
  <form method="post" action="${base}_account/" style="display: flex; flex-direction: column; gap: 14px">
    <div><label for="em">Email for Password Resets <span class="opt">(optional)</span></label><input id="em" name="email" type="email" autocomplete="email" value="${esc(email)}" maxlength="160"></div>
    <p class="sec">Choose Your Own Password <span class="opt">(optional, 8+ characters)</span></p>
    <div><label for="pw1">New Password</label><input id="pw1" name="password" type="password" autocomplete="new-password" minlength="8"></div>
    <div><label for="pw2">Confirm New Password</label><input id="pw2" name="password2" type="password" autocomplete="new-password" minlength="8"></div>
    ${errLine(error)}
    <div class="btns"><button type="submit">Save and Continue</button>
    <button class="alt" type="submit" name="skip" value="1" formnovalidate>Skip for Now</button></div>
  </form>
  ${HELP_CONTACT}`;
  return cardPage({ status, title: 'Welcome', kicker: 'Welcome', heading: title, sub: esc(access.subtitle || ''), body });
}

// Lost password: ask for the email on file. The answer is the same whether or not it matches, so nobody learns who has an account.
export function forgotPage(base, access, { sent = false, error = '', notice = '', status = 200 } = {}) {
  const general = !!access.general;
  const title = esc(general ? 'Reset Your Password' : access.title || 'Project Deliverables');
  const body = sent
    ? `<p class="ok" role="status">If that email is on file for a project, a reset link is on its way. It works once, for one hour.</p>
  ${notice === 'preview' ? PREVIEW_NOTE : ''}
  <p>Don’t see it in a few minutes? Check your spam folder, or ask again.</p>
  <p class="help"><a href="${base}">&larr; Back to Sign In</a></p>
  ${HELP_CONTACT}`
    : `<p>Enter the email you saved for password resets. We’ll send you a link to choose a new password.</p>
  <form method="post" action="${base}_reset/" style="display: flex; flex-direction: column; gap: 14px">
    <div><label for="em">Email</label><input id="em" name="email" type="email" autocomplete="email" required autofocus maxlength="160"></div>
    ${errLine(error)}
    <button type="submit">Email Me a Reset Link</button>
  </form>
  <p class="help">No email on file? Call or text <a href="tel:+16088200224">(608) 820-0224</a> or email <a href="mailto:info@novakgs.com">info@novakgs.com</a> and we’ll set a new password for you.</p>
  <p class="help"><a href="${base}">&larr; Back to Sign In</a></p>`;
  return cardPage({ status, title: 'Reset Your Password', kicker: 'Reset Your Password', heading: title,
    sub: general ? '' : esc(access.subtitle || ''), body });
}

// The page a reset link opens: choose a new password (or a note that the link no longer works).
export function resetPage(base, access, token, { bad = false, error = '', notice = '', status = 200 } = {}) {
  const title = esc(access.title || 'Project Deliverables');
  const body = bad
    ? `<p class="err" role="alert">This reset link has expired or was already used.</p>
  <p>Reset links work once, for one hour. You can ask for a new one.</p>
  <p class="help"><a href="${base}_reset/">Email Me a New Link</a></p>
  ${HELP_CONTACT}`
    : `<p>Choose a new password for this page. You’ll be signed in right after.</p>
  ${notice === 'preview' ? PREVIEW_NOTE : ''}
  <form method="post" action="${base}_reset/${esc(token)}" style="display: flex; flex-direction: column; gap: 14px">
    <div><label for="pw1">New Password</label><input id="pw1" name="password" type="password" autocomplete="new-password" minlength="8" required autofocus></div>
    <div><label for="pw2">Confirm New Password</label><input id="pw2" name="password2" type="password" autocomplete="new-password" minlength="8" required></div>
    ${errLine(error)}
    <button type="submit">Save and Sign In</button>
  </form>
  ${HELP_CONTACT}`;
  return cardPage({ status, title: 'Reset Your Password', kicker: 'Reset Your Password', heading: title, sub: esc(access.subtitle || ''), body });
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

// ---------------------------------------------------------------------------------------------- admin session
const ADMIN_COOKIE = 'nv_admin';
const ADMIN_TTL = 24 * 60 * 60;            // seconds an admin sign-in lasts, counted from sign-in
const TZ = 'America/Chicago';
// Public sample pages tracked like client projects (functions/samples/<name>/_middleware.js logs them).
// Visits are stored in the same events table under these pseudo job names.
export const SAMPLES = {
  'sample-volumetrics': { site: 'Sample Deliverable: Volumetrics', path: '/samples/volumetrics/' },
  'sample-inspections': { site: 'Sample Deliverable: Inspections', path: '/samples/inspections/' },
};
const SLUG_RE = /^[a-z0-9][a-z0-9-]{2,80}$/;

async function adminKey(env) {
  const raw = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('novak-admin-v1:' + env.ADMIN_PASSWORD));
  return crypto.subtle.importKey('raw', raw, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
}
async function adminSig(env, exp) {
  return hex(await crypto.subtle.sign('HMAC', await adminKey(env), new TextEncoder().encode('admin:' + exp)));
}
async function isAdmin(request, env) {
  if (!env.ADMIN_PASSWORD) return false;
  const [exp, sig] = readCookie(request, ADMIN_COOKIE).split('.');
  if (!exp || !sig || Number(exp) < Date.now() / 1000) return false;
  return safeEqual(sig, await adminSig(env, exp));
}
// The cookie is kept by the browser (Max-Age) until the signed expiry, so one sign-in per browser lasts 24 hours,
// across browser restarts. Pass the request of an already verified admin to re-send the cookie with the same
// expiry; without it (a fresh password sign-in) a new 24-hour window starts. Activity never extends the window.
async function adminCookie(env, request) {
  const now = Math.floor(Date.now() / 1000);
  let exp = request ? Number(readCookie(request, ADMIN_COOKIE).split('.')[0]) : 0;
  if (!(exp > now) || exp > now + ADMIN_TTL) exp = now + ADMIN_TTL;
  return `${ADMIN_COOKIE}=${exp}.${await adminSig(env, exp)}; Path=/clients/; Max-Age=${exp - now}; HttpOnly; Secure; SameSite=Lax`;
}
const clearAdmin = `${ADMIN_COOKIE}=; Path=/clients/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`;

function redirect(location, cookies = []) {
  const h = new Headers({ Location: location, 'Cache-Control': 'no-store' });
  cookies.forEach((c) => h.append('Set-Cookie', c));
  return new Response(null, { status: 303, headers: h });
}

// ---------------------------------------------------------------------------------------------- tracking (D1)
let schemaReady = false;
async function db(env) {
  const d = env.NOVAK_DB;
  if (!d) return null;
  if (!schemaReady) {
    await d.batch([
      d.prepare(`CREATE TABLE IF NOT EXISTS events (id INTEGER PRIMARY KEY, ts INTEGER, job TEXT, sid TEXT, kind TEXT,
        detail TEXT, device TEXT, os TEXT, browser TEXT, city TEXT, region TEXT, country TEXT, iph TEXT)`),
      d.prepare('CREATE INDEX IF NOT EXISTS events_job_ts ON events (job, ts)'),
      d.prepare('CREATE TABLE IF NOT EXISTS fails (ip TEXT, ts INTEGER)'),
      d.prepare('CREATE INDEX IF NOT EXISTS fails_ip_ts ON fails (ip, ts)'),
    ]);
    schemaReady = true;
  }
  return d;
}

function client(request) {
  const ua = request.headers.get('User-Agent') || '';
  const device = /iPad|Tablet/i.test(ua) ? 'Tablet' : /Mobi|iPhone|Android/i.test(ua) ? 'Phone' : 'Computer';
  const os = /iPhone|iPad|iPod/.test(ua) ? 'iOS' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows'
    : /Mac OS X|Macintosh/.test(ua) ? 'Mac' : /CrOS/.test(ua) ? 'ChromeOS' : /Linux/.test(ua) ? 'Linux' : 'Other';
  const browser = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /SamsungBrowser/.test(ua) ? 'Samsung'
    : /Firefox|FxiOS/.test(ua) ? 'Firefox' : /Chrome|CriOS/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : 'Other';
  const cf = request.cf || {};
  return { device, os, browser, city: cf.city || '', region: cf.regionCode || cf.region || '', country: cf.country || '',
    ip: request.headers.get('CF-Connecting-IP') || '' };
}
async function ipHash(ip) {
  return hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('novak-ip:' + ip))).slice(0, 10);
}
export async function logEvents(env, request, job, sid, list) {
  try {
    const d = await db(env);
    if (!d || !list.length) return;
    const c = client(request);
    const iph = await ipHash(c.ip);
    const st = d.prepare(`INSERT INTO events (ts, job, sid, kind, detail, device, os, browser, city, region, country, iph)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    if (Math.random() < 0.02) await purge(d);
    await d.batch(list.map(([kind, detail, ts]) => st.bind(ts || Date.now(), job, sid || '', kind, String(detail || '').slice(0, 160),
      c.device, c.os, c.browser, c.city, c.region, c.country, iph)));
  } catch (e) { /* tracking must never break the page */ }
}
// keep activity for 180 days (the privacy page promises this) and failed logins for a day
async function purge(d) {
  await d.batch([d.prepare('DELETE FROM events WHERE ts < ?').bind(Date.now() - 180 * 86400e3),
    d.prepare('DELETE FROM fails WHERE ts < ?').bind(Date.now() - 86400e3)]);
}
async function lockedOut(env, ip) {
  try {
    const d = await db(env);
    if (!d) return false;
    const r = await d.prepare('SELECT COUNT(*) AS n FROM fails WHERE ip = ? AND ts > ?').bind(ip, Date.now() - 15 * 60e3).first();
    return (r && r.n) >= 10;
  } catch { return false; }
}
async function noteFail(env, ip) {
  try { const d = await db(env); if (d) await d.prepare('INSERT INTO fails (ip, ts) VALUES (?, ?)').bind(ip, Date.now()).run(); } catch {}
}

// Injected into a client's page: reports which tabs, layers, views and tools they use, and how long they look.
export const BEACON = (base) => `<script>(()=>{const U='${base}_t',q=[];let t,on=Date.now();
const tx=(e)=>((e&&(e.innerText||e.textContent))||'').replace(/\\s+/g,' ').trim().slice(0,70);
function send(){if(!q.length)return;const b=JSON.stringify(q.splice(0,40));try{navigator.sendBeacon(U,new Blob([b],{type:'application/json'}))}catch(e){fetch(U,{method:'POST',body:b,keepalive:true})}}
function ev(k,d){q.push([k,d,Date.now()]);clearTimeout(t);t=setTimeout(send,5000)}
function flush(){const s=Math.round((Date.now()-on)/1000);if(s>1)ev('time',s);on=Date.now();send()}
ev('screen',innerWidth+'x'+innerHeight+(matchMedia('(pointer:coarse)').matches?' touch':''));
const where=(el)=>{const g=el.closest('.grp');return (g?tx(g.querySelector('.gh')).replace(/\\d+(\\.\\d+)? ?cm$|\\d+ piles$/,'').trim()+' › ':'')+tx(el.closest('.row')&&el.closest('.row').querySelector('.nm'))};
document.addEventListener('click',(e)=>{const b=e.target.closest('button,a,.row,tr,li');if(!b)return;
 if(b.closest('.tabs'))return ev('tab',tx(b));if(b.closest('#views'))return ev('view',tx(b));if(b.closest('.bases'))return ev('base',tx(b));
 if(b.closest('header'))return ev('tool',tx(b)||b.title);if(b.matches('a[href*="downloads/"]'))return;
 if(b.closest('#p_results'))return ev('results',tx(b));
 if(b.matches('a[href*="/files/"]'))return;const t2=tx(b)||b.getAttribute('aria-label')||b.title;if(t2&&b.matches('button,a,[role=tab]'))ev('click',t2);},true);
document.addEventListener('change',(e)=>{const i=e.target;if(!i.closest||!i.closest('#panel'))return;
 if(i.type==='checkbox')ev('layer',(i.checked?'On: ':'Off: ')+where(i));else if(i.type==='range')ev('opacity',where(i)+' '+i.value+'%')},true);
let mc=0;document.addEventListener('click',(e)=>{if(e.target.tagName==='CANVAS'&&e.target.closest('#map')&&Date.now()-mc>3000){mc=Date.now();ev('map','Clicked the map')}},true);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')flush();else on=Date.now()});
addEventListener('pagehide',flush);setInterval(()=>{if(document.visibilityState==='visible')flush()},120000)})();</script>`;
// one visit = one browser session (the cookie ends when the browser closes)
export const newSid = () => hex(crypto.getRandomValues(new Uint8Array(8)));
const sidCookie = (s, base) => `nv_sid=${s}; Path=${base}; HttpOnly; Secure; SameSite=Lax`;
export const UI_KINDS = ['click', 'tab', 'view', 'base', 'tool', 'layer', 'opacity', 'results', 'map', 'screen', 'time'];

// ---------------------------------------------------------------------------------------------- client accounts
// <job>/_account.json holds what the client sets for themselves. The QGIS plugin never writes it, so a republish keeps it.
//   email, emailSet          where lost-password links go (the client adds it at first sign-in, or Gregg on the admin page)
//   hash, salt, iter, pwSet  a password the client chose; it takes the place of _access.json's until Gregg sets a new one
//   offered                  when the client answered the first sign-in screen (choose a password, add an email, or skip)
//   reset { th, exp }        SHA-256 of a one-hour, one-use reset link's token
//   find, fk, fh             a keyed hash of the current password, so the Client Login page finds a project with one quick
//                            hash instead of a slow check of every project (the slow check still confirms the match)
// On a branch preview (<branch>.novags-site.pages.dev) these screens work but nothing is written and no email is sent.
const RESET_TTL = 60 * 60e3;
const isPreview = (request) => /\.novags-site\.pages\.dev$/i.test(new URL(request.url).hostname);
const nowIso = () => new Date().toISOString().slice(0, 19);
const sha256hex = async (s) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
async function readAccount(bucket, job) {
  const o = await bucket.get(`${job}/_account.json`);
  if (!o) return {};
  try { const a = await o.json(); return a && typeof a === 'object' && !Array.isArray(a) ? a : {}; } catch { return {}; }
}
const writeAccount = (bucket, job, a) => bucket.put(`${job}/_account.json`, JSON.stringify(a), { httpMetadata: { contentType: 'application/json' } });
// the password check in force: the client's own if they chose one, otherwise the one Gregg set
function effective(access, account) {
  return account && account.hash && account.salt ? { ...access, salt: account.salt, iter: account.iter || 100000, hash: account.hash } : access;
}
async function finderKey(env) {
  if (!env.ADMIN_PASSWORD) return null;
  const raw = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('novak-find-v1:' + env.ADMIN_PASSWORD));
  return { id: (await sha256hex('novak-find-id:' + env.ADMIN_PASSWORD)).slice(0, 8),
    key: await crypto.subtle.importKey('raw', raw, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']) };
}
const finderOf = async (fk, password) => hex(await crypto.subtle.sign('HMAC', fk.key, new TextEncoder().encode(password)));
const isIndexed = (fk, account, eff) => !!(fk && account.find && account.fk === fk.id && account.fh === String(eff.hash).slice(0, 16));
const lookupFields = async (fk, password, hash) => (fk ? { find: await finderOf(fk, password), fk: fk.id, fh: String(hash).slice(0, 16) } : {});
// note a password that just worked, so the Client Login page finds this project quickly from now on
async function indexPassword(env, bucket, job, password, eff, request) {
  try {
    if (isPreview(request)) return;
    const fk = await finderKey(env);
    if (!fk) return;
    const a = await readAccount(bucket, job);
    if (isIndexed(fk, a, eff)) return;
    await writeAccount(bucket, job, { ...a, ...(await lookupFields(fk, password, eff.hash)) });
  } catch (e) { /* only a speed-up; never break a sign-in */ }
}
// does another project already open with this password? (the Client Login page needs each one to be unique)
async function passwordInUse(env, bucket, job, password) {
  const fk = await finderKey(env);
  if (!fk) return false;
  const find = await finderOf(fk, password);
  const jobs = (await listJobs(bucket)).filter((j) => j !== job);
  const hits = await Promise.all(jobs.map(async (j) => {
    const a = await readAccount(bucket, j);
    if (a.find !== find || a.fk !== fk.id) return false;
    const o = await bucket.get(`${j}/_access.json`);
    if (!o) return false;
    try { return isIndexed(fk, a, effective(await o.json(), a)); } catch { return false; }
  }));
  return hits.some(Boolean);
}
// the client's own password (first sign-in screen or a reset link). Gregg's copy in _pw.json is cleared: he never sees it.
async function setClientPassword(env, bucket, job, password, by) {
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
  const hash = await pbkdf2(password, salt, 100000);
  const now = nowIso();
  const a = await readAccount(bucket, job);
  const next = { ...a, salt, iter: 100000, hash, pwSet: now, pwBy: by, offered: a.offered || now, ...(await lookupFields(await finderKey(env), password, hash)) };
  delete next.reset;
  await writeAccount(bucket, job, next);
  await bucket.put(`${job}/_pw.json`, JSON.stringify({ pw: '', client: true, updated: now, by }), { httpMetadata: { contentType: 'application/json' } });
  return next;
}
const sessionCookie = (token, base) => `${COOKIE}=${token}; Path=${base}; Max-Age=${MAX_AGE}; HttpOnly; Secure; SameSite=Lax`;
// after a sign-in: the first-sign-in screen once, then the page itself
const landing = (base, account) => (account && account.offered ? base : base + '_account/');
const sameOrigin = (request) => { const o = request.headers.get('Origin'); return !o || o === new URL(request.url).origin; };
async function readNewPassword(f) {
  const pw = String(f.get('password') || '');
  const pw2 = String(f.get('password2') || '');
  if (pw.length < 8) return { error: 'short' };
  if (pw !== pw2) return { error: 'match' };
  return { pw };
}

// a reset link for each matching project, in one email
async function sendResetLinks(env, request, bucket, email, matches) {
  const origin = new URL(request.url).origin;
  const items = [];
  for (const { job, account, title } of matches) {
    const token = hex(crypto.getRandomValues(new Uint8Array(32)));
    await writeAccount(bucket, job, { ...account, reset: { th: await sha256hex(token), exp: Date.now() + RESET_TTL } });
    items.push({ title, link: `${origin}${jobBase(job)}_reset/${token}` });
  }
  if (!items.length) return;
  const html = `<div style="font:15px/1.55 Arial,Helvetica,sans-serif;color:#1d232a">
<p>Hi,</p>
<p>Someone asked to reset the password for your Novak Geospatial Solutions&trade; project page. To choose a new password, open the link below. It works once, for one hour.</p>
<ul>${items.map((x) => `<li style="margin:6px 0"><a href="${esc(x.link)}">Reset the password for ${esc(x.title)}</a></li>`).join('')}</ul>
<p>If you didn’t ask for this, you can ignore this email. Your password stays the same.</p>
<p>Novak Geospatial Solutions&trade;<br><a href="https://novakgs.com/">novakgs.com</a> &middot; (608) 820-0224</p></div>`;
  const r = await sendSiteMail(env, email, 'Reset Your Novak Geospatial Solutions™ Password', html);
  if (!r.ok) console.error('password reset email failed:', r.reason);
}
const projectTitle = (access, job) => String((access && access.title) || job);

// /clients/_reset/ : lost password from the Client Login page. One email can be on several projects (an agent's listings).
async function generalReset(request, env, bucket, waitUntil) {
  const page = { general: true, title: 'Reset Your Password' };
  if (request.method === 'GET' || request.method === 'HEAD') return forgotPage('/clients/', page);
  if (request.method !== 'POST' || !sameOrigin(request)) return plain(405, 'Not allowed.');
  const ip = client(request).ip;
  if (await lockedOut(env, ip)) return forgotPage('/clients/', page, { error: 'locked', status: 429 });
  waitUntil(noteFail(env, ip));   // every request counts toward the 15-minute limit
  let email = '';
  try { email = String((await request.formData()).get('email') || '').trim().slice(0, 160).toLowerCase(); } catch { return forgotPage('/clients/', page, { error: 'bad', status: 400 }); }
  if (!EMAIL_OK.test(email)) return forgotPage('/clients/', page, { error: 'email', status: 400 });
  if (isPreview(request)) return forgotPage('/clients/', page, { sent: true, notice: 'preview' });
  const jobs = await listJobs(bucket);
  const matches = (await Promise.all(jobs.map(async (job) => {
    const account = await readAccount(bucket, job);
    if (String(account.email || '').toLowerCase() !== email) return null;
    const o = await bucket.get(`${job}/_access.json`);
    if (!o) return null;
    try { return { job, account, title: projectTitle(await o.json(), job) }; } catch { return null; }
  }))).filter(Boolean);
  waitUntil(sendResetLinks(env, request, bucket, email, matches));
  return forgotPage('/clients/', page, { sent: true });
}

// <base>_account/ : the first sign-in screen
async function accountRoute(c) {
  const { request, env, bucket, job, base, access, account, signedIn, admin } = c;
  if (!signedIn) return redirect(base);
  const portal = !!portalOf(job);
  if (request.method === 'GET' || request.method === 'HEAD') return welcomePage(base, access, { email: account.email, portal });
  if (request.method !== 'POST' || !sameOrigin(request)) return plain(405, 'Not allowed.');
  let f;
  try { f = await request.formData(); } catch { return welcomePage(base, access, { portal, error: 'bad', status: 400 }); }
  const skip = !!f.get('skip');
  const email = String(f.get('email') || '').trim().slice(0, 160);
  const again = (error, status = 400) => welcomePage(base, access, { email, portal, error, status });
  if (admin) return again('admin', 200);   // Gregg viewing as admin: nothing is saved
  let pw = '';
  if (!skip) {
    if (email && !EMAIL_OK.test(email)) return again('email');
    if (f.get('password') || f.get('password2')) {
      const r = await readNewPassword(f);
      if (r.error) return again(r.error);
      if (await passwordInUse(env, bucket, job, r.pw)) return again('taken');
      pw = r.pw;
    }
  }
  if (isPreview(request)) return welcomePage(base, access, { email, portal, notice: 'preview' });
  const now = nowIso();
  const next = { ...account, offered: account.offered || now };
  if (!skip && email) Object.assign(next, { email, emailSet: now });
  await writeAccount(bucket, job, next);
  if (!pw) return redirect(base);
  const acc = await setClientPassword(env, bucket, job, pw, 'Client (first sign-in)');
  return redirect(base, [sessionCookie(await sessionToken(effective(access, acc), job), base)]);
}

// <base>_reset/ (ask for a link) and <base>_reset/<token> (the link itself)
async function resetRoute(c, token) {
  const { request, env, bucket, job, base, access, account, waitUntil } = c;
  const ip = client(request).ip;
  if (!token) {
    if (request.method === 'GET' || request.method === 'HEAD') return forgotPage(base, access);
    if (request.method !== 'POST' || !sameOrigin(request)) return plain(405, 'Not allowed.');
    if (await lockedOut(env, ip)) return forgotPage(base, access, { error: 'locked', status: 429 });
    waitUntil(noteFail(env, ip));
    let email = '';
    try { email = String((await request.formData()).get('email') || '').trim().slice(0, 160).toLowerCase(); } catch { return forgotPage(base, access, { error: 'bad', status: 400 }); }
    if (!EMAIL_OK.test(email)) return forgotPage(base, access, { error: 'email', status: 400 });
    if (isPreview(request)) return forgotPage(base, access, { sent: true, notice: 'preview' });
    if (String(account.email || '').toLowerCase() === email) waitUntil(sendResetLinks(env, request, bucket, email, [{ job, account, title: projectTitle(access, job) }]));
    return forgotPage(base, access, { sent: true });
  }
  const r = account.reset;
  const valid = /^[a-f0-9]{64}$/.test(token) && r && r.th && Number(r.exp) > Date.now() && safeEqual(r.th, await sha256hex(token));
  if (!valid) {
    if (request.method === 'POST') waitUntil(noteFail(env, ip));
    return resetPage(base, access, token, { bad: true, status: 410 });
  }
  if (request.method === 'GET' || request.method === 'HEAD') return resetPage(base, access, token);
  if (request.method !== 'POST' || !sameOrigin(request)) return plain(405, 'Not allowed.');
  if (await lockedOut(env, ip)) return resetPage(base, access, token, { error: 'locked', status: 429 });
  let f;
  try { f = await request.formData(); } catch { return resetPage(base, access, token, { error: 'bad', status: 400 }); }
  const n = await readNewPassword(f);
  if (n.error) return resetPage(base, access, token, { error: n.error, status: 400 });
  if (await passwordInUse(env, bucket, job, n.pw)) return resetPage(base, access, token, { error: 'taken', status: 400 });
  if (isPreview(request)) return resetPage(base, access, token, { notice: 'preview' });
  const acc = await setClientPassword(env, bucket, job, n.pw, 'Client (reset link)');
  const s = c.sid || newSid();
  waitUntil(logEvents(env, request, job, s, [['login', 'Password reset link']]));
  return redirect(base, [sessionCookie(await sessionToken(effective(access, acc), job), base), sidCookie(s, base)]);
}

// ---------------------------------------------------------------------------------------------- general login
// Projects with a quick lookup are found with one keyed hash, however many there are. Projects without one yet (no one has
// signed in to them since the lookup was added, and Gregg hasn't set their password on the admin page) are checked one by
// one, newest first, up to this many per sign-in, because each check is a deliberately slow hash.
const MAX_UNINDEXED = 40;
async function generalLogin(request, env, bucket, waitUntil) {
  const page = { general: true, title: 'Project Login' };
  if (request.method === 'GET' || request.method === 'HEAD') {
    if (await isAdmin(request, env)) return redirect('/clients/admin/', [await adminCookie(env, request)]);
    return loginPage('/clients/', page, 200, false);
  }
  if (request.method !== 'POST') return plain(405, 'Not allowed.');
  const ip = client(request).ip;
  if (await lockedOut(env, ip)) return loginPage('/clients/', page, 429, 'locked');
  let given = '';
  try { given = String((await request.formData()).get('password') || ''); } catch { return loginPage('/clients/', page, 400, true); }
  if (!given) return loginPage('/clients/', page, 401, true);
  if (env.ADMIN_PASSWORD && safeEqual(given, env.ADMIN_PASSWORD)) return redirect('/clients/admin/', [await adminCookie(env)]);
  const fk = await finderKey(env);
  const find = fk ? await finderOf(fk, given) : '';
  const jobs = await listJobs(bucket);
  const all = (await Promise.all(jobs.map(async (job) => {
    const [o, account] = await Promise.all([bucket.get(`${job}/_access.json`), readAccount(bucket, job)]);
    if (!o) return null;
    try {
      const a = await o.json();
      if (!a.hash || !a.salt) return null;
      const eff = effective(a, account);
      return { job, account, eff, t: o.uploaded.getTime(), ix: isIndexed(fk, account, eff) };
    } catch { return null; }
  }))).filter(Boolean);
  const hinted = all.filter((x) => x.ix && x.account.find === find);
  const unindexed = all.filter((x) => !x.ix).sort((x, y) => y.t - x.t).slice(0, MAX_UNINDEXED);
  for (const x of [...hinted, ...unindexed]) {
    if (safeEqual(await pbkdf2(given, x.eff.salt, x.eff.iter || 100000), x.eff.hash)) {
      const base = jobBase(x.job);
      const s = newSid();
      waitUntil(logEvents(env, request, x.job, s, [['login', 'Client Login page']]));
      if (!x.ix) waitUntil(indexPassword(env, bucket, x.job, given, x.eff, request));
      return redirect(landing(base, x.account), [sessionCookie(await sessionToken(x.eff, x.job), base), sidCookie(s, base)]);
    }
  }
  waitUntil(noteFail(env, ip));
  return loginPage('/clients/', page, 401, true);
}

async function listJobs(bucket) {
  const out = [];
  let cursor;
  do {
    const l = await bucket.list({ delimiter: '/', limit: 1000, cursor });
    (l.delimitedPrefixes || []).forEach((p) => { const j = p.replace(/\/$/, ''); if (SLUG_RE.test(j) && j !== 'admin') out.push(j); });
    cursor = l.truncated ? l.cursor : undefined;
  } while (cursor);
  return out;
}

// ---------------------------------------------------------------------------------------------- admin pages
const fmtTime = (ms, opts = {}) => ms ? new Intl.DateTimeFormat('en-US', { timeZone: TZ, month: 'short', day: 'numeric',
  hour: 'numeric', minute: '2-digit', ...opts }).format(new Date(ms)) : '—';
const fmtDate = (ms) => ms ? new Intl.DateTimeFormat('en-US', { timeZone: TZ, month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(ms)) : '—';
function ago(ms) {
  if (!ms) return 'Never';
  const s = (Date.now() - ms) / 1000;
  if (s < 90) return 'Just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} hr ago`;
  if (s < 86400 * 30) return `${Math.round(s / 86400)} days ago`;
  return fmtDate(ms);
}
function dur(sec) {
  sec = Math.round(sec || 0);
  if (sec < 60) return `${sec} sec`;
  const m = Math.round(sec / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} hr ${m % 60} min`;
}
const place = (r) => [r.city, r.region, r.country && r.country !== 'US' ? r.country : ''].filter(Boolean).join(', ') || 'Unknown';
const KIND_LABEL = { view: 'Quick View', tab: 'Panel Tab', layer: 'Layer', opacity: 'Opacity', base: 'Base Map', tool: 'Tool',
  results: 'Results', map: 'Map', click: 'Clicked', download: 'Download', login: 'Signed In', page: 'Opened the Page', time: 'Time', screen: 'Screen',
  source: 'Came From', order: 'Package Order' };
const srcName = (code) => (code && QR_CODES[code] ? QR_CODES[code].name : code) || 'Direct (no tracked link)';

export const ADMIN_CSS = `
  :root { color-scheme: light; --o:#e8711a; --ink:#151b22; --mut:#5d6873; --line:#e3e7eb; --bg:#f4f6f8; }
  * { box-sizing: border-box; }
  body { margin:0; background:var(--bg); color:var(--ink); font-family:Roboto, "Segoe UI", system-ui, Arial, sans-serif; -webkit-font-smoothing:antialiased; }
  a { color:inherit; }
  .band { background:#0a0d12; border-bottom:4px solid var(--o); color:#eef1f3; }
  .band .in { max-width:1180px; margin:0 auto; padding:12px 18px; display:flex; align-items:center; gap:14px; flex-wrap:wrap; }
  .band img { height:46px; }
  .band .k { font:600 11px/1 "Roboto Mono", Consolas, monospace; letter-spacing:.2em; text-transform:uppercase; color:var(--o); }
  .band .sp { flex:1; }
  .band a.btn { color:#e6eaee; text-decoration:none; border:1px solid rgba(255,255,255,.22); border-radius:999px; padding:9px 16px; font-size:14px; }
  .band a.btn:hover { border-color:var(--o); color:var(--o); }
  main { max-width:1180px; margin:0 auto; padding:22px 18px 60px; }
  h1 { margin:0 0 4px; font-size:26px; }
  h2 { margin:30px 0 10px; font-size:17px; }
  .sub { color:var(--mut); margin:0 0 18px; font-size:14px; }
  .note { background:#fff6ee; border:1px solid #f6c9a4; border-radius:10px; padding:12px 14px; font-size:14px; margin:0 0 18px; }
  .ok { background:#eef8f0; border-color:#a8d9b2; }
  .card { background:#fff; border:1px solid var(--line); border-radius:12px; overflow:hidden; }
  table { width:100%; border-collapse:collapse; font-size:14px; }
  th { text-align:left; font:600 11px/1.2 "Roboto Mono", Consolas, monospace; letter-spacing:.1em; text-transform:uppercase; color:var(--mut);
    padding:11px 12px; border-bottom:1px solid var(--line); background:#fafbfc; white-space:nowrap; }
  td { padding:11px 12px; border-bottom:1px solid var(--line); vertical-align:top; }
  tr:last-child td { border-bottom:0; }
  td.n { text-align:right; font-variant-numeric:tabular-nums; white-space:nowrap; }
  .muted { color:var(--mut); font-size:13px; }
  .pill { display:inline-block; text-decoration:none; border:1px solid #cfd6dd; border-radius:999px; padding:6px 12px; font-size:13px; white-space:nowrap; background:#fff; cursor:pointer; color:var(--ink); }
  .pill:hover { border-color:var(--o); color:var(--o); }
  .pill.o { background:var(--o); border-color:var(--o); color:#12161c; font-weight:600; }
  .pill.o:hover { filter:brightness(1.06); color:#12161c; }
  .acts { display:flex; gap:6px; flex-wrap:wrap; justify-content:flex-end; }
  .tiles { display:grid; grid-template-columns:repeat(auto-fit, minmax(150px, 1fr)); gap:12px; }
  .tile { background:#fff; border:1px solid var(--line); border-top:3px solid var(--o); border-radius:12px; padding:14px; }
  .tile b { display:block; font-size:24px; }
  .tile span { font-size:12px; color:var(--mut); text-transform:uppercase; letter-spacing:.08em; }
  .two { display:grid; grid-template-columns:1fr 1fr; gap:16px; }
  details summary { cursor:pointer; list-style:none; }
  details summary::-webkit-details-marker { display:none; }
  details[open] summary .chev { transform:rotate(90deg); }
  .chev { display:inline-block; transition:transform .15s; color:var(--o); margin-right:6px; }
  .tl { margin:8px 0 2px 18px; padding:0; list-style:none; border-left:2px solid var(--line); }
  .tl li { padding:3px 0 3px 12px; font-size:13px; }
  .tl li time { color:var(--mut); font-variant-numeric:tabular-nums; margin-right:8px; }
  .tl .k { font-weight:600; }
  .pw { display:flex; gap:8px; align-items:center; flex-wrap:wrap; padding:14px; }
  .pw code { font:15px "Roboto Mono", Consolas, monospace; background:#f2f4f6; padding:8px 12px; border-radius:8px; min-width:180px; }
  form.reset { display:flex; gap:8px; flex-wrap:wrap; padding:0 14px 14px; align-items:center; }
  form.reset input { min-height:38px; padding:0 12px; border:1px solid #cfd6dd; border-radius:8px; font:15px Roboto, system-ui, sans-serif; min-width:220px; }
  form.golink { display:flex; gap:8px; flex-wrap:wrap; padding:14px; align-items:center; }
  form.golink input { min-height:38px; padding:0 12px; border:1px solid #cfd6dd; border-radius:8px; font:15px Roboto, system-ui, sans-serif; }
  form.golink input[name="slug"] { width:160px; font-family:"Roboto Mono", Consolas, monospace; }
  form.golink input[name="target_url"] { flex:1; min-width:220px; }
  form.golink input[name="label"] { width:220px; }
  td form.toggle { margin-top:8px; }
  .bar { height:8px; background:#eef1f4; border-radius:4px; overflow:hidden; min-width:60px; }
  .bar i { display:block; height:100%; background:var(--o); }
  .show-s { display:none; }
  @media (max-width: 760px) { .band img { height:36px; } .band a.btn { padding:7px 12px; font-size:13px; } .band .in { gap:8px; } .two { grid-template-columns:1fr; } .hide-s { display:none; } .show-s { display:inline; } td, th { padding:9px 8px; } .acts { justify-content:flex-start; } }
`;
function adminShell(title, body, cookie) {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow"><title>${esc(title)} | Novak GS Admin</title><link rel="icon" href="/favicon.ico" sizes="any">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Roboto:wght@400;500;600;700&family=Roboto+Mono:wght@400;500&display=swap">
<style>${ADMIN_CSS}</style></head><body>
<div class="band"><div class="in"><a href="/clients/admin/"><img src="/logo-dark.png" alt="Novak Geospatial Solutions"></a><span class="k">Admin</span><span class="sp"></span>
<a class="btn" href="/clients/admin/">All Projects</a><a class="btn" href="/">Website</a><a class="btn" href="/clients/admin/logout">Sign Out</a></div></div>
<main>${body}</main></body></html>`;
  return new Response(html, { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store',
    'X-Robots-Tag': 'noindex, nofollow', 'Set-Cookie': cookie } });
}

async function jobInfo(bucket, job) {
  const [acc, man, pw, account] = await Promise.all([`${job}/_access.json`, `${job}/manifest.json`, `${job}/_pw.json`, `${job}/_account.json`].map(async (k) => {
    const o = await bucket.get(k);
    if (!o) return null;
    try { return { ...(await o.json()), _uploaded: o.uploaded.getTime() }; } catch { return null; }
  }));
  return { job, acc, man, pw, account: account || {} };
}

// Give projects whose password Gregg set on this page a quick lookup for the Client Login page, a few per visit
// (each one is first confirmed with the slow hash, so a stale copy is never indexed).
async function backfillLookups(env, bucket, infos, request) {
  if (isPreview(request)) return;
  const fk = await finderKey(env);
  if (!fk) return;
  let n = 0;
  for (const { job, acc, pw, account } of infos) {
    if (n >= 8) break;
    if (!acc || !acc.hash || !acc.salt || !pw || !pw.pw || account.hash) continue;
    if (isIndexed(fk, account, acc)) continue;
    n++;
    try {
      if (!safeEqual(await pbkdf2(pw.pw, acc.salt, acc.iter || 100000), acc.hash)) continue;
      const fresh = await readAccount(bucket, job);
      await writeAccount(bucket, job, { ...fresh, ...(await lookupFields(fk, pw.pw, acc.hash)) });
    } catch {}
  }
}

async function adminHome(env, bucket, cookie, linkNote, request, waitUntil) {
  const jobs = await listJobs(bucket);
  const infos = await Promise.all(jobs.map((j) => jobInfo(bucket, j)));
  if (request && waitUntil) waitUntil(backfillLookups(env, bucket, infos, request));
  const d = await db(env);
  const stats = {};
  if (d) {
    await purge(d);
    const r = await d.prepare(`SELECT job, COUNT(DISTINCT CASE WHEN kind = 'page' THEN sid END) AS visits,
      SUM(kind = 'download') AS dls, MAX(CASE WHEN kind IN ('page','login') THEN ts END) AS last FROM events GROUP BY job`).all();
    (r.results || []).forEach((x) => { stats[x.job] = x; });
  }
  const qrBlock = await qrSection(env);
  infos.sort((a, b) => ((stats[b.job] || {}).last || b.man?._uploaded || 0) - ((stats[a.job] || {}).last || a.man?._uploaded || 0));
  const rows = infos.map(({ job, acc, man }) => {
    const s = stats[job] || {};
    const site = (man && man.site) || (acc && acc.title) || job;
    return `<tr><td><b>${esc(site)}</b><div class="muted">${esc(man ? [man.job && 'Job ' + man.job, man.client].filter(Boolean).join(' · ') : (acc && acc.subtitle) || '')}</div></td>
      <td class="hide-s">${man && man.published ? fmtDate(Date.parse(man.published + 'T12:00:00Z')) : fmtDate(man && man._uploaded)}</td>
      <td>${ago(s.last)}</td><td class="n">${s.visits || 0}</td><td class="n hide-s">${s.dls || 0}</td>
      <td><div class="acts"><a class="pill o" href="/clients/${job}/">Open</a><a class="pill" href="/clients/admin/${job}/">Activity &amp; Password</a></div></td></tr>`;
  }).join('');
  const body = `<h1>Client Projects</h1><p class="sub">${infos.length} project${infos.length === 1 ? '' : 's'} on novakgs.com. Times are Central.</p>
  ${d ? '' : '<p class="note">Activity tracking is not connected yet (the NOVAK_DB database binding is missing), so visits and downloads show as 0.</p>'}
  <div class="card"><table><thead><tr><th>Project</th><th class="hide-s">Published</th><th>Last Client Visit</th><th style="text-align:right">Visits</th>
  <th class="hide-s" style="text-align:right">Downloads</th><th></th></tr></thead><tbody>${rows || '<tr><td colspan="6" class="muted">No projects yet.</td></tr>'}</tbody></table></div>
  ${sampleRows(stats)}
  ${qrBlock}
  ${await goSection(env, linkNote)}`;
  return adminShell('Client Projects', body, cookie);
}

function sampleRows(stats) {
  const rows = Object.entries(SAMPLES).map(([job, x]) => {
    const s = stats[job] || {};
    return `<tr><td><b>${esc(x.site)}</b><div class="muted">novakgs.com${esc(x.path)}</div></td>
      <td>${ago(s.last)}</td><td class="n">${s.visits || 0}</td><td class="n hide-s">${s.dls || 0}</td>
      <td><div class="acts"><a class="pill o" href="${esc(x.path)}">Open</a><a class="pill" href="/clients/admin/${job}/">Activity</a></div></td></tr>`;
  }).join('');
  return `<h2>Public Sample Pages</h2><p class="sub">Who opened each sample, which tracked link brought them, and what they clicked and downloaded.
  Your own visits (browsers marked with novakgs.com/?internal=1) are not counted.</p>
  <div class="card"><table><thead><tr><th>Sample</th><th>Last Visit</th><th style="text-align:right">Visits</th>
  <th class="hide-s" style="text-align:right">Downloads</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>`;
}

function savedLinkNote(saved) {
  const bits = [];
  if (saved.label) bits.push(esc(saved.label));
  if (!saved.storedActive) bits.push('Off. Opens the homepage.');
  if (saved.target) bits.push(`Opens <a href="${esc(saved.target)}">${esc(saved.target)}</a>`);
  else bits.push('The saved address is not an https link, so this opens the homepage.');
  return bits.join(' · ');
}

function savedLinkToggle(saved) {
  const on = saved.storedActive;
  return `<form class="toggle" method="post" action="/clients/admin/go-links">
    <input type="hidden" name="action" value="${on ? 'deactivate' : 'activate'}">
    <input type="hidden" name="slug" value="${esc(saved.slug)}">
    <button class="pill" type="submit">${on ? 'Turn off' : 'Turn on'}</button></form>`;
}

// short links: /go/<slug> clicks from functions/_lib/go-links.js, split by QR vs link.
// Saved file links (go_links) are included with their admin-only label.
async function goSection(env, linkNote) {
  const catalog = goCatalog();
  const stats = {};
  let recent = [];
  let saved = [];
  let d = null;
  try {
    d = await goDb(env);
    if (d) {
      await purgeGo(d);
      const since7 = Date.now() - 7 * 86400e3;
      const since30 = Date.now() - 30 * 86400e3;
      const [counts, latest] = await d.batch([
        d.prepare(`SELECT slug, COUNT(*) AS n, SUM(ts > ?) AS n7, SUM(ts > ?) AS n30,
          SUM(src = 'qr') AS qr, SUM(device = 'mobile') AS mobile, SUM(device = 'desktop') AS desktop,
          MAX(ts) AS last FROM go_clicks GROUP BY slug`).bind(since7, since30),
        d.prepare(`SELECT slug, ts, src, referrer, device, country, city FROM go_clicks ORDER BY ts DESC LIMIT 12`),
      ]);
      (counts.results || []).forEach((row) => { stats[row.slug] = row; });
      recent = latest.results || [];
      saved = await listGoLinks(d);
    }
  } catch (e) { d = null; saved = []; }
  const savedBySlug = {};
  saved.forEach((item) => { savedBySlug[item.slug] = item; });
  const slugs = catalog.map((item) => item.slug);
  saved.forEach((item) => { if (item.slug && !slugs.includes(item.slug)) slugs.push(item.slug); });
  Object.keys(stats).forEach((slug) => { if (!slugs.includes(slug)) slugs.push(slug); });
  const num = (v) => Number(v) || 0;
  const bySlug = {};
  catalog.forEach((item) => { bySlug[item.slug] = item; });
  const rows = slugs.map((slug) => {
    const s = stats[slug] || {};
    const item = bySlug[slug];
    const file = !item && savedBySlug[slug];
    const total = num(s.n);
    const qr = num(s.qr);
    const note = destinationNote(item);
    const dest = file ? savedLinkNote(file) : (note || (item && item.target ? `Opens <a href="${esc(item.target)}">${esc(item.target)}</a>` : ''));
    const toggle = file ? savedLinkToggle(file) : '';
    return `<tr><td><b>${esc(slug)}</b><div class="muted">novakgs.com/go/${esc(slug)} · QR ?src=qr</div><div class="muted">${dest}</div>${toggle}</td>
      <td class="n">${total}</td><td class="n hide-s">${num(s.n7)}</td><td class="n">${num(s.n30)}</td>
      <td class="n">${qr} / ${total - qr}</td><td class="n hide-s">${num(s.mobile)} / ${num(s.desktop)}</td>
      <td>${ago(s.last)}</td></tr>`;
  }).join('');
  const srcLabel = (src) => src === 'qr' ? 'QR' : src === 'link' ? 'Link' : esc(src || 'Link');
  const devLabel = (device) => device === 'mobile' ? 'Mobile' : device === 'desktop' ? 'Desktop' : esc(device || '—');
  const where = (row) => [row.city, row.country].filter(Boolean).map(esc).join(', ') || '—';
  const recentRows = recent.map((row) => {
    const file = savedBySlug[row.slug];
    const label = file && file.label ? ` <span class="muted">${esc(file.label)}</span>` : '';
    return `<tr><td>${fmtTime(row.ts)}</td><td>${esc(row.slug)}${label}</td><td>${srcLabel(row.src)}</td>
    <td>${devLabel(row.device)}</td><td>${where(row)}</td><td class="hide-s">${esc(row.referrer || '—')}</td></tr>`;
  }).join('');
  const form = `<div class="card" style="margin-bottom:16px"><form class="golink" method="post" action="/clients/admin/go-links">
    <input type="hidden" name="action" value="add">
    <input name="slug" required maxlength="41" pattern="[A-Za-z0-9][A-Za-z0-9-]{0,40}" autocapitalize="none" spellcheck="false" autocomplete="off" placeholder="slug" aria-label="Slug">
    <input name="target_url" required type="url" maxlength="2000" inputmode="url" autocomplete="off" placeholder="https://" aria-label="https address">
    <input name="label" required maxlength="160" autocomplete="off" placeholder="Label for this page" aria-label="Label">
    <button class="pill o" type="submit">Add short link</button></form></div>`;
  return `<h2>Link &amp; QR tracking</h2>
  <p class="sub">Each visit to a novakgs.com/go/ short link in the slug list, then the redirect. QR / Link splits ?src=qr from every other visit.
  Mobile / Desktop is the device. Bots are not counted, and neither is a browser marked as yours (novakgs.com/?internal=1).
  Kept 180 days. Times are Central. Printed codes that open a page on this site are in the table above.
  A saved file link shows its label here only. Visitors are redirected, and a link that is off opens the homepage.</p>
  ${linkNote || ''}
  ${d ? '' : '<p class="note">Link tracking is not connected yet (the NOVAK_DB database binding is missing), so these counts stay at 0. Built-in short links still redirect. Saving a file link needs that database too.</p>'}
  ${form}
  <div class="card"><table><thead><tr><th>Short link</th><th style="text-align:right">Total</th>
    <th class="hide-s" style="text-align:right">7 days</th><th style="text-align:right">30 days</th>
    <th style="text-align:right">QR / Link</th><th class="hide-s" style="text-align:right">Mobile / Desktop</th><th>Last</th></tr></thead>
    <tbody>${rows || '<tr><td colspan="7" class="muted">No short links yet.</td></tr>'}</tbody></table></div>
  <p class="sub" style="margin-top:16px">Latest visits</p>
  <div class="card"><table><thead><tr><th>When</th><th>Link</th><th>Source</th><th>Device</th><th>Where</th>
    <th class="hide-s">From</th></tr></thead>
    <tbody>${recentRows || '<tr><td colspan="6" class="muted">No visits yet.</td></tr>'}</tbody></table></div>`;
}

// printed QR codes: scans per code, and each scan with when, device and where
async function qrSection(env) {
  const codes = Object.keys(QR_CODES);
  if (!codes.length) return '';
  let stats = {}, recent = [];
  let d = null;
  try {
    d = await qrDb(env);
    if (d) {
      await purgeScans(d);
      const [a, b] = await d.batch([
        d.prepare('SELECT code, COUNT(*) AS n, SUM(ts > ?) AS n30, MAX(ts) AS last FROM qr_scans GROUP BY code').bind(Date.now() - 30 * 86400e3),
        d.prepare('SELECT code, ts, device, os, browser, city, region, country FROM qr_scans ORDER BY ts DESC LIMIT 500'),
      ]);
      (a.results || []).forEach((x) => { stats[x.code] = x; });
      recent = b.results || [];
    }
  } catch (e) { d = null; }
  const rows = codes.map((c) => {
    const q = QR_CODES[c], s = stats[c] || {};
    const list = recent.filter((r) => r.code === c).slice(0, 100).map((r) => `<li><time>${fmtTime(r.ts)}</time>
      <span class="k">${esc(place(r))}</span> · ${esc(r.device)}, ${esc(r.os)}, ${esc(r.browser)}</li>`).join('');
    return `<tr><td><details><summary><span class="chev">›</span><b>${esc(q.name)}</b><span class="muted"> · ${esc(q.where || '')}</span></summary>
      <ul class="tl">${list || '<li class="muted">No visits yet.</li>'}</ul>
      <div class="muted" style="margin:6px 0 0 18px">Code link novakgs.com/${q.link === 'go' ? 'go' : 'q'}/${esc(c)}, opens <a href="${esc(q.to)}">${esc(q.to)}</a></div></details></td>
      <td>${ago(s.last)}</td><td class="n hide-s">${s.n30 || 0}</td><td class="n">${s.n || 0}</td></tr>`;
  }).join('');
  return `<h2>QR Codes and Tracked Links</h2><p class="sub">Each scan of a printed QR code or tap on a tracked link, with when, where (approximate, from the internet connection) and the device.
  Click a code to see its visits. Last 180 days. Scans from browsers you marked as yours (novakgs.com/?internal=1) are not counted.</p>
  ${d ? '' : '<p class="note">Scan tracking is not connected yet (the NOVAK_DB database binding is missing).</p>'}
  <div class="card"><table><thead><tr><th>QR Code or Link</th><th>Last Visit</th><th class="hide-s" style="text-align:right">Last 30 Days</th>
  <th style="text-align:right">Visits</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}

// Password, reset email and first sign-in status for one project on the admin page.
export function adminPasswordCard(job, pw, account = {}) {
  const when = (iso) => (iso ? fmtTime(Date.parse(iso + (iso.length === 19 ? 'Z' : ''))) : '');
  const current = account.hash
    ? `<span>Chosen by the client${account.pwBy && /reset/i.test(account.pwBy) ? ' with a reset link' : ''}${account.pwSet ? ' ' + when(account.pwSet) : ''}.
      It isn’t shown here. Set a new one below if they need it.</span>`
    : pw && pw.pw ? `<code id="pwv" data-p="${esc(pw.pw)}">••••••••••</code>
      <button class="pill" type="button" onclick="const c=document.getElementById('pwv');const s=c.textContent.startsWith('•');c.textContent=s?c.dataset.p:'••••••••••';this.textContent=s?'Hide':'Show'">Show</button>
      <button class="pill" type="button" onclick="navigator.clipboard.writeText(document.getElementById('pwv').dataset.p);this.textContent='Copied'">Copy</button>
      <span class="muted">Set ${fmtTime(pw._uploaded)}${pw.by ? ' from ' + esc(pw.by) : ''}</span>`
    : `<span class="muted">Not on file (set before this page existed). Reset it below to keep it here.</span>`;
  const first = account.offered ? `Answered ${when(account.offered)}` : 'Not yet. They’ll see it the next time they sign in.';
  return `<div class="card"><div class="pw"><span class="muted">Current Password</span>
    ${current}</div>
    <form class="reset" method="post" action="/clients/admin/${job}/password">
      <input name="password" type="text" minlength="8" placeholder="New password (8+ characters)" autocomplete="off" spellcheck="false">
      <button class="pill o" type="submit">Set Password</button>
      <button class="pill" type="submit" name="generate" value="1" formnovalidate>Generate One</button>
      <span class="muted">Takes effect immediately and signs out anyone using the old password. The client is offered a password change again at their next sign-in.</span></form>
    <div class="pw" style="margin-top:14px"><span class="muted">Reset Email</span>
    ${account.email ? `<b>${esc(account.email)}</b>` : '<span class="muted">None on file. Without one, the client can’t reset a lost password themselves.</span>'}</div>
    <form class="reset" method="post" action="/clients/admin/${job}/email">
      <input name="email" type="email" maxlength="160" placeholder="client@example.com" value="${esc(account.email || '')}" autocomplete="off" spellcheck="false">
      <button class="pill o" type="submit">Save Email</button>
      <span class="muted">Where “Forgot Your Password?” sends a one-hour reset link. Leave it blank and save to remove it.</span></form>
    <div class="pw" style="margin-top:14px"><span class="muted">First Sign-In Screen</span><span>${first}</span></div></div>`;
}

async function adminJob(env, bucket, job, cookie, flash) {
  const sample = SAMPLES[job];
  const info = sample ? { acc: null, man: null, pw: null, account: {} } : await jobInfo(bucket, job);
  if (!sample && !info.acc && !info.man && !(await bucket.head(`${job}/index.html`))) return plain(404, 'Not found.');
  const { acc, man, pw, account } = info;
  const site = sample ? sample.site : (man && man.site) || (acc && acc.title) || job;
  const d = await db(env);
  let sessions = [], events = [], features = [], downloads = [];
  if (d) {
    const since = Date.now() - 180 * 86400e3;
    [sessions, events, features, downloads] = (await d.batch([
      d.prepare(`SELECT sid, MIN(ts) AS s, MAX(ts) AS e, MAX(device) AS device, MAX(os) AS os, MAX(browser) AS browser, MAX(city) AS city,
        MAX(region) AS region, MAX(country) AS country, MAX(iph) AS iph, SUM(kind = 'download') AS dls,
        SUM(kind IN ('click','tab','view','base','tool','layer','opacity','results','map')) AS acts,
        SUM(CASE WHEN kind = 'time' THEN CAST(detail AS INTEGER) ELSE 0 END) AS secs,
        MAX(CASE WHEN kind = 'screen' THEN detail END) AS scr, MAX(CASE WHEN kind = 'source' THEN detail END) AS src
        FROM events WHERE job = ? AND ts > ? AND sid != '' GROUP BY sid ORDER BY s DESC LIMIT 60`).bind(job, since),
      d.prepare(`SELECT sid, ts, kind, detail FROM events WHERE job = ? AND ts > ? AND kind NOT IN ('time','screen') ORDER BY ts LIMIT 4000`).bind(job, since),
      d.prepare(`SELECT kind, detail, COUNT(*) AS n, COUNT(DISTINCT sid) AS ss FROM events WHERE job = ?
        AND kind IN ('click','tab','view','base','tool','layer','results','map') GROUP BY kind, detail ORDER BY n DESC LIMIT 40`).bind(job),
      d.prepare(`SELECT e.detail, e.ts, e.device, e.os, e.browser, e.city, e.region, e.country,
        (SELECT MAX(x.detail) FROM events x WHERE x.job = e.job AND x.sid = e.sid AND x.kind = 'source') AS src
        FROM events e WHERE e.job = ? AND e.ts > ? AND e.kind = 'download' ORDER BY e.ts DESC LIMIT 200`).bind(job, since),
    ])).map((r) => r.results || []);
  }
  // package orders sent from the page (newest first), kept in R2 under _orders/<job>/
  let orders = [];
  if (!sample) {
    try {
      const l = await bucket.list({ prefix: `_orders/${job}/`, limit: 100 });
      orders = (await Promise.all((l.objects || []).map(async (o) => { const r = await bucket.get(o.key); return r ? r.json().catch(() => null) : null; })))
        .filter(Boolean).sort((x, y) => String(y.at).localeCompare(String(x.at)));
    } catch {}
  }
  const bySid = {};
  events.forEach((e) => { (bySid[e.sid] = bySid[e.sid] || []).push(e); });
  const devices = new Set(sessions.map((s) => s.iph + s.device + s.browser)).size;
  const phone = sessions.filter((s) => s.device !== 'Computer').length;
  const totalDl = downloads.length;
  const tiles = `<div class="tiles">
    <div class="tile"><b>${sessions.length}</b><span>Visits</span></div>
    <div class="tile"><b>${devices}</b><span>Devices</span></div>
    <div class="tile"><b>${sessions.length - phone} / ${phone}</b><span>Computer / Phone</span></div>
    <div class="tile"><b>${totalDl}</b><span>Downloads</span></div>
    <div class="tile"><b>${sessions[0] ? ago(sessions[0].e) : 'Never'}</b><span>Last Visit</span></div></div>`;

  const sessRows = sessions.map((s) => {
    const tl = (bySid[s.sid] || []).map((e) => `<li><time>${fmtTime(e.ts, { month: undefined, day: undefined })}</time>
      <span class="k">${esc(KIND_LABEL[e.kind] || e.kind)}</span>${e.detail ? ' · ' + esc(e.kind === 'source' ? srcName(e.detail) : e.detail) : ''}</li>`).join('');
    const secs = Math.max(s.secs || 0, (s.e - s.s) / 1000);
    return `<tr><td><details><summary><span class="chev">›</span><b>${fmtTime(s.s)}</b>
      <span class="muted"> · ${esc(s.device)}, ${esc(s.os)}, ${esc(s.browser)}${s.scr ? ' · ' + esc(s.scr) : ''}</span>
      <span class="muted show-s"> · ${esc(place(s))}</span>${sample ? `<div class="muted" style="margin-left:18px">Came from: <b>${esc(srcName(s.src))}</b></div>` : ''}</summary>
      <ul class="tl">${tl || '<li class="muted">Opened the page only.</li>'}</ul></details></td>
      <td class="hide-s">${esc(place(s))}</td><td class="n">${dur(secs)}</td><td class="n">${s.acts || 0}</td><td class="n">${s.dls || 0}</td></tr>`;
  }).join('');
  const maxF = Math.max(1, ...features.map((f) => f.n));
  const featRows = features.map((f) => `<tr><td><span class="muted">${esc(KIND_LABEL[f.kind] || f.kind)}</span><br>${esc(f.detail)}</td>
    <td class="n">${f.n}</td><td style="width:30%"><div class="bar"><i style="width:${Math.round((f.n / maxF) * 100)}%"></i></div></td></tr>`).join('');
  const dlRows = downloads.map((x) => `<tr><td>${esc(x.detail)}<div class="muted">${sample ? esc(srcName(x.src)) + ' · ' : ''}${esc(x.device)}, ${esc(x.os)}</div></td>
    <td class="n">${fmtTime(x.ts)}</td><td>${esc(place(x))}</td></tr>`).join('');

  const pwBlock = adminPasswordCard(job, pw, account);

  let byLink = '';
  if (sample) {
    const agg = {};
    sessions.forEach((s) => { const k = s.src || ''; const a = agg[k] = agg[k] || { v: 0, d: 0, t: 0, last: 0 };
      a.v += 1; a.d += s.dls || 0; a.t += Math.max(s.secs || 0, (s.e - s.s) / 1000); a.last = Math.max(a.last, s.e); });
    const rows = Object.entries(agg).sort((a, b) => b[1].last - a[1].last).map(([k, a]) => `<tr><td><b>${esc(srcName(k))}</b>${k ? `<div class="muted">novakgs.com/go/${esc(k)}</div>` : ''}</td>
      <td>${ago(a.last)}</td><td class="n">${a.v}</td><td class="n">${dur(a.t)}</td><td class="n">${a.d}</td></tr>`).join('');
    byLink = `<h2>By Tracked Link</h2><p class="sub">A person's tracked link carries through every page and download in that browser for 180 days, even if they come back later without it.</p>
    <div class="card"><table><thead><tr><th>Came From</th><th>Last Visit</th><th style="text-align:right">Visits</th><th style="text-align:right">Time</th>
    <th style="text-align:right">Files</th></tr></thead><tbody>${rows || '<tr><td colspan="5" class="muted">No visits yet.</td></tr>'}</tbody></table></div>`;
  }
  const body = `<p class="muted"><a href="/clients/admin/">← All Projects</a></p>
  <h1>${esc(site)}</h1><p class="sub">${sample ? `Public sample page · <a href="${esc(sample.path)}">novakgs.com${esc(sample.path)}</a>` : `${esc(man ? [man.job && 'Job ' + man.job, man.client].filter(Boolean).join(' · ') : (acc && acc.subtitle) || '')}
   · <a href="/clients/${job}/">Open the page</a> · <a href="https://novakgs.com/clients/${job}/">novakgs.com/clients/${job}/</a>`}</p>
  ${flash ? `<p class="note ok">${flash}</p>` : ''}
  ${d ? '' : '<p class="note">Activity tracking is not connected yet (the NOVAK_DB database binding is missing).</p>'}
  ${sample ? '' : `<h2>Password</h2>${pwBlock}`}
  ${orders.length ? `<h2>Package Orders</h2><p class="sub">Sent from the order form on this page. Each one also goes to your Quote Requests list and alert email${orders.some((o) => o.admin) ? '; ones marked Test were sent from your own admin view and went nowhere else' : ''}.</p>
  <div class="card"><table><tbody>${orders.map((o) => `<tr><td><details><summary><span class="chev">›</span><b>${fmtTime(Date.parse(o.at))}</b>
    <span class="muted"> · ${esc(o.order && o.order.name)} · ${esc(o.order && o.order.pkg)}${o.order && o.order.addOn3d ? ' + 3D' : ''}${o.admin ? ' · Test' : ''}${!o.admin && o.sharepoint && !o.sharepoint.ok ? ' · not in SharePoint' : ''}</span></summary>
    <ul class="tl">${[['Email', o.order && o.order.email], ['Phone', o.order && o.order.phone], ...(o.lines || []), ['Notes', o.order && o.order.notes]]
      .filter(([, v]) => v).map(([k, v]) => `<li><span class="k">${esc(k)}</span> · ${esc(v)}</li>`).join('')}</ul></details></td></tr>`).join('')}</tbody></table></div>` : ''}
  <h2>Overview</h2>${tiles}${byLink}
  <h2>Visits</h2><p class="sub">Click a visit to see everything they did, in order. Last 180 days. Your own visits are not counted.
   Locations are approximate, from the visitor's internet connection.</p>
  <div class="card"><table><thead><tr><th>When · Device</th><th class="hide-s">Location</th><th style="text-align:right">Time</th>
   <th style="text-align:right">Actions</th><th style="text-align:right">Files</th></tr></thead>
   <tbody>${sessRows || '<tr><td colspan="5" class="muted">No client visits yet.</td></tr>'}</tbody></table></div>
  <div class="two"><div><h2>What They Use</h2><div class="card"><table><tbody>${featRows || '<tr><td class="muted">Nothing yet.</td></tr>'}</tbody></table></div></div>
  <div><h2>Downloads</h2><div class="card"><table><thead><tr><th>File</th><th style="text-align:right">When</th><th>From</th></tr></thead>
   <tbody>${dlRows || '<tr><td colspan="3" class="muted">No downloads yet.</td></tr>'}</tbody></table></div></div></div>`;
  return adminShell(site, body, cookie);
}

const WORDS = ['ridge', 'quarry', 'gravel', 'prairie', 'granite', 'summit', 'harbor', 'timber', 'cedar', 'falcon', 'meadow', 'canyon',
  'boulder', 'river', 'aspen', 'basin', 'bluff', 'copper', 'delta', 'ember', 'glacier', 'hollow', 'juniper', 'lantern', 'maple', 'orchard',
  'pine', 'slate', 'spruce', 'willow', 'birch', 'compass', 'harvest', 'marsh', 'oak', 'pebble', 'quartz', 'tundra', 'valley', 'walnut'];
function generatePassword() {
  const r = crypto.getRandomValues(new Uint32Array(3));
  const w = (i) => { const s = WORDS[r[i] % WORDS.length]; return s[0].toUpperCase() + s.slice(1); };
  return `${w(0)}-${w(1)}-${1000 + (r[2] % 9000)}`;
}
async function setPassword(env, bucket, job, password, by) {
  const old = await jobInfo(bucket, job);
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
  const now = new Date().toISOString().slice(0, 19);
  const acc = { title: (old.acc && old.acc.title) || (old.man && old.man.site) || job,
    subtitle: (old.acc && old.acc.subtitle) || (old.man && old.man.job ? `Job ${old.man.job}` : old.man && old.man.client ? `Prepared for ${old.man.client}` : ''),
    salt, iter: 100000, hash: await pbkdf2(password, salt, 100000), updated: now };
  await bucket.put(`${job}/_access.json`, JSON.stringify(acc), { httpMetadata: { contentType: 'application/json' } });
  await bucket.put(`${job}/_pw.json`, JSON.stringify({ pw: password, updated: now, by }), { httpMetadata: { contentType: 'application/json' } });
  // Gregg's password replaces any the client chose, and the client is offered the change again at their next sign-in
  const a = await readAccount(bucket, job);
  ['hash', 'salt', 'iter', 'pwSet', 'pwBy', 'offered', 'reset'].forEach((k) => delete a[k]);
  await writeAccount(bucket, job, { ...a, ...(await lookupFields(await finderKey(env), password, acc.hash)) });
}

function reservedGoSlug(slug) {
  const key = String(slug || '').trim().toLowerCase();
  if (lookupGo(key)) return true;
  return Object.prototype.hasOwnProperty.call(QR_CODES, key);
}

function goLinkFlash(url) {
  const code = url.searchParams.get('links') || '';
  if (!code) return '';
  const slugRaw = String(url.searchParams.get('slug') || '').trim().toLowerCase();
  const slug = isGoSlug(slugRaw) ? slugRaw : '';
  const ok = code === 'added' || code === 'off' || code === 'on';
  const text = {
    added: slug ? `Saved. novakgs.com/go/${slug} is on.` : 'Saved.',
    off: 'That short link is off. It opens the homepage now.',
    on: 'That short link is on again.',
    bad: 'Not saved. Use a slug of letters, numbers, and hyphens, an https address, and a short label.',
    taken: 'That slug is already used by a short link on this site. Pick another.',
    exists: 'That slug is already saved. Turn it off below, or pick another.',
    missing: 'No saved link with that slug.',
    nodb: 'Link storage is not connected yet (the NOVAK_DB database binding is missing). Nothing was saved.',
  }[code];
  if (!text) return '';
  return `<p class="note${ok ? ' ok' : ''}">${esc(text)}</p>`;
}

async function adminGoLinks(request, env, cookie) {
  const url = new URL(request.url);
  const origin = request.headers.get('Origin');
  if (origin && origin !== url.origin) return plain(403, 'Not allowed.');
  let code = 'bad';
  let slug = '';
  try {
    const f = await request.formData();
    const action = String(f.get('action') || 'add');
    if (action === 'deactivate' || action === 'activate') {
      const result = await setGoLinkActive(env, f.get('slug'), action === 'activate');
      code = result.ok ? (action === 'activate' ? 'on' : 'off') : (result.error || 'bad');
    } else if (reservedGoSlug(f.get('slug'))) {
      code = 'taken';
    } else {
      const result = await addGoLink(env, { slug: f.get('slug'), targetUrl: f.get('target_url'), label: f.get('label') });
      code = result.ok ? 'added' : (result.error || 'bad');
      if (result.ok) slug = result.slug;
    }
  } catch { code = 'bad'; }
  const q = slug ? `&slug=${encodeURIComponent(slug)}` : '';
  return redirect(`/clients/admin/?links=${code}${q}`, [cookie]);
}

async function adminRoute(request, env, bucket, rest, waitUntil) {
  if (rest[0] === 'logout') return redirect('/clients/', [clearAdmin]);
  if (!(await isAdmin(request, env))) return redirect('/clients/', [clearAdmin]);
  const cookie = await adminCookie(env, request);
  const url = new URL(request.url);
  if (rest[0] === 'go-links') {
    if (rest.length !== 1 || request.method !== 'POST') return plain(405, 'Not allowed.');
    return adminGoLinks(request, env, cookie);
  }
  if (rest.length === 0) return adminHome(env, bucket, cookie, goLinkFlash(url), request, waitUntil);
  const job = rest[0];
  if (!SLUG_RE.test(job)) return plain(404, 'Not found.');
  if (rest[1] === 'password' && request.method === 'POST' && !SAMPLES[job]) {
    const origin = request.headers.get('Origin');
    if (origin && origin !== url.origin) return plain(403, 'Not allowed.');
    if (!(await bucket.head(`${job}/_access.json`)) && !(await bucket.head(`${job}/index.html`))) return plain(404, 'Not found.');
    const f = await request.formData();
    let pw = String(f.get('password') || '').trim();
    if (f.get('generate') || !pw) pw = generatePassword();
    if (pw.length < 8) return redirect(`/clients/admin/${job}/?e=short`, [cookie]);
    if (await passwordInUse(env, bucket, job, pw)) return redirect(`/clients/admin/${job}/?e=taken`, [cookie]);
    if (isPreview(request)) return redirect(`/clients/admin/${job}/?e=preview`, [cookie]);
    await setPassword(env, bucket, job, pw, 'Admin page');
    return redirect(`/clients/admin/${job}/?ok=1`, [cookie]);
  }
  if (rest[1] === 'email' && request.method === 'POST' && !SAMPLES[job]) {
    if (!sameOrigin(request)) return plain(403, 'Not allowed.');
    if (!(await bucket.head(`${job}/_access.json`)) && !(await bucket.head(`${job}/index.html`))) return plain(404, 'Not found.');
    const email = String((await request.formData()).get('email') || '').trim().slice(0, 160);
    if (email && !EMAIL_OK.test(email)) return redirect(`/clients/admin/${job}/?e=email`, [cookie]);
    if (isPreview(request)) return redirect(`/clients/admin/${job}/?e=preview`, [cookie]);
    const a = await readAccount(bucket, job);
    if (email) Object.assign(a, { email, emailSet: nowIso() }); else { delete a.email; delete a.emailSet; }
    await writeAccount(bucket, job, a);
    return redirect(`/clients/admin/${job}/?ok=${email ? 'email' : 'noemail'}`, [cookie]);
  }
  if (request.method !== 'GET') return plain(405, 'Not allowed.');
  const okv = url.searchParams.get('ok');
  const ev = url.searchParams.get('e');
  const flash = okv === 'email' ? 'Reset email saved.' : okv === 'noemail' ? 'Reset email removed.'
    : okv ? 'New password is set. Click Show to see it, then send it to the client.'
    : ev === 'taken' ? 'Another project already opens with that password, and each one needs its own. Nothing was changed.'
    : ev === 'email' ? 'That email address doesn’t look right. Nothing was changed.'
    : ev === 'preview' ? 'Preview only: nothing was changed. This works on novakgs.com.'
    : url.searchParams.get('e') === 'short' ? 'Passwords need at least 8 characters. Nothing was changed.'
    : url.searchParams.get('e') === 'nopw' ? 'This project has no password yet, so nobody can open it. Set one below first.' : '';
  return adminJob(env, bucket, job, cookie, flash);
}

// ---------------------------------------------------------------------------------------------- main
const ADMIN_BAR = (job) => `<style>body:has(#app){display:flex;flex-direction:column}body:has(#app) #app{flex:1;min-height:0;height:auto!important}
.nv-admin{flex:none;display:flex;align-items:center;gap:12px;padding:6px 14px;background:#0a0d12;color:#e6eaee;font:13px Roboto,Arial,sans-serif;border-bottom:2px solid #e8711a}
.nv-admin a{color:#e6eaee;text-decoration:none;border:1px solid rgba(255,255,255,.25);border-radius:999px;padding:4px 12px}.nv-admin a:hover{color:#e8711a;border-color:#e8711a}
.nv-admin b{color:#e8711a;font-weight:600;letter-spacing:.12em;text-transform:uppercase;font-size:11px}</style>
<div class="nv-admin"><a href="/clients/admin/">← Back to Admin</a><a href="/clients/admin/${job}/">Activity &amp; Password</a><b>Admin view · not tracked</b></div>`;

export async function onRequest({ request, env, params, waitUntil }, opts = {}) {
  const bucket = env.CLIENT_DATA;
  if (!bucket) return plain(503, 'Client pages are not available right now.');
  waitUntil = waitUntil || ((p) => p);

  const parts = (Array.isArray(params.path) ? params.path : [params.path || '']).filter(Boolean);
  const job = parts[0] || '';
  if (!job) return generalLogin(request, env, bucket, waitUntil);
  if (job === '_reset' && parts.length === 1) return generalReset(request, env, bucket, waitUntil);
  if (job === 'admin') return adminRoute(request, env, bucket, parts.slice(1), waitUntil);
  if (!SLUG_RE.test(job)) return plain(404, 'Not found.');
  const url = new URL(request.url);
  const base = opts.base || `/clients/${job}/`;
  const oldBase = `/clients/${job}/`;
  if (parts.length === 1 && !url.pathname.endsWith('/')) return Response.redirect(url.origin + base, 301);
  const rest = parts.slice(1);

  const [accessObj, account] = await Promise.all([bucket.get(`${job}/_access.json`), readAccount(bucket, job)]);
  if (!accessObj) return (await isAdmin(request, env)) ? redirect(`/clients/admin/${job}/?e=nopw`, [await adminCookie(env, request)]) : plain(404, 'Not found.');
  let access;
  try { access = await accessObj.json(); } catch { return plain(503, 'This page is not available right now.'); }
  if (!access.hash || !access.salt) return plain(503, 'This page is not available right now.');
  const eff = effective(access, account);
  const expected = await sessionToken(eff, job);
  const admin = await isAdmin(request, env);
  const signedIn = admin || safeEqual(readCookie(request, COOKIE), expected);
  // a portal job's old address: visitors go to the portal (the admin keeps viewing here, where the admin cookie works)
  if (!opts.base && portalOf(job) && !admin && (request.method === 'GET' || request.method === 'HEAD'))
    return Response.redirect(url.origin + jobBase(job) + url.pathname.slice(oldBase.length) + url.search, 302);
  const sid = readCookie(request, 'nv_sid');

  // activity reports from the page (never from the admin)
  if (rest.length === 1 && rest[0] === '_t') {
    if (request.method !== 'POST') return plain(405, 'Not allowed.');
    if (!signedIn || admin) return new Response(null, { status: 204 });
    let list = [];
    try { list = await request.json(); } catch {}
    list = (Array.isArray(list) ? list : []).slice(0, 40)
      .filter((e) => Array.isArray(e) && UI_KINDS.includes(e[0]))
      .map(([k, d, ts]) => [k, k === 'time' ? String(Math.min(Math.max(parseInt(d, 10) || 0, 0), 7200)) : String(d || ''),
        Math.abs((Number(ts) || 0) - Date.now()) < 864e5 ? Number(ts) : Date.now()]);
    waitUntil(logEvents(env, request, job, sid, list));
    return new Response(null, { status: 204 });
  }
  // package order from the page's order form (How It Works, Step 1). Signed-in clients only, never the admin bar.
  if (rest.length === 1 && rest[0] === '_order') {
    const jsonOut = (body, status = 200) => new Response(JSON.stringify(body), { status,
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' } });
    if (request.method !== 'POST') return plain(405, 'Not allowed.');
    if (!signedIn) return jsonOut({ ok: false, error: 'Your session ended. Reload the page and sign in again.' }, 401);
    let fd;
    try { fd = await request.formData(); } catch { return jsonOut({ ok: false, error: 'Unsupported form submission.' }, 400); }
    if (String(fd.get('website') || '').trim()) return jsonOut({ ok: true });   // honeypot
    let order;
    try { order = readPackageOrder(fd); } catch (e) {
      if (e instanceof QuoteUserError) return jsonOut({ ok: false, error: e.message }, 400);
      throw e;
    }
    let title = '';
    try { const m = await bucket.get(`${job}/manifest.json`); if (m) { const j = await m.json(); title = String(j.site || j.title || ''); } } catch {}
    const at = new Date().toISOString();
    const rec = { at, job, admin, order, lines: packageOrderLines(order), sharepoint: null };
    // always keep a copy in R2 first, so an order is never lost if SharePoint or email is down
    const ref = `${at.replace(/[:.]/g, '-')}-${newSid()}`;
    const key = `_orders/${job}/${ref}.json`;
    await bucket.put(key, JSON.stringify(rec, null, 2), { httpMetadata: { contentType: 'application/json' } });
    if (!admin) waitUntil(logEvents(env, request, job, sid, [['order', `${order.pkg}${order.addOn3d ? ' + 3D' : ''} · ${order.name}`]]));
    if (admin) return jsonOut({ ok: true, test: true, ref });   // Gregg testing from the admin view: saved in R2 only, no list item or email
    try {
      rec.sharepoint = await savePackageOrder(env, job, title, order);
    } catch (e) {
      rec.sharepoint = { ok: false, reason: String(e && e.message || e).slice(0, 300) };
      console.error('package order to SharePoint failed:', rec.sharepoint.reason);
    }
    try { await bucket.put(key, JSON.stringify(rec, null, 2), { httpMetadata: { contentType: 'application/json' } }); } catch {}
    return jsonOut({ ok: true, ref });
  }
  // Step 2 land access details (How It Works, Step 2). Signed-in clients only. Goes onto the Step 1 request's list item.
  if (rest.length === 1 && rest[0] === '_access') {
    const jsonOut = (body, status = 200) => new Response(JSON.stringify(body), { status,
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' } });
    if (request.method !== 'POST') return plain(405, 'Not allowed.');
    if (!signedIn) return jsonOut({ ok: false, error: 'Your session ended. Reload the page and sign in again.' }, 401);
    let fd;
    try { fd = await request.formData(); } catch { return jsonOut({ ok: false, error: 'Unsupported form submission.' }, 400); }
    if (String(fd.get('website') || '').trim()) return jsonOut({ ok: true });   // honeypot
    const acc = readPackageAccess(fd);
    const ref = String(fd.get('orderRef') || '').trim();
    let itemId = '';
    if (/^[\w-]{10,80}$/.test(ref)) {
      try { const o = await bucket.get(`_orders/${job}/${ref}.json`); if (o) { const j = await o.json(); itemId = String(j?.sharepoint?.id || ''); } } catch {}
    }
    let title = '';
    try { const m = await bucket.get(`${job}/manifest.json`); if (m) { const j = await m.json(); title = String(j.site || j.title || ''); } } catch {}
    const at = new Date().toISOString();
    const rec = { at, job, admin, orderRef: ref, access: acc, lines: packageAccessLines(acc), sharepoint: null };
    const key = `_access/${job}/${at.replace(/[:.]/g, '-')}-${newSid()}.json`;
    await bucket.put(key, JSON.stringify(rec, null, 2), { httpMetadata: { contentType: 'application/json' } });
    if (admin) return jsonOut({ ok: true, test: true });   // admin view: R2 only
    try {
      rec.sharepoint = await savePackageAccess(env, job, title, itemId, acc);
    } catch (e) {
      rec.sharepoint = { ok: false, reason: String(e && e.message || e).slice(0, 300) };
      console.error('access details to SharePoint failed:', rec.sharepoint.reason);
    }
    try { await bucket.put(key, JSON.stringify(rec, null, 2), { httpMetadata: { contentType: 'application/json' } }); } catch {}
    return jsonOut({ ok: true });
  }
  // first sign-in screen and lost-password links (see "client accounts")
  const ctx = { request, env, bucket, job, base, access, account, signedIn, admin, sid, waitUntil };
  if (rest.length === 1 && rest[0] === '_account') return accountRoute(ctx);
  if (rest[0] === '_reset' && rest.length <= 2) return resetRoute(ctx, rest[1] || '');
  if (rest.some((p) => p.startsWith('_') || p.startsWith('.') || p === '..')) return plain(404, 'Not found.');

  if (request.method === 'POST') {
    const ip = client(request).ip;
    if (await lockedOut(env, ip)) return loginPage(base, access, 429, 'locked');
    let given = '';
    try { given = String((await request.formData()).get('password') || ''); } catch { return loginPage(base, access, 400, true); }
    const ok = given && safeEqual(await pbkdf2(given, eff.salt, eff.iter || 100000), eff.hash);
    if (!ok) { waitUntil(noteFail(env, ip)); return loginPage(base, access, 401, true); }
    const s = sid || newSid();
    waitUntil(logEvents(env, request, job, s, [['login', 'Project link']]));
    waitUntil(indexPassword(env, bucket, job, given, eff, request));
    return redirect(landing(base, account), [sessionCookie(expected, base), sidCookie(s, base)]);
  }
  if (request.method !== 'GET' && request.method !== 'HEAD') return plain(405, 'Not allowed.');

  const last = rest.length ? rest[rest.length - 1] : '';
  const page = rest.length === 0 || url.pathname.endsWith('/') || /\.html?$/i.test(last);   // any HTML page of the project
  if (!signedIn) return page ? loginPage(base, access, 401, false) : plain(401, 'Not authorized.');

  const dirUrl = rest.length > 0 && url.pathname.endsWith('/');
  const key = `${job}/${rest.length ? rest.map(decodeURIComponent).join('/') + (dirUrl ? '/index.html' : '') : 'index.html'}`;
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

  // the page itself: track the visit (clients) or add the admin bar (Gregg)
  if (page) {
    const obj = await bucket.get(key);
    if (!obj) return plain(404, 'Not found.');
    h.delete('ETag');
    h.set('Cache-Control', 'no-store');
    let rw;
    if (admin) {
      h.append('Set-Cookie', await adminCookie(env, request));
      rw = new HTMLRewriter().on('body', { element(el) { el.prepend(ADMIN_BAR(job), { html: true }); } });
    } else {
      let s = sid;
      if (!s) { s = newSid(); h.append('Set-Cookie', sidCookie(s, base)); }
      waitUntil(logEvents(env, request, job, s, [['page', rest.filter((x) => x !== 'index.html').join('/')]]));
      rw = new HTMLRewriter().on('body', { element(el) { el.append(BEACON(base), { html: true }); } });
    }
    if (base !== oldBase) {   // portal: the page's own links to /clients/<job>/ point at the portal address
      const text = (await obj.text()).split(oldBase).join(base);
      return rw.transform(new Response(text, { status: 200, headers: h }));
    }
    return rw.transform(new Response(obj.body, { status: 200, headers: h }));
  }
  if (base !== oldBase && !range && ['css', 'js', 'json'].includes(ext) && size < 2e6) {
    const obj = await bucket.get(key);
    if (!obj) return plain(404, 'Not found.');
    if (admin) h.append('Set-Cookie', await adminCookie(env, request));
    h.delete('ETag');
    return new Response((await obj.text()).split(oldBase).join(base), { status: 200, headers: h });
  }

  const isDownload = rest[0] === 'downloads' || (rest.length > 1 && rest[rest.length - 2] === 'files');
  if (isDownload && !admin && (!range || range.offset === 0)) {
    const m = /filename="([^"]+)"/.exec(h.get('Content-Disposition') || '');
    waitUntil(logEvents(env, request, job, sid, [['download', m ? m[1] : decodeURIComponent(last)]]));
  }
  if (admin) h.append('Set-Cookie', await adminCookie(env, request));   // re-send with the same 24-hour expiry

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
