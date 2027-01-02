// Cloudflare Pages Function: private client deliverable pages at /clients/<job>/.
//
// Everything for a job lives in the private R2 bucket bound as CLIENT_DATA (Pages > Settings > Bindings):
//   <job>/index.html, manifest.json, map layers ...   the interactive page (built by the Novak GS QGIS plugin)
//   <job>/index.html, manifest.json, model/ ...         a 3D model page (Make 3D Client Page tool; viewer at /viewer3d/v1/)
//   <job>/downloads/<file>                            the deliverable files
//   <job>/_access.json                                the password check (salted PBKDF2 hash), never served
//   <job>/_open.json                                  the password was cleared on the admin page: open to anyone with the link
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
import { readPackageOrder, packageOrderLines, savePackageOrder, readPackageAccess, packageAccessLines, savePackageAccess, QuoteUserError, ADMIN_BY_LINE } from '../api/quote.js';
import { GO_SOURCES, addGoLink, deleteGoLink, destinationNote, goCatalog, goCounts, goDb, isGoSlug, listGoLinks, lookupGo, purgeGo, setGoLinkActive } from '../_lib/go-links.js';
import { PORTAL_PROJECTS, portalProjects, projectsScript, seesProjects, seesOwnQuote, isSowCard, sowPdfKey } from '../_lib/agents.js';
import { AGENT_PORTALS, PORTAL_LISTINGS, AGENTS_CSS, agentMode, agentRoute, agentSession, noteAgentVisit, listingsFor, listingsScript,
  AGENT_BAR, offerPasskey, loginLink, agentFront, listAgents, changeLog, applyChange, agentsTable, logList } from '../_lib/agents.js';
import { pilotAdminRoute, pilotSummary, pilotHomeBlock } from '../_lib/pilots.js';
import { requestsRoute, requestsBlock, deletedNote, reviewPath, rememberRequest, rememberedRequest } from '../_lib/sow.js';
import { signwellOn, startSigning, signState, signedPdfKey, signPage } from '../_lib/signwell.js';
import { adminPasskeyRoute, adminPkButton, adminPkKnown, adminPinRoute, withAdminOffer, clearAdminPk } from '../_lib/admin-passkeys.js';
import { COMPANY_PORTALS, PORTALS, PORTAL_ROOT, PORTAL_BY_JOB } from '../_lib/company-portals.js';
import { tourOf, tourOver, overPage, openAccess, frameCookie, tourMessage } from '../_lib/tours.js';
import { canEdit, editRoute, tourManifest, setEditPassword, editBlock } from '../_lib/tour-edit.js';
import { listingUrl, portalLinks } from '../_lib/listing-hosts.js';
import { withPortals, onPortals } from '../_lib/site-portals.js';
import { openRecord, clearPassword, lockPage, programOpen, openState, clearForm } from '../_lib/page-open.js';

const MAX_AGE = 60 * 60 * 24 * 30;
// Client portals: a company's own address for a job's page, novakgs.com/client-portals/<name>/ (functions/client-portals).
// The job still lives in R2 under its job slug, and its old /clients/<job>/ address sends visitors to the portal.
// Gregg, Dec 15: Travis's portal moved from /clientportal/united-country/ to /clientportals/UCHP-UCMLP/.
// Gregg, Dec 16: it moved again, to /client-portals/uchp-ucmlp/. Both older addresses forward there
// (functions/clientportal and functions/clientportals), and a realtor already signed in stays signed in.
// Portal names are lowercase. The admin opens a portal at its own address too, and the admin page lists portals apart.
// Gregg, Dec 20: every company portal is one entry in functions/_lib/company-portals.js (EXIT's at /client-portals/exit/).
export { PORTALS, PORTAL_ROOT };
const portalOf = (job) => Object.keys(PORTALS).find((n) => PORTALS[n] === job) || '';
// Listing pages with their own login (Gregg, Dec 15: "this also needs to have it's own login w/ password reset, and
// tracked on my admin page"). Each is a project here under its own slug, so the admin page lists it with its visits,
// downloads and password. The page itself stays at its /listings/ address (functions/listings calls listingGate).
// Until a password is set on the admin page, the listing stays open to anyone with the link, and visits are tracked.
export const LISTINGS = {
  'uchp-peaceful-waters': { path: '/listings/UCHP/peaceful-waters/', title: 'Peaceful Waters Listing Page', subtitle: 'UC Hunting Properties · Listing' },
  'exit-town-of-york-23ac': { path: '/listings/EXIT/town-of-york-23ac/', title: 'Town of York Listing Page', subtitle: 'EXIT Professional Real Estate · Listing' },
};
// Every published listing shows on the admin page without a code change (Gregg, Dec 21: York was missing). Each folder
// _listings/<brand>/<property>/ in R2 is added here as <brand>-<property>. Its name comes from an optional
// _listing.json next to the page ({ "title": "...", "subtitle": "..." }), else from the page's <title>.
const BRAND_NAMES = { UCHP: 'UC Hunting Properties', EXIT: 'EXIT Professional Real Estate' };
let listingsFound = 0;
export async function loadListings(bucket) {
  if (!bucket || Date.now() - listingsFound < 300000) return;
  listingsFound = Date.now();
  const dirs = async (prefix) => {
    const out = [];
    let cursor;
    do {
      const l = await bucket.list({ prefix, delimiter: '/', limit: 1000, cursor });
      (l.delimitedPrefixes || []).forEach((d) => out.push(d.slice(prefix.length).replace(/\/$/, '')));
      cursor = l.truncated ? l.cursor : undefined;
    } while (cursor);
    return out;
  };
  try {
    for (const b of await dirs('_listings/')) {
      if (!b || b.startsWith('_') || b.startsWith('.')) continue;
      for (const pr of await dirs(`_listings/${b}/`)) {
        if (!pr || pr.startsWith('_') || pr.startsWith('.')) continue;
        const path = `/listings/${b}/${pr}/`;
        if (listingJob(path)) continue;
        const slug = `${b}-${pr}`.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
        if (!SLUG_RE.test(slug) || LISTINGS[slug] || DISABLED[slug]) continue;
        let rec = {};
        const r = await bucket.get(`_listings/${b}/${pr}/_listing.json`);
        if (r) { try { rec = await r.json(); } catch {} }
        let title = String(rec.title || '');
        if (!title) {
          const h = await bucket.get(`_listings/${b}/${pr}/index.html`);
          if (!h) continue;
          const m = /<title[^>]*>([^<]*)<\/title>/i.exec((await h.text()).slice(0, 20000));
          title = m ? m[1].split(/\s[|\u2014\u2013-]\s/)[0].replace(/&amp;/g, '&').trim() : '';
          title = title ? `${title} Listing Page` : pr;
        }
        LISTINGS[slug] = { path, title, subtitle: String(rec.subtitle || `${BRAND_NAMES[b] || b} · Listing`), found: true };
      }
    }
  } catch { listingsFound = 0; }
}
// Disabled projects (Gregg, Dec 15: "disable 'travis hamele - proposal example' and remove it from my list"). The files
// stay in R2 and the old activity stays in the database, but the page answers "no longer available", its password no
// longer opens anything, and the admin list leaves it out.
export const DISABLED = { 'hamele-uc-hunting-cf9323': 'Travis Hamele - Proposal Example' };
// How a project is named here, over its page's own title (Gregg, Dec 15: rename the card "UC Hunting Properties &
// United Country Midwest Lifestyle Properties Portal"; the admin page lists it as that portal, not as the old proposal).
// Each company portal is named from its entry in functions/_lib/company-portals.js.
export const NAMES = Object.fromEntries(Object.entries(COMPANY_PORTALS).map(([slug, p]) => [p.job,
  { title: p.title, subtitle: `Company Portal · novakgs.com${PORTAL_ROOT}${slug}/ · ${p.contact}` }]));
// the portals made with the New Company Portal button (functions/_lib/site-portals.js)
onPortals((job, p) => { if (p) NAMES[job] = { title: p.title, subtitle: `Company Portal · novakgs.com${PORTAL_ROOT}${p.slug}/ · ${p.contact}` }; else delete NAMES[job]; });
// 360 tours that are public samples (Gregg, Dec 25 2026: the Novak360 sample "should not be under the /clients breadcrumb, it
// should only live under /samples/novak360"). The files and the admin page stay under the job's name. Everything opened at the
// old /clients/<job>/ address, the editing page included, redirects to the sample address (functions/samples/novak360).
export const SAMPLE_TOURS = { novak360demo: '/samples/novak360/' };
export const listingJob = (path) => Object.keys(LISTINGS).find((j) => LISTINGS[j].path === path) || '';
const jobBase = (job) => (LISTINGS[job] ? LISTINGS[job].path : SAMPLE_TOURS[job] ? SAMPLE_TOURS[job] : portalOf(job) ? `${PORTAL_ROOT}${portalOf(job)}/` : `/clients/${job}/`);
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

function loginPage(base, access, status, error, extra = '') {
  const general = !!access.general, listing = access.kind === 'listing';
  const own = access.site || null;   // a listing on the client's own address: their name in place of Novak's
  const title = esc(access.title || 'Project Deliverables');
  const sub = esc(access.subtitle || '');
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>${title} | ${own ? esc(own.company) : 'Novak Geospatial Solutions'}</title>
${own ? '' : '<link rel="icon" href="/favicon.ico" sizes="any">'}
${general ? '<link rel="canonical" href="https://novakgs.com/clients/">' : ''}
${own ? '' : `<script src="/track.js?v=20261208"></script>
<script src="/topo-fine.js?v=20261217" defer></script>`}
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Roboto:wght@400;500;600;700&family=Roboto+Mono:wght@400;500&display=swap">
<style>
  :root { color-scheme: light; }
  * { box-sizing: border-box; }
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 24px 16px;
    background: #f4f6f8; color: #12161c; font-family: Roboto, "Segoe UI", system-ui, Arial, sans-serif; -webkit-font-smoothing: antialiased; }
  body > [data-topo-fine] { position: fixed !important; inset: 0; z-index: 0; pointer-events: none; }
  .card { position: relative; z-index: 1; width: 100%; max-width: 440px; background: #fff; border: 1px solid #dde2e7;
    border-top: 3px solid #e8711a; border-radius: 14px; padding: 28px 24px; display: flex; flex-direction: column; gap: 16px;
    box-shadow: 0 10px 30px rgba(18,22,28,.08); }
  picture { align-self: flex-start; line-height: 0; }
  img { height: 72px; width: auto; align-self: flex-start; }
  .kicker { margin: 0; font-size: 12px; font-weight: 600; letter-spacing: .24em; text-transform: uppercase; color: #c25a0c; }
  h1 { margin: 0; font-size: 26px; line-height: 1.15; color: #12161c; }
  .sub { margin: -8px 0 0; color: #5b6570; font-size: 14px; }
  p { margin: 0; color: #3d4650; font-size: 15px; line-height: 1.55; }
  label { font-family: "Roboto Mono", Consolas, monospace; font-size: 11px; letter-spacing: .14em; text-transform: uppercase; color: #4a535d; }
  input { width: 100%; min-height: 48px; padding: 0 14px; border-radius: 10px; border: 1px solid #c3cad1;
    background: #fff; color: #12161c; font: 16px Roboto, system-ui, sans-serif; margin-top: 6px; }
  input:focus-visible, button:focus-visible, a:focus-visible { outline: 2px solid #e8711a; outline-offset: 2px; }
  button { min-height: 48px; border: 0; border-radius: 999px; background: #e8711a; color: #12161c; font: 600 15px Roboto, system-ui, sans-serif; cursor: pointer; }
  .err { color: #b3261e; font-size: 14px; }
  .help { font-size: 13px; color: #5b6570; }
  .help a { color: #12161c; }
  .help.agents { font-size: 15px; color: #12161c; }
  .help.agents a { color: #c25a0c; font-weight: 600; }
</style>
<!-- a link to one quote (#ip-...) is kept through sign-in, and the portal opens it after (Gregg, Dec 22) -->
<script>try{if(/^#(in-progress|ip-[\\w-]+)$/.test(location.hash))sessionStorage.setItem('nvIp',location.hash)}catch(e){}</script>
</head>
<body>
<div data-topo-fine="light" aria-hidden="true"></div>
<main class="card">
  ${own ? `<p class="kicker">${esc(own.company)}</p>` : `<picture><source srcset="/logo-light-v2.webp?v=20261203" type="image/webp"><img src="/logo-light-v2.png?v=20261203" alt="Novak Geospatial Solutions" width="571" height="262"></picture>`}
  <p class="kicker"${own ? ' style="color:#5b6570;margin-top:-8px"' : ''}>${general ? 'Client Login' : listing ? 'Private Listing' : 'Private Project Deliverables'}</p>
  <h1>${title}</h1>
  ${sub ? `<p class="sub">${sub}</p>` : ''}
  <p>${listing ? 'This listing page is private. Enter the password you were given to open the maps, photos, and files.' : general ? 'Enter the password Novak Geospatial Solutions&trade; gave you for your project. It opens your interactive map and all of your files.' : 'This page and its files were prepared for you by Novak Geospatial Solutions&trade;. Enter the password you were given to open them.'}</p>
  ${access.pre || ''}
  <form method="post" action="${base}" style="display: flex; flex-direction: column; gap: 14px">
    <div><label for="pw">Password</label><input id="pw" name="password" type="password" autocomplete="current-password" required ${access.pre ? '' : 'autofocus'}></div>
    ${error === 'locked' ? '<p class="err" role="alert">Too many tries. Please wait 15 minutes and try again.</p>' : error ? '<p class="err" role="alert">That password didn’t work. Please try again.</p>' : ''}
    <button type="submit">${general ? 'Open My Project' : listing ? 'Open the Listing' : 'Open the Deliverables'}</button>
  </form>
  ${extra}
  ${general ? '<p class="help"><a href="/">&larr; Back to novakgs.com</a></p>' : ''}
  ${listing ? '<p class="help">Need the password? Ask the person who sent you this link.</p>' : `<p class="help">Need the password? Call or text <a href="tel:+16088200224">(608) 820-0224</a> or email <a href="mailto:info@novakgs.com">info@novakgs.com</a>.</p>`}
  <p class="help">Visits, page use, and downloads are logged for project support. <a href="${own ? 'https://novakgs.com' : ''}/privacy/">Privacy</a></p>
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
export async function isAdmin(request, env) {
  if (!env.ADMIN_PASSWORD) return false;
  const [exp, sig] = readCookie(request, ADMIN_COOKIE).split('.');
  if (!exp || !sig || Number(exp) < Date.now() / 1000) return false;
  return safeEqual(sig, await adminSig(env, exp));
}
// The cookie is kept by the browser (Max-Age) until the signed expiry, so one sign-in per browser lasts 24 hours,
// across browser restarts. Pass the request of an already verified admin to re-send the cookie with the same
// expiry; without it (a fresh password sign-in) a new 24-hour window starts. Activity never extends the window.
export async function adminCookie(env, request, path = '/clients/') {
  const now = Math.floor(Date.now() / 1000);
  let exp = request ? Number(readCookie(request, ADMIN_COOKIE).split('.')[0]) : 0;
  if (!(exp > now) || exp > now + ADMIN_TTL) exp = now + ADMIN_TTL;
  return `${ADMIN_COOKIE}=${exp}.${await adminSig(env, exp)}; Path=${path}; Max-Age=${exp - now}; HttpOnly; Secure; SameSite=Lax`;
}
// signing out ends the admin cookie both under /clients/ and under the portal addresses
const clearAdmin = [`${ADMIN_COOKIE}=; Path=/clients/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`,
  `${ADMIN_COOKIE}=; Path=${PORTAL_ROOT}; Max-Age=0; HttpOnly; Secure; SameSite=Lax`, `${ADMIN_COOKIE}=; Path=/app/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`,
  ...Object.values(SAMPLE_TOURS).map((p) => `${ADMIN_COOKIE}=; Path=${p}; Max-Age=0; HttpOnly; Secure; SameSite=Lax`)];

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
export async function lockedOut(env, ip) {
  try {
    const d = await db(env);
    if (!d) return false;
    const r = await d.prepare('SELECT COUNT(*) AS n FROM fails WHERE ip = ? AND ts > ?').bind(ip, Date.now() - 15 * 60e3).first();
    return (r && r.n) >= 10;
  } catch { return false; }
}
export async function noteFail(env, ip) {
  try { const d = await db(env); if (d) await d.prepare('INSERT INTO fails (ip, ts) VALUES (?, ?)').bind(ip, Date.now()).run(); } catch {}
}

// Injected into a client's page: reports which tabs, layers, views and tools they use, and how long they look.
// Phone layout for client pages: on a phone, map and 3D pages switch to a phone-first layout (phone/v1/phone.js).
export const PHONE_TAGS = '<link rel="stylesheet" href="/phone/v1/phone.css?v=20261219a"><script src="/phone/v1/phone.js?v=20261221n"></script>';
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
// A portal that moved: the sign-in and visit cookies of its old address are set again for the new one (and cleared at the
// old one), so a realtor already signed in stays signed in. The values are only copied; the new address checks them as usual.
export function movePortalCookies(request, oldBase, newBase) {
  const out = [], tok = readCookie(request, COOKIE), sid = readCookie(request, 'nv_sid');
  if (/^[0-9a-f]{64}$/.test(tok)) out.push(`${COOKIE}=${tok}; Path=${newBase}; Max-Age=${MAX_AGE}; HttpOnly; Secure; SameSite=Lax`,
    `${COOKIE}=; Path=${oldBase}; Max-Age=0; HttpOnly; Secure; SameSite=Lax`);
  if (/^[0-9a-f]{16}$/.test(sid)) out.push(sidCookie(sid, newBase), `nv_sid=; Path=${oldBase}; Max-Age=0; HttpOnly; Secure; SameSite=Lax`);
  return out;
}
const sidCookie = (s, base) => `nv_sid=${s}; Path=${base}; HttpOnly; Secure; SameSite=Lax`;
export const UI_KINDS = ['click', 'tab', 'view', 'base', 'tool', 'layer', 'opacity', 'results', 'map', 'screen', 'time'];

// ---------------------------------------------------------------------------------------------- general login
const MAX_JOBS = 40;
async function generalLogin(request, env, bucket, waitUntil) {
  const page = { general: true, title: 'Project Login', pre: adminPkButton(env, request) };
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
  if (env.ADMIN_PASSWORD && safeEqual(given, env.ADMIN_PASSWORD)) {
    // every password sign-in asks about Face ID / fingerprint again until it is set up in this browser
    // the Novak app reads its own copy, so signing in here also opens Admin in the app (Gregg, Dec 21)
    return redirect('/clients/admin/', [await adminCookie(env), await adminCookie(env, null, '/app/'), 'nv_admd=1; Path=/app/; Max-Age=34128000; HttpOnly; Secure; SameSite=Lax', ...(adminPkKnown(env, request) ? [] : [clearAdminPk])]);
  }
  const jobs = await listJobs(bucket);
  const recent = await Promise.all(jobs.map(async (job) => {
    const o = await bucket.get(`${job}/_access.json`);
    if (!o) return null;
    try { const a = await o.json(); return a.hash && a.salt ? { job, a, t: o.uploaded.getTime() } : null; } catch { return null; }
  }));
  const candidates = recent.filter(Boolean).sort((x, y) => y.t - x.t).slice(0, MAX_JOBS);
  for (const { job, a } of candidates) {
    if (safeEqual(await pbkdf2(given, a.salt, a.iter || 100000), a.hash)) {
      const base = jobBase(job);
      const s = newSid();
      waitUntil(logEvents(env, request, job, s, [['login', 'Client Login page']]));
      return redirect(base, [`${COOKIE}=${await sessionToken(a, job)}; Path=${base}; Max-Age=${MAX_AGE}; HttpOnly; Secure; SameSite=Lax`, sidCookie(s, base)]);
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
  Object.keys(LISTINGS).forEach((j) => { if (!out.includes(j)) out.push(j); });
  return out.filter((j) => !DISABLED[j]);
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
  source: 'Came From', order: 'Package Order', agent: 'Agent' };
const srcName = (code) => (code && QR_CODES[code] ? QR_CODES[code].name : code) || 'Direct (no tracked link)';

const ADMIN_CSS = `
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
  form.clearpw { border-top:1px solid var(--line); padding-top:14px; }
  .openpw { line-height:1.5; font-size:14px; }
  form.golink { display:flex; gap:8px; flex-wrap:wrap; padding:14px; align-items:center; }
  form.golink input { min-height:40px; padding:0 12px; border:1px solid #cfd6dd; border-radius:8px; font:15px Roboto, system-ui, sans-serif; }
  form.golink { align-items:flex-end; }
  form.golink select { min-height:40px; padding:0 10px; border:1px solid #cfd6dd; border-radius:8px; font:15px Roboto, system-ui, sans-serif; background:#fff; max-width:100%; }
  form.golink .gf { display:flex; flex-direction:column; gap:4px; }
  form.golink .gf[hidden] { display:none; }
  form.golink .gf > span { font:600 10px/1.2 "Roboto Mono", Consolas, monospace; letter-spacing:.08em; text-transform:uppercase; color:var(--mut); }
  form.golink input[name="slug"] { width:160px; font-family:"Roboto Mono", Consolas, monospace; }
  form.golink .gf-page { flex:1; min-width:200px; }
  form.golink .gf-label { flex:1; min-width:180px; }
  form.golink .gf-url { flex:1 1 100%; order:1; }
  form.golink .gf-url input { width:100%; box-sizing:border-box; }
  form.golink .gf-prev { flex:1 1 100%; overflow-wrap:anywhere; order:2; }
  form.golink .gf-prev code { font:12.5px "Roboto Mono", Consolas, monospace; color:var(--ink); }
  td form.toggle { margin-top:8px; }
  .golink-acts { display:flex; gap:8px; flex-wrap:wrap; }
  .pill.del:hover { border-color:#c62828; color:#c62828; }
  .golink-url { display:flex; align-items:center; gap:8px; flex-wrap:wrap; margin:2px 0; }
  .golink-url .pill.copy { padding:3px 12px; font-size:12px; }
  .pill.copy.done { background:#e9f7ee; border-color:#4caf50; color:#1e6b34; }
  p.note .pill.copy { margin-left:8px; vertical-align:middle; }
  .bar { height:8px; background:#eef1f4; border-radius:4px; overflow:hidden; min-width:60px; }
  .bar i { display:block; height:100%; background:var(--o); }
  .show-s { display:none; }
  .hub-h { margin-bottom:14px; }
  .hub { display:grid; grid-template-columns:repeat(auto-fit, minmax(148px, 1fr)); gap:10px; }
  .hub a { display:block; padding:13px 14px; border:1px solid var(--line); border-radius:12px; background:#fff; text-decoration:none; }
  .hub a:hover { border-color:var(--o); }
  .hub b { display:block; font-size:24px; line-height:1.15; font-variant-numeric:tabular-nums; }
  .hub span { display:block; margin-top:2px; font-weight:600; font-size:15px; line-height:1.3; }
  .hub small { display:block; margin-top:3px; color:var(--mut); font-size:13px; line-height:1.3; }
  .sec { scroll-margin-top:12px; padding-top:34px; }
  .sec > h2 { margin-top:0; font-size:21px; }
  .sec-back { display:none; }
  @media (max-width: 760px) { .band img { height:36px; } .band a.btn { padding:7px 12px; font-size:13px; } .band .in { gap:8px; } .two { grid-template-columns:1fr; } .hide-s { display:none; } .show-s { display:inline; } td, th { padding:9px 8px; } .acts { justify-content:flex-start; } }
  .nv-v { display:contents; }
  /* Phone layout (Gregg, Dec 17: "make my admin page mobile ready as well"). Desktop is unchanged: .nv-v is display:contents
     there and the labels below only show under 760 px. On a phone each table row becomes its own card: the first cell is the
     title, the other cells sit two to a row with their column name above them (data-l, set by the script in adminShell). */
  @media (max-width: 760px) {
    main { padding:16px 12px 48px; overflow-wrap:anywhere; }
    h1 { font-size:22px; line-height:1.2; }
    h2 { margin:26px 0 8px; }
    .sub { font-size:13.5px; margin-bottom:12px; }
    .band .in { padding:10px 12px; row-gap:10px; }
    .band .sp { flex:1 0 100%; height:0; }
    .band a.btn { flex:1; text-align:center; padding:9px 6px; font-size:14px; }
    .two > div { min-width:0; }
    .tiles { grid-template-columns:repeat(2, minmax(0, 1fr)); gap:10px; }
    .tile { padding:12px; }
    .tile b { font-size:20px; }
    .tile:last-child:nth-child(odd) { grid-column:1 / -1; }
    .pill { padding:9px 14px; font-size:14px; }
    table.nv-stack, .nv-stack > tbody { display:block; width:auto; }
    .nv-stack > thead { display:none; }
    main .nv-stack > tbody > tr { display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:8px 14px; padding:13px 14px;
      border-bottom:1px solid var(--line); }
    main .nv-stack > tbody > tr:last-child { border-bottom:0; }
    main .nv-stack.nv-c3 > tbody > tr { grid-template-columns:repeat(3, minmax(0, 1fr)); }
    main .nv-stack > tbody > tr > td { display:block; padding:0; border:0; text-align:left; white-space:normal; width:auto !important; min-width:0; }
    main .nv-stack > tbody > tr > td::before { content:attr(data-l); display:block; color:var(--mut);
      font:600 10px/1.5 "Roboto Mono", Consolas, monospace; letter-spacing:.08em; text-transform:uppercase; }
    main .nv-stack > tbody > tr > td:first-child, main .nv-stack > tbody > tr > td[data-l=""], main .nv-stack > tbody > tr > td.nv-blk { grid-column:1 / -1; }
    main .nv-stack > tbody > tr > td:first-child::before, main .nv-stack > tbody > tr > td[data-l=""]::before { content:none; }
    main .nv-stack > tbody > tr > td[data-l=""]:not(:first-child) { padding-top:4px; }
    main .nv-stack > tbody > tr > td.hide-s { display:block; }
    main .nv-stack .show-s { display:none; }
    main .nv-stack .nv-v { display:block; }
    .nv-stack .acts { gap:8px; }
    .nv-stack .acts .pill { flex:1; text-align:center; }
    .nv-stack details summary { line-height:1.45; }
    .tl { margin-left:6px; }
    .pw { padding:12px; }
    .pw code { min-width:0; flex:1 1 160px; }
    form.reset, form.golink { padding:12px; }
    form.reset input, form.golink input, form.golink input[name="slug"], form.golink input[name="target_url"], form.golink input[name="label"] {
      flex:1 1 100%; width:100%; min-width:0; min-height:44px; font-size:16px; }
    form.reset .pill, form.golink .pill { flex:1; min-height:42px; }
    form.golink .gf { flex:1 1 100%; min-width:0; }
    form.golink .pill.o { order:3; }
    form.golink select { width:100%; min-height:44px; font-size:16px; }
    .hub { grid-template-columns:repeat(2, minmax(0, 1fr)); }
    .hub a { min-height:104px; }
    .hub a:last-child:nth-child(odd) { grid-column:1 / -1; min-height:0; }
    .hubbed .sec, .one .hub, .one .hub-h { display:none; }
    .hubbed .sec.on { display:block; padding-top:0; }
    .hubbed .sec-back { display:inline-flex; align-items:center; min-height:44px; margin:-8px 0 4px; padding-right:16px; color:#a34404; font-weight:600; text-decoration:none; }
    .golink-url { flex-wrap:nowrap; justify-content:space-between; }
    .golink-url .muted { flex:1 1 auto; min-width:0; }
    .golink-url .pill.copy { flex:none; padding:7px 16px; font-size:14px; }
  }
`;
// Phone layout helper for the admin tables: copies each column name onto its cells (data-l) and wraps every cell after
// the first in .nv-v (display:contents on desktop, so nothing moves there). Cells holding blocks (forms, lists) get
// .nv-blk, so on a phone their label sits above them. Rows with 3 or 6 figures show them three across (.nv-c3).
// Tables without a header row are left as tables.
const STACK_JS = `<script>(()=>{document.querySelectorAll('main table').forEach((t)=>{const h=t.tHead;if(!h||!h.rows[0])return;
const L=[...h.rows[0].cells].map((c)=>c.textContent.trim());t.classList.add('nv-stack');
[...t.tBodies].forEach((b)=>[...b.rows].forEach((r)=>{let i=0;[...r.cells].forEach((c)=>{const l=c.colSpan>1?'':(L[i]||'');i+=c.colSpan;
c.setAttribute('data-l',l);if(c.cellIndex===0||!l)return;const v=document.createElement('div');v.className='nv-v';
while(c.firstChild)v.appendChild(c.firstChild);c.appendChild(v);if(v.querySelector('div,form,ul,details,table,p'))c.classList.add('nv-blk');});}));
const r0=t.tBodies[0]&&t.tBodies[0].rows[0];const n=r0?[...r0.cells].filter((c)=>c.cellIndex>0&&c.dataset.l&&!c.classList.contains('nv-blk')).length:0;
if(n&&n%3===0)t.classList.add('nv-c3');});})();</script>`;
function adminShell(title, body, cookie) {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow"><title>${esc(title)} | Novak GS Admin</title><link rel="icon" href="/favicon.ico" sizes="any">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Roboto:wght@400;500;600;700&family=Roboto+Mono:wght@400;500&display=swap">
<style>${ADMIN_CSS}</style></head><body>
<div class="band"><div class="in"><a href="/clients/admin/"><img src="/logo-dark.png" alt="Novak Geospatial Solutions"></a><span class="k">Admin</span><span class="sp"></span>
<a class="btn" href="/ops/">App</a><a class="btn" href="/clients/admin/">Admin<span class="hide-s"> Home</span></a><a class="btn hide-s" href="/">Website</a><a class="btn" href="/clients/admin/_passkey">Face ID<span class="hide-s"> &amp; PIN</span></a><a class="btn" href="/clients/admin/logout">Sign Out</a></div></div>
<main>${body}</main>${STACK_JS}</body></html>`;
  return new Response(html, { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store',
    'X-Robots-Tag': 'noindex, nofollow', 'Set-Cookie': cookie } });
}

async function jobInfo(bucket, job) {
  const canOpen = !LISTINGS[job] && !PORTAL_BY_JOB[job];
  const [open, program, acc, man, pw] = await Promise.all([canOpen ? openRecord(bucket, job) : null, canOpen ? programOpen(bucket, job) : false,
    ...[`${job}/_access.json`, `${job}/manifest.json`, `${job}/_pw.json`].map(async (k) => {
    const o = await bucket.get(k);
    if (!o) return null;
    try { return { ...(await o.json()), _uploaded: o.uploaded.getTime() }; } catch { return null; }
  })]);
  return { job, acc, man, pw, open, program };   // open: cleared on the admin page; program: open by the 360 program's setting
}

async function adminHome(env, bucket, cookie, linkNote, request) {
  const jobs = await listJobs(bucket);
  const infos = await Promise.all(jobs.map((j) => jobInfo(bucket, j)));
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
  const portals = infos.filter((x) => portalOf(x.job)), projects = infos.filter((x) => !portalOf(x.job) && !SAMPLE_TOURS[x.job]);
  // a company portal whose page isn't uploaded yet is listed too, with its code (Gregg, Dec 20: EXIT's portal)
  Object.keys(PORTAL_BY_JOB).forEach((j) => { if (!portals.some((x) => x.job === j)) portals.push({ job: j, acc: null, man: null, pw: null, missing: true }); });
  const rows = projects.map(({ job, acc: rec, man, open, program }) => {
    const s = stats[job] || {}, acc = rec || open;
    const L = LISTINGS[job];
    const N = NAMES[job];
    const site = (N && N.title) || (man && man.site) || (acc && acc.title) || (L && L.title) || job;
    return `<tr><td><b>${esc(site)}</b><div class="muted">${[esc(N ? N.subtitle : man ? [man.job && 'Job ' + man.job, man.client].filter(Boolean).join(' · ') : (acc && acc.subtitle) || (L && L.subtitle) || ''),
      L && !acc ? 'open, no password' : open || program ? 'open to anyone with the link' : ''].filter(Boolean).join(' · ')}</div></td>
      <td class="hide-s">${man && man.published ? fmtDate(Date.parse(man.published + 'T12:00:00Z')) : fmtDate(man && man._uploaded)}</td>
      <td>${ago(s.last)}</td><td class="n">${s.visits || 0}</td><td class="n hide-s">${s.dls || 0}</td>
      <td><div class="acts"><a class="pill o" href="/clients/${job}/">Open</a><a class="pill" href="/clients/admin/${job}/">Activity &amp; Password</a></div></td></tr>`;
  }).join('');
  const [requests, pilots, links] = await Promise.all([requestsBlock(bucket, request ? deletedNote(new URL(request.url)) : '', env).catch(() => null),
    request ? pilotSummary(env, request).catch(() => null) : null, goSection(env, linkNote)]);
  const samples = [...Object.keys(SAMPLES), ...infos.map((x) => x.job).filter((j) => SAMPLE_TOURS[j])];
  const visited = (list) => { const t = Math.max(0, ...list.map((j) => (stats[j] || {}).last || 0)); return t ? `Last visit ${low(t)}` : 'No visits yet'; }, low = (t) => ago(t).replace('Just', 'just');
  return adminShell('Admin', hub([
    requests && ['requests', 'Quote Requests', requests.total, requests.last ? `Last one ${low(+new Date(requests.last))}` : 'None yet', requests.html],
    ['projects', 'Client Projects', projects.length, visited(projects.map((x) => x.job)), `<h2>Client Projects</h2><p class="sub">${projects.length} project${projects.length === 1 ? '' : 's'} on novakgs.com. Times are Central.</p>
  ${d ? '' : '<p class="note">Activity tracking is not connected yet (the NOVAK_DB database binding is missing), so visits and downloads show as 0.</p>'}
  <div class="card"><table><thead><tr><th>Project</th><th class="hide-s">Published</th><th>Last Client Visit</th><th style="text-align:right">Visits</th>
  <th class="hide-s" style="text-align:right">Downloads</th><th></th></tr></thead><tbody>${rows || '<tr><td colspan="6" class="muted">No projects yet.</td></tr>'}</tbody></table></div>`],
    portals.length && ['portals', 'Company Portals', portals.length, visited(portals.map((x) => x.job)), portalRows(portals, stats)],
    ['links', 'Tracked Links', links.count, links.last ? `Last visit ${low(links.last)}` : 'No visits yet', links.html],
    qrBlock && ['qr', 'QR Codes', qrBlock.count, qrBlock.last ? `Last scan ${low(qrBlock.last)}` : 'No scans yet', qrBlock.html],
    pilots && ['pilots', 'Pilot Sign-Ups', pilots.total, `${pilots.fresh} new`, pilotHomeBlock(pilots)],
    ['samples', 'Public Samples', samples.length, visited(samples), sampleRows(stats, infos.filter((x) => SAMPLE_TOURS[x.job]))],
  ].filter(Boolean)), cookie);
}

// The admin home page's sections, each with a tile (Gregg, Dec 31 2026: "organize it in an intuitive and mobile-friendly
// way"). On a computer the tiles jump down the page. On a phone the tiles are the page, and a tap opens that one section;
// the phone's Back button returns to them. Without the script, every section shows.
const HUB_JS = `<script>(()=>{const M=matchMedia('(max-width: 760px)'),secs=[...document.querySelectorAll('.sec')],ids=secs.map((s)=>s.id),Q=new URLSearchParams(location.search);
const from=Q.get('links')?'links':Q.get('deleted')||Q.get('staged')?'requests':'';if(from&&!location.hash)history.replaceState(null,'','#'+from);
const up=()=>{const id=ids.includes(location.hash.slice(1))?location.hash.slice(1):'';document.body.classList.toggle('one',!!id);
secs.forEach((s)=>s.classList.toggle('on',s.id===id));if(M.matches)scrollTo(0,0);else if(id)document.getElementById(id).scrollIntoView();};
addEventListener('hashchange',up);document.body.classList.add('hubbed');up();
document.querySelectorAll('.sec-back').forEach((b)=>b.addEventListener('click',(e)=>{e.preventDefault();history.pushState(null,'',location.pathname);up();}));})();</script>`;
function hub(list) {
  return `<h1 class="hub-h">Admin</h1><nav class="hub" aria-label="Sections">${list.map(([id, name, n, line]) => `<a href="#${id}"><b>${n}</b><span>${name}</span><small>${esc(line)}</small></a>`).join('')}</nav>
  ${list.map(([id, , , , html]) => `<section class="sec" id="${id}"><a class="sec-back" href="/clients/admin/">‹ Admin</a>${html}</section>`).join('')}${HUB_JS}`;
}

// Company portals (Gregg, Dec 16: "i want company portals tracked under a different section on my admin page")
function portalRows(portals, stats) {
  if (!portals.length) return '';
  const rows = portals.map(({ job, acc, man, missing }) => {
    const s = stats[job] || {}, N = NAMES[job], base = jobBase(job), P = PORTAL_BY_JOB[job];
    const site = (N && N.title) || (man && man.site) || (acc && acc.title) || job;
    return `<tr><td><b>${esc(site)}</b><div class="muted">novakgs.com${esc(base)}${N && N.subtitle ? ' · ' + esc(N.subtitle.split(' · ').pop()) : ''}${missing ? ' · page not uploaded yet' : ''}</div></td>
      <td>${P ? `<code class="cc">${esc(P.code)}</code>` : '—'}</td>
      <td>${ago(s.last)}</td><td class="n">${s.visits || 0}</td><td class="n hide-s">${s.dls || 0}</td>
      <td><div class="acts">${missing ? '' : `<a class="pill o" href="/clients/${job}/">Open</a>`}<a class="pill" href="/clients/admin/${job}/">Activity &amp; Code</a></div></td></tr>`;
  }).join('');
  return `<h2>Company Portals</h2><p class="sub">Each partner company's own portal: its company code, who opened it, what they used, and the package orders sent from it.
  New users type the company code once in the Novak app (novakgs.com/app), and it joins them to that company's portal.</p>
  <style>code.cc{font:600 14px "Roboto Mono",Consolas,monospace;letter-spacing:.08em;background:#f1f3f5;border:1px solid #dde2e7;border-radius:6px;padding:2px 8px}</style>
  <div class="card"><table><thead><tr><th>Portal</th><th>Company Code</th><th>Last Client Visit</th><th style="text-align:right">Visits</th>
  <th class="hide-s" style="text-align:right">Downloads</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>`;
}

// tours: sample 360 tours (SAMPLE_TOURS), which also have a password and an editing page
function sampleRows(stats, tours) {
  const all = [...Object.entries(SAMPLES), ...tours.map(({ job }) => [job,
    { site: 'Sample Tour: Novak360™', path: SAMPLE_TOURS[job], open: `/clients/${job}/`, tour: true }])];
  const rows = all.map(([job, x]) => {
    const s = stats[job] || {};
    return `<tr><td><b>${esc(x.site)}</b><div class="muted">novakgs.com${esc(x.path)}</div></td>
      <td>${ago(s.last)}</td><td class="n">${s.visits || 0}</td><td class="n hide-s">${s.dls || 0}</td>
      <td><div class="acts"><a class="pill o" href="${esc(x.open || x.path)}">Open</a><a class="pill" href="/clients/admin/${job}/">Activity${x.tour ? ' &amp; Password' : ''}</a></div></td></tr>`;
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

// Delete a saved link made in error. The browser asks first; the row and its visit counts are removed.
function savedLinkDelete(saved) {
  const msg = `Delete novakgs.com/go/${saved.slug}? This removes the link and its visit counts for good.`;
  return `<form class="toggle" method="post" action="/clients/admin/go-links" onsubmit="return confirm(${esc(JSON.stringify(msg))})">
    <input type="hidden" name="action" value="delete">
    <input type="hidden" name="slug" value="${esc(saved.slug)}">
    <button class="pill del" type="submit">Delete</button></form>`;
}

// One-tap Copy for a short link (Gregg, Dec 23 2026). Puts the full https://novakgs.com/go/<slug> address on the
// clipboard and shows "Copied" for a moment. COPY_JS handles every button[data-copy] on the page, the flash note included.
const goUrl = (slug) => `https://novakgs.com/go/${slug}`;
const copyButton = (url) => `<button class="pill copy" type="button" data-copy="${esc(url)}" aria-label="Copy ${esc(url)}">Copy</button>`;
const COPY_JS = `<script>(()=>{const fb=(t)=>{const a=document.createElement('textarea');a.value=t;a.setAttribute('readonly','');
a.style.position='fixed';a.style.opacity='0';document.body.appendChild(a);a.select();let ok=false;try{ok=document.execCommand('copy');}catch(e){}
a.remove();return ok;};document.addEventListener('click',(e)=>{const b=e.target.closest('button[data-copy]');if(!b)return;
const t=b.dataset.copy;const done=(ok)=>{b.textContent=ok?'Copied':'Copy failed';b.classList.toggle('done',ok);clearTimeout(b._t);
b._t=setTimeout(()=>{b.textContent='Copy';b.classList.remove('done');},1800);};
if(navigator.clipboard&&window.isSecureContext){navigator.clipboard.writeText(t).then(()=>done(true),()=>done(fb(t)));}else{done(fb(t));}});})();</script>`;

// Pages for the add form's "Opens" list, read from the live sitemap.xml so new pages show up on their own.
export async function sitePages(env) {
  let paths = [];
  try {
    if (env.ASSETS) {
      const r = await env.ASSETS.fetch('https://novakgs.com/sitemap.xml');
      if (r.ok) paths = [...(await r.text()).matchAll(/<loc>\s*https:\/\/novakgs\.com(\/[^<\s]*)\s*<\/loc>/g)].map((m) => m[1]);
    }
  } catch { paths = []; }
  if (!paths.length) paths = ['/', '/land-intelligence/', '/volumetrics/', '/thermal/', '/thermal/deer-recovery/', '/real-estate/', '/quote/', '/blog/', '/about/'];
  return [...new Set(paths)].sort((a, b) => (a === '/' ? -1 : b === '/' ? 1 : a.localeCompare(b)));
}
const pageName = (path) => path === '/' ? 'Home page (/)' : path;

// Add form helper: shows the "Other address" box only when picked, and previews the address that will be saved,
// with the same GA4 tags buildGoTarget adds (utm_campaign is the slug).
const GO_FORM_JS = `<script>(()=>{const f=document.querySelector('form.golink');if(!f)return;const S=${JSON.stringify(Object.fromEntries(Object.entries(GO_SOURCES).map(([k, v]) => [k, v.slice(0, 2)])))};
const box=f.querySelector('.gf-url'),u=f.elements.target_url,out=f.querySelector('.gf-prev code');
const up=()=>{const custom=f.elements.page.value==='custom';box.hidden=!custom;u.required=custom;
let raw=custom?(u.value.trim().split(/\\s+/)[0]||''):'https://novakgs.com'+f.elements.page.value;let t='';
try{const x=new URL(raw);if(x.protocol!=='https:')throw 0;const s=S[f.elements.source.value]||['',''];const slug=f.elements.slug.value.trim().toLowerCase();
const ours=/^(www\\.)?novakgs\\.com$/.test(x.hostname);const tagged=[...x.searchParams.keys()].some((k)=>k.startsWith('utm_'));
if(ours&&s[0]&&!tagged){x.searchParams.set('utm_source',s[0]);x.searchParams.set('utm_medium',s[1]);x.searchParams.set('utm_campaign',slug||'your-slug');}t=x.href;}catch(e){t=custom?'enter an https address':'';}
out.textContent=t;};f.addEventListener('input',up);f.addEventListener('change',up);up();})();</script>`;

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
      const [counts, latest] = await d.batch([
        goCounts(d),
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
    const toggle = file ? `<div class="golink-acts">${savedLinkToggle(file)}${savedLinkDelete(file)}</div>` : '';
    return `<tr><td><b>${esc(slug)}</b><div class="golink-url"><span class="muted">novakgs.com/go/${esc(slug)} · QR ?src=qr</span>${copyButton(goUrl(slug))}</div><div class="muted">${dest}</div>${toggle}</td>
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
  const pages = await sitePages(env);
  const pageOpts = pages.map((path) => `<option value="${esc(path)}"${path === '/land-intelligence/' ? ' selected' : ''}>${esc(pageName(path))}</option>`).join('');
  const srcOpts = Object.entries(GO_SOURCES).map(([v, t]) => `<option value="${esc(v)}">${esc(t[2])}</option>`).join('');
  const form = `<div class="card" style="margin-bottom:16px"><form class="golink" method="post" action="/clients/admin/go-links">
    <input type="hidden" name="action" value="add">
    <label class="gf"><span>Slug</span><input name="slug" required maxlength="41" pattern="[A-Za-z0-9][A-Za-z0-9\\-]{0,40}" autocapitalize="none" spellcheck="false" autocomplete="off" placeholder="fb-land-reel"></label>
    <label class="gf gf-page"><span>Opens</span><select name="page">${pageOpts}<option value="custom">Other address…</option></select></label>
    <label class="gf"><span>Posted on (GA4)</span><select name="source">${srcOpts}</select></label>
    <label class="gf gf-label"><span>Label</span><input name="label" required maxlength="160" autocomplete="off" placeholder="Label for this page"></label>
    <label class="gf gf-url" hidden><span>Other address</span><input name="target_url" type="url" maxlength="2000" inputmode="url" autocomplete="off" placeholder="https://"></label>
    <button class="pill o" type="submit">Add short link</button>
    <div class="gf-prev muted">Goes to: <code></code></div></form></div>
  ${GO_FORM_JS}`;
  const count = slugs.length, last = Math.max(0, ...Object.values(stats).map((x) => num(x.last)));
  return { count, last, html: `<h2>Tracked Links</h2>
  <p class="sub">Every novakgs.com/go/ link and its visits for the last 180 days. QR / Link tells scans from taps. Bots aren't counted, and neither is
  a browser marked as yours (novakgs.com/?internal=1). Only you see the labels. A link that's off opens the home page. Times are Central.</p>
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
    <tbody>${recentRows || '<tr><td colspan="6" class="muted">No visits yet.</td></tr>'}</tbody></table></div>
  ${COPY_JS}` };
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
  return { count: codes.length, last: Math.max(0, ...codes.map((c) => Number((stats[c] || {}).last) || 0)), html: `<h2>QR Codes and Personal Links</h2><p class="sub">Each scan of a printed QR code or tap on a tracked link, with when, where (approximate, from the internet connection) and the device.
  Click a code to see its visits. Last 180 days. Scans from browsers you marked as yours (novakgs.com/?internal=1) are not counted.</p>
  ${d ? '' : '<p class="note">Scan tracking is not connected yet (the NOVAK_DB database binding is missing).</p>'}
  <div class="card"><table><thead><tr><th>QR Code or Link</th><th>Last Visit</th><th class="hide-s" style="text-align:right">Last 30 Days</th>
  <th style="text-align:right">Visits</th></tr></thead><tbody>${rows}</tbody></table></div>` };
}

async function adminJob(env, bucket, job, cookie, flash, request) {
  const sample = SAMPLES[job];
  const info = sample ? { acc: null, man: null, pw: null } : await jobInfo(bucket, job);
  const L = LISTINGS[job];
  const P = PORTAL_BY_JOB[job];   // a company portal (functions/_lib/company-portals.js)
  if (!sample && !L && !P && !info.acc && !info.man && !(await bucket.head(`${job}/index.html`))) return plain(404, 'Not found.');
  const { man, pw, open, program } = info, acc = info.acc || open || null;   // a page opened here keeps its name in the open record
  const site = sample ? sample.site : (NAMES[job] && NAMES[job].title) || (man && man.site) || (acc && acc.title) || (L && L.title) || job;
  const d = await db(env);
  let sessions = [], events = [], features = [], downloads = [];
  // Per agent (company portals; Gregg, Dec 22: "Just do it per agent view, but build it in live"). A visit belongs to the
  // agent named in its 'agent' event, logged at cell sign-in and on the first page of a visit. ?agent=<name> narrows the
  // whole page (overview, visits, What They Use, downloads) to that agent; ?agent=- to visits with no agent named.
  const perAgent = !sample && !!AGENT_PORTALS[job];
  const pick = perAgent && request ? (new URL(request.url).searchParams.get('agent') || '').trim().slice(0, 120) : '';
  let agentRows = [], noAgent = null, agentTop = [], sidAgent = {};
  if (d) {
    const since = Date.now() - 180 * 86400e3;
    const ACTS = `'click','tab','view','base','tool','layer','opacity','results','map'`;
    const FEATS = `'click','tab','view','base','tool','layer','results','map'`;
    // the agent's name from an 'agent' event: "Name" (page load) or "Name · (608) 555-0123" (sign-in)
    const NM = `CASE WHEN instr(detail, ' · ') > 0 THEN substr(detail, 1, instr(detail, ' · ') - 1) ELSE detail END`;
    const flt = (col) => !pick ? ['', []]
      : pick === '-' ? [` AND ${col} NOT IN (SELECT sid FROM events WHERE job = ? AND kind = 'agent')`, [job]]
      : [` AND ${col} IN (SELECT sid FROM events WHERE job = ? AND kind = 'agent' AND ${NM} = ?)`, [job, pick]];
    const [f1, b1] = flt('sid'), [f2, b2] = flt('e.sid');
    const named = `WITH a AS (SELECT sid, MAX(${NM}) AS agent FROM events WHERE job = ? AND ts > ? AND kind = 'agent' AND sid != '' GROUP BY sid)`;
    const q = [
      d.prepare(`SELECT sid, MIN(ts) AS s, MAX(ts) AS e, MAX(device) AS device, MAX(os) AS os, MAX(browser) AS browser, MAX(city) AS city,
        MAX(region) AS region, MAX(country) AS country, MAX(iph) AS iph, SUM(kind = 'download') AS dls,
        SUM(kind IN (${ACTS})) AS acts,
        SUM(CASE WHEN kind = 'time' THEN CAST(detail AS INTEGER) ELSE 0 END) AS secs,
        MAX(CASE WHEN kind = 'screen' THEN detail END) AS scr, MAX(CASE WHEN kind = 'source' THEN detail END) AS src
        FROM events WHERE job = ? AND ts > ? AND sid != ''${f1} GROUP BY sid ORDER BY s DESC LIMIT 60`).bind(job, since, ...b1),
      d.prepare(`SELECT sid, ts, kind, detail FROM events WHERE job = ? AND ts > ? AND kind NOT IN ('time','screen')${f1} ORDER BY ts LIMIT 4000`).bind(job, since, ...b1),
      d.prepare(`SELECT kind, detail, COUNT(*) AS n, COUNT(DISTINCT sid) AS ss FROM events WHERE job = ?
        AND kind IN (${FEATS})${f1} GROUP BY kind, detail ORDER BY n DESC LIMIT 40`).bind(job, ...b1),
      d.prepare(`SELECT e.detail, e.ts, e.device, e.os, e.browser, e.city, e.region, e.country,
        (SELECT MAX(x.detail) FROM events x WHERE x.job = e.job AND x.sid = e.sid AND x.kind = 'source') AS src
        FROM events e WHERE e.job = ? AND e.ts > ? AND e.kind = 'download'${f2} ORDER BY e.ts DESC LIMIT 200`).bind(job, since, ...b2),
    ];
    if (perAgent) q.push(
      // one row per agent: visits, last visit, time, actions, files
      d.prepare(`${named} SELECT a.agent, COUNT(DISTINCT e.sid) AS visits, MIN(e.ts) AS first, MAX(e.ts) AS last, SUM(e.kind = 'download') AS dls,
        SUM(e.kind IN (${ACTS})) AS acts, SUM(CASE WHEN e.kind = 'time' THEN CAST(e.detail AS INTEGER) ELSE 0 END) AS secs
        FROM events e JOIN a ON a.sid = e.sid WHERE e.job = ? AND e.ts > ? GROUP BY a.agent ORDER BY last DESC LIMIT 200`).bind(job, since, job, since),
      // visits with no agent named (the shared password, or opened before signing in)
      d.prepare(`SELECT COUNT(DISTINCT sid) AS visits, MAX(ts) AS last, SUM(kind = 'download') AS dls, SUM(kind IN (${ACTS})) AS acts,
        SUM(CASE WHEN kind = 'time' THEN CAST(detail AS INTEGER) ELSE 0 END) AS secs FROM events
        WHERE job = ? AND ts > ? AND sid != '' AND sid NOT IN (SELECT sid FROM events WHERE job = ? AND kind = 'agent')`).bind(job, since, job),
      // each agent's most used features
      d.prepare(`${named} SELECT a.agent, e.kind, e.detail, COUNT(*) AS n FROM events e JOIN a ON a.sid = e.sid
        WHERE e.job = ? AND e.ts > ? AND e.kind IN (${FEATS}) GROUP BY a.agent, e.kind, e.detail ORDER BY n DESC LIMIT 600`).bind(job, since, job, since),
      // which agent each visit belongs to
      d.prepare(`SELECT sid, MAX(${NM}) AS agent FROM events WHERE job = ? AND ts > ? AND kind = 'agent' AND sid != '' GROUP BY sid`).bind(job, since),
    );
    const r = (await d.batch(q)).map((x) => x.results || []);
    [sessions, events, features, downloads] = r;
    if (perAgent) {
      agentRows = r[4]; noAgent = r[5][0] && r[5][0].visits ? r[5][0] : null; agentTop = r[6];
      r[7].forEach((x) => { sidAgent[x.sid] = x.agent; });
    }
  }
  // package orders sent from the page (newest first), kept in R2 under _orders/<job>/
  let orders = [];
  if (!sample) {
    try {
      const l = await bucket.list({ prefix: `_orders/${job}/`, limit: 100 });
      orders = (await Promise.all((l.objects || []).map(async (o) => { const r = await bucket.get(o.key), j = r ? await r.json().catch(() => null) : null; return j && { ...j, ref: o.key.split('/').pop().replace(/\.json$/, '') }; })))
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
      <span class="muted show-s"> · ${esc(place(s))}</span>${sample ? `<div class="muted" style="margin-left:18px">Came from: <b>${esc(srcName(s.src))}</b></div>` : ''}${perAgent ? `<div class="muted" style="margin-left:18px">${sidAgent[s.sid] ? `Agent: <b>${esc(sidAgent[s.sid])}</b>` : 'No agent named (shared password, or opened before signing in)'}</div>` : ''}</summary>
      <ul class="tl">${tl || '<li class="muted">Opened the page only.</li>'}</ul></details></td>
      <td class="hide-s">${esc(place(s))}</td><td class="n">${dur(secs)}</td><td class="n">${s.acts || 0}</td><td class="n">${s.dls || 0}</td></tr>`;
  }).join('');
  const maxF = Math.max(1, ...features.map((f) => f.n));
  const featRows = features.map((f) => `<tr><td><span class="muted">${esc(KIND_LABEL[f.kind] || f.kind)}</span><br>${esc(f.detail)}</td>
    <td class="n">${f.n}</td><td style="width:30%"><div class="bar"><i style="width:${Math.round((f.n / maxF) * 100)}%"></i></div></td></tr>`).join('');
  // By Agent: one row per agent who signed in with their cell, plus the visits with no agent named
  let byAgent = '', pickNote = '';
  if (perAgent) {
    const tops = {};
    agentTop.forEach((t) => { const a = tops[t.agent] = tops[t.agent] || []; if (a.length < 3) a.push(`${KIND_LABEL[t.kind] || t.kind}: ${t.detail}`); });
    const link = (v) => `?agent=${encodeURIComponent(v)}#visits`;
    const aRow = (name, label, a, top) => `<tr${pick === name ? ' style="background:#fff6ee"' : ''}><td><a href="${link(name)}"><b>${label}</b></a>
      ${top && top.length ? `<div class="muted">${top.map(esc).join(' · ')}</div>` : ''}</td>
      <td>${ago(a.last)}</td><td class="n">${a.visits || 0}</td><td class="n hide-s">${dur(a.secs || 0)}</td><td class="n">${a.acts || 0}</td><td class="n">${a.dls || 0}</td></tr>`;
    const rows = agentRows.map((a) => aRow(a.agent, esc(a.agent), a, tops[a.agent])).join('')
      + (noAgent ? aRow('-', '<span class="muted">No agent named</span>', noAgent, null) : '');
    byAgent = `<h2 id="by-agent">By Agent</h2><p class="sub">Each agent who signed in with their cell, what they did and what they used most. Click a name to see only that agent's visits, features and downloads below.
     &ldquo;No agent named&rdquo; is visits from the shared password, or from before someone signed in. Last 180 days.</p>
    <div class="card"><table><thead><tr><th>Agent · Most Used</th><th>Last Visit</th><th style="text-align:right">Visits</th>
    <th class="hide-s" style="text-align:right">Time</th><th style="text-align:right">Actions</th><th style="text-align:right">Files</th></tr></thead>
    <tbody>${rows || '<tr><td colspan="6" class="muted">No agent has signed in yet.</td></tr>'}</tbody></table></div>`;
    if (pick) pickNote = `<p class="note">Showing <b>${pick === '-' ? 'visits with no agent named' : esc(pick)}</b> only, in everything below.
      <a href="?#by-agent">Show everyone</a></p>`;
  }
  const dlRows = downloads.map((x) => `<tr><td>${esc(x.detail)}<div class="muted">${sample ? esc(srcName(x.src)) + ' · ' : ''}${esc(x.device)}, ${esc(x.os)}</div></td>
    <td class="n">${fmtTime(x.ts)}</td><td>${esc(place(x))}</td></tr>`).join('');

  const state = sample || P ? '' : openState({ open, program, listing: !!L && !info.acc, pw, when: fmtTime });
  const pwBlock = `<div class="card">${state ? `<div class="pw openpw"><span>${state}</span></div>` : ''}${state && !pw ? '' : `<div class="pw"><span class="muted">${state ? 'Saved password, not in use' : 'Current password'}</span>
    ${pw && pw.pw ? `<code id="pwv" data-p="${esc(pw.pw)}">••••••••••</code>
      <button class="pill" type="button" onclick="const c=document.getElementById('pwv');const s=c.textContent.startsWith('•');c.textContent=s?c.dataset.p:'••••••••••';this.textContent=s?'Hide':'Show'">Show</button>
      <button class="pill" type="button" onclick="navigator.clipboard.writeText(document.getElementById('pwv').dataset.p);this.textContent='Copied'">Copy</button>
      <span class="muted">Set ${fmtTime(pw._uploaded)}${pw.by ? ' from ' + esc(pw.by) : ''}</span>`
    : !info.acc ? `<span class="muted">None yet, so nobody can open this page. Set one below.</span>`
    : `<span class="muted">Not on file (set before this page existed). Reset it below to keep it here.</span>`}</div>`}
    <form class="reset" method="post" action="/clients/admin/${job}/password">
      <input name="password" type="text" minlength="8" placeholder="New password (8+ characters)" autocomplete="off" spellcheck="false">
      <button class="pill o" type="submit">Set Password</button>
      <button class="pill" type="submit" name="generate" value="1" formnovalidate>Generate One</button>
      <span class="muted">${program ? 'Saved for when the tour needs a password again.' : state ? 'Locks the page right away.' : 'Takes effect immediately and signs out anyone using the old password.'}</span></form>
    ${!state && !sample && !P && info.acc ? clearForm(job, site, !!L) : ''}</div>`;

  // Company portals (Gregg, Dec 20: "update admin page to reflect the company code for every company portal rather than
  // the password"): the company code is what joins a new user to the portal, so it takes the password's place here.
  // The shared password record stays in storage, since the portal page and the test copies still read it; its controls
  // are kept in a closed fold below the code until Gregg decides whether to retire it.
  const codeBlock = P ? `<div class="card"><div class="pw"><span class="muted">Company code</span>
    <code id="ccv" style="font-size:18px;letter-spacing:.1em">${esc(P.code)}</code>
    <button class="pill" type="button" onclick="navigator.clipboard.writeText(document.getElementById('ccv').textContent);this.textContent='Copied'">Copy</button></div>
    <p class="muted" style="margin:10px 0 0">New users open <a href="https://novakgs.com/app">novakgs.com/app</a>, enter their name, cell and email, and type
    <b>${esc(P.code)}</b> once. It joins them to the ${esc(P.title)} as an Agent. Letters and numbers only; capitals don&rsquo;t matter. To change a code, ${P.made ? 'open this company in the New Company Portal window in Land Intelligence.' : `ask Claude
    (it lives in the site code, functions/_lib/company-portals.js).`}</p></div>
    ${pw && pw.pw || (acc && !acc.sealed) ? `<details style="margin-top:10px"><summary class="muted" style="cursor:pointer">Shared portal password (older sign-in)</summary>
      <p class="muted" style="margin:8px 0">Still works for anyone who has it, and the test copies still ask for it. Agents sign in with their cell instead.</p>${pwBlock}</details>`
    : `<p class="muted" style="margin-top:10px">${info.man || await bucket.head(`${job}/index.html`) ? 'No shared password is set for this portal.' : 'The portal page isn&rsquo;t uploaded yet. It&rsquo;s built by Make Client Pages from the company&rsquo;s client sheet.'}</p>`}` : '';

  let agentsBlock = '';
  if (AGENT_PORTALS[job] && request) {
    const mode = agentMode(env, request);
    const [agents, log] = mode.on ? await Promise.all([listAgents(env, mode, job), changeLog(env, mode, job)]) : [[], []];
    agentsBlock = `<style>${AGENTS_CSS}</style><h2 id="agents">Agents${mode.test ? ' <span class="muted" style="font-size:13px;font-weight:400">· test copy, separate from the live list</span>' : ''}</h2>
    <p class="sub">Agents sign in from the portal link with their cell phone and a texted code. New agents see all listings until you untick some.
     Turning an agent off signs them out right away. Agency admins can do the same for their own agents, but can&rsquo;t change roles or other agency admins.</p>
    ${mode.on ? `<div class="card">${agentsTable(job, agents, `/clients/admin/${job}/agents`, { role: 'novak' })}</div>
    <details style="margin-top:10px"><summary class="muted" style="cursor:pointer">Change log</summary><div class="card" style="margin-top:8px">${logList(log)}</div></details>`
    : `<p class="note">Agent sign-in is off on the live site until texting is set up (a Quo API key and number). The shared password still works.</p>`}`;
  }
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
  // the page's public address: the client's own once it is live (functions/_lib/listing-hosts.js)
  const shown = listingUrl(`https://novakgs.com${jobBase(job)}`, request ? new URL(request.url).hostname : 'novakgs.com');
  const body = `<p class="muted"><a href="/clients/admin/#${portalOf(job) ? 'portals' : SAMPLES[job] || SAMPLE_TOURS[job] ? 'samples' : 'projects'}">← Back to Admin</a></p>
  <h1>${esc(site)}</h1><p class="sub">${sample ? `Public sample page · <a href="${esc(sample.path)}">novakgs.com${esc(sample.path)}</a>` : `${[esc(man ? [man.job && 'Job ' + man.job, man.client].filter(Boolean).join(' · ') : (acc && acc.subtitle) || ''),
   `<a href="/clients/${job}/">Open the page</a>`].filter(Boolean).join(' · ')} · <a href="${shown}">${shown.replace('https://', '')}</a>`}${P ? ` · Company code <b>${esc(P.code)}</b>` : ''}</p>
  ${flash ? `<p class="note ok">${flash}</p>` : ''}
  ${d ? '' : '<p class="note">Activity tracking is not connected yet (the NOVAK_DB database binding is missing).</p>'}
  ${sample ? '' : P ? `<h2>Company Code</h2>${codeBlock}` : `<h2>Password</h2>${pwBlock}`}
  ${sample || L || P ? '' : await editBlock(bucket, job, fmtTime, jobBase(job))}
  ${orders.length ? `<h2>Package Orders</h2><p class="sub">Sent from the order form on this page. Each one also goes to your Quote Requests list and alert email, including ones you send from your admin view (marked Admin)${orders.some((o) => o.admin && !o.sharepoint) ? '. Ones marked Test were sent from your admin view before Dec 20 and went nowhere else' : ''}.</p>
  <div class="card"><table><tbody>${orders.map((o) => `<tr><td><details><summary><span class="chev">›</span><b>${fmtTime(Date.parse(o.at))}</b>
    <span class="muted"> · ${esc(o.order && o.order.name)} · ${esc(o.order && o.order.pkg)}${o.order && o.order.addOn3d ? ' + 3D' : ''}${o.order && o.order.addOn360 ? ' + 360' : ''}${o.admin ? (o.sharepoint ? ' · Admin' : ' · Test') : ''}${o.sharepoint && !o.sharepoint.ok ? ' · not in SharePoint' : ''}</span></summary>
    <ul class="tl">${[['Email', o.order && o.order.email], ['Phone', o.order && o.order.phone], ...(o.lines || []), ['Notes', o.order && o.order.notes]]
      .filter(([, v]) => v).map(([k, v]) => `<li><span class="k">${esc(k)}</span> · ${esc(v)}</li>`).join('')}</ul></details></td>
    <td style="vertical-align:top"><div class="acts"><a class="pill o" href="${reviewPath(job, o.ref)}">Review</a></div></td></tr>`).join('')}</tbody></table></div>` : ''}
  ${agentsBlock}${byAgent}${pickNote}<h2>Overview</h2>${tiles}${byLink}
  <h2 id="visits">Visits</h2><p class="sub">Click a visit to see everything they did, in order. Last 180 days. Your own visits are not counted.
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
async function setPassword(bucket, job, password, by) {
  const old = await jobInfo(bucket, job);
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
  const now = new Date().toISOString().slice(0, 19);
  const L = LISTINGS[job];
  if (!old.acc) old.acc = old.open;   // opened with Clear Password: its name is kept there
  const acc = { title: (old.acc && old.acc.title) || (old.man && old.man.site) || (L && L.title) || job, ...(L ? { kind: 'listing' } : {}),
    subtitle: (old.acc && old.acc.subtitle) || (L && L.subtitle) || (old.man && old.man.job ? `Job ${old.man.job}` : old.man && old.man.client ? `Prepared for ${old.man.client}` : ''),
    salt, iter: 100000, hash: await pbkdf2(password, salt, 100000), updated: now };
  await bucket.put(`${job}/_access.json`, JSON.stringify(acc), { httpMetadata: { contentType: 'application/json' } });
  await bucket.put(`${job}/_pw.json`, JSON.stringify({ pw: password, updated: now, by }), { httpMetadata: { contentType: 'application/json' } });
  if (!L && !PORTAL_BY_JOB[job]) await lockPage(bucket, job);
  return old.program ? 'open' : '1';
}

export function reservedGoSlug(slug) {
  const key = String(slug || '').trim().toLowerCase();
  if (lookupGo(key)) return true;
  return Object.prototype.hasOwnProperty.call(QR_CODES, key);
}

function goLinkFlash(url) {
  const code = url.searchParams.get('links') || '';
  if (!code) return '';
  const slugRaw = String(url.searchParams.get('slug') || '').trim().toLowerCase();
  const slug = isGoSlug(slugRaw) ? slugRaw : '';
  const ok = code === 'added' || code === 'off' || code === 'on' || code === 'deleted';
  const text = {
    added: slug ? `Saved. novakgs.com/go/${slug} is on.` : 'Saved.',
    off: 'That short link is off. It opens the homepage now.',
    on: 'That short link is on again.',
    deleted: 'That short link and its visit counts are deleted. The slug can be used again.',
    bad: 'Not saved. Use a slug of letters, numbers, and hyphens, an https address, and a short label.',
    taken: 'That slug is already used by a short link on this site. Pick another.',
    exists: 'That slug is already saved. Turn it off below, or pick another.',
    missing: 'No saved link with that slug.',
    nodb: 'Link storage is not connected yet (the NOVAK_DB database binding is missing). Nothing was saved.',
  }[code];
  if (!text) return '';
  const copy = code === 'added' && slug ? copyButton(goUrl(slug)) : '';
  return `<p class="note${ok ? ' ok' : ''}">${esc(text)}${copy}</p>`;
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
    if (action === 'delete') {
      const result = await deleteGoLink(env, f.get('slug'));
      code = result.ok ? 'deleted' : (result.error || 'bad');
    } else if (action === 'deactivate' || action === 'activate') {
      const result = await setGoLinkActive(env, f.get('slug'), action === 'activate');
      code = result.ok ? (action === 'activate' ? 'on' : 'off') : (result.error || 'bad');
    } else if (reservedGoSlug(f.get('slug'))) {
      code = 'taken';
    } else {
      const result = await addGoLink(env, { slug: f.get('slug'), page: f.get('page'), source: f.get('source'),
        targetUrl: f.get('target_url'), label: f.get('label') });
      code = result.ok ? 'added' : (result.error || 'bad');
      if (result.ok) slug = result.slug;
    }
  } catch { code = 'bad'; }
  const q = slug ? `&slug=${encodeURIComponent(slug)}` : '';
  return redirect(`/clients/admin/?links=${code}${q}`, [cookie]);
}

async function adminRoute(request, env, bucket, rest) {
  if (rest[0] === 'logout') return redirect('/clients/', clearAdmin);
  if (rest.length === 1 && (rest[0] === '_passkey' || rest[0] === '_pk')) {
    return adminPasskeyRoute(request, env, rest[0], await isAdmin(request, env), () => adminCookie(env));
  }
  // the 6-digit PIN for a computer (Gregg, Dec 22 2026; functions/_lib/pins.js): sign in, set, remove
  if (rest.length === 1 && rest[0] === '_pin') return adminPinRoute(request, env, await isAdmin(request, env), () => adminCookie(env));
  if (!(await isAdmin(request, env))) return redirect('/clients/', [].concat(clearAdmin, rememberRequest(rest)));
  const cookie = await adminCookie(env, request);
  const url = new URL(request.url);
  if (rest[0] === 'go-links') {
    if (rest.length !== 1 || request.method !== 'POST') return plain(405, 'Not allowed.');
    return adminGoLinks(request, env, cookie);
  }
  // Pilot Network sign-ups (functions/_lib/pilots.js)
  if (rest[0] === 'pilots') {
    if (rest.length === 1 && !url.pathname.endsWith('/')) return redirect('/clients/admin/pilots/', [cookie]);
    return pilotAdminRoute(request, env, rest.slice(1), { shell: adminShell, cookie, redirect, plain });
  }
  // Quote requests from client pages and portals, each as a review form with Make SOW (functions/_lib/sow.js)
  if (rest[0] === 'requests') return requestsRoute(request, bucket, rest.slice(1), { shell: adminShell, cookie, redirect, plain, env });
  const next = rest.length === 0 && rememberedRequest(readCookie(request, 'nv_next'));
  if (next) return redirect(next.to, [cookie, next.clear]);
  if (rest.length === 0) return adminHome(env, bucket, cookie, goLinkFlash(url), request);
  const job = rest[0];
  if (!SLUG_RE.test(job)) return plain(404, 'Not found.');
  if (rest[1] === 'password' && request.method === 'POST' && !SAMPLES[job]) {
    const origin = request.headers.get('Origin');
    if (origin && origin !== url.origin) return plain(403, 'Not allowed.');
    if (!LISTINGS[job] && !(await bucket.head(`${job}/_access.json`)) && !(await bucket.head(`${job}/index.html`))) return plain(404, 'Not found.');
    const f = await request.formData();
    let pw = String(f.get('password') || '').trim();
    if (f.get('generate') || !pw) pw = generatePassword();
    if (pw.length < 8) return redirect(`/clients/admin/${job}/?e=short`, [cookie]);
    return redirect(`/clients/admin/${job}/?ok=${await setPassword(bucket, job, pw, 'Admin page')}`, [cookie]);
  }
  // Clear Password: the page opens to anyone with the link (functions/_lib/page-open.js). Not for company portals.
  if (rest[1] === 'clearpassword' && rest.length === 2 && request.method === 'POST') {
    if (request.headers.get('Origin') !== url.origin) return plain(403, 'Not allowed.');
    if (SAMPLES[job] || PORTAL_BY_JOB[job]) return plain(404, 'Not found.');
    const info = await jobInfo(bucket, job);
    if (!info.acc) return redirect(`/clients/admin/${job}/`, [cookie]);   // nothing to clear (a second press, or an old tab)
    await clearPassword(bucket, job, info, !!LISTINGS[job]);
    return redirect(`/clients/admin/${job}/?ok=cleared`, [cookie]);
  }
  // the client's own password for changing a 360 tour (functions/_lib/tour-edit.js)
  if (rest[1] === 'editpassword' && request.method === 'POST') {
    const origin = request.headers.get('Origin');
    if (origin && origin !== url.origin) return plain(403, 'Not allowed.');
    const t = await bucket.get(`${job}/_page.json`), page = t ? await t.json().catch(() => null) : null;
    if (!page || page.kind !== '360' || !page.edit) return plain(404, 'Not found.');
    const r = await setEditPassword(bucket, job, await request.formData(), { pbkdf2, hex, safeEqual, generatePassword });
    return redirect(`/clients/admin/${job}/?${r === 'editok' ? 'ok=edit' : 'e=' + r}#editing`, [cookie]);
  }
  // agents who sign in to a company portal with their cell (functions/_lib/agents.js)
  if (rest[1] === 'agents' && request.method === 'POST' && AGENT_PORTALS[job]) {
    const origin = request.headers.get('Origin');
    if (origin && origin !== url.origin) return plain(403, 'Not allowed.');
    const mode = agentMode(env, request);
    let msg = 'Agent sign-in is not turned on.';
    if (mode.on) { try { msg = await applyChange(env, mode, job, await request.formData(), { who: 'Novak', role: 'novak' }); } catch { msg = 'Something went wrong. Nothing was changed.'; } }
    return redirect(`/clients/admin/${job}/?a=${encodeURIComponent(msg)}#agents`, [cookie]);
  }
  if (request.method !== 'GET') return plain(405, 'Not allowed.');
  const flash = url.searchParams.get('a') ? esc(url.searchParams.get('a')) : url.searchParams.get('ok') === 'edit' ? 'New editing password is set. Click Show under Tour Editing to see it, then send it to the client.'
    : url.searchParams.get('ok') === 'cleared' ? 'The password is cleared. Anyone with the link can open this page now.'
    : url.searchParams.get('ok') === 'open' ? 'New password is saved, but the tour is still open to anyone with the link. See below for how to lock it.'
    : url.searchParams.get('e') === 'editsame' ? 'That is the viewing password. Use a different one for editing. Nothing was changed.' : url.searchParams.get('ok') ? 'New password is set. Click Show to see it, then send it to the client.'
    : url.searchParams.get('e') === 'short' ? 'Passwords need at least 8 characters. Nothing was changed.'
    : url.searchParams.get('e') === 'nopw' ? (PORTAL_BY_JOB[job] ? 'This portal&rsquo;s page isn&rsquo;t uploaded yet, so there&rsquo;s nothing to open.'
      : 'This project has no password yet, so nobody can open it. Set one below first.') : '';
  return adminJob(env, bucket, job, cookie, flash, request);
}

// ---------------------------------------------------------------------------------------------- main
// version of the files in client-order/ that portal and client pages load (see the page rewriter below); bump it with
// any change to them
const CLIENT_ORDER_V = '20270101a';
const ADMIN_BAR = (job) => `<style>body:has(#app){display:flex;flex-direction:column}body:has(#app) #app{flex:1;min-height:0;height:auto!important}
.nv-admin{flex:none;display:flex;align-items:center;gap:12px;padding:6px 14px;background:#0a0d12;color:#e6eaee;font:13px Roboto,Arial,sans-serif;border-bottom:2px solid #e8711a}
.nv-admin a{color:#e6eaee;text-decoration:none;border:1px solid rgba(255,255,255,.25);border-radius:999px;padding:4px 12px}.nv-admin a:hover{color:#e8711a;border-color:#e8711a}
.nv-admin b{color:#e8711a;font-weight:600;letter-spacing:.12em;text-transform:uppercase;font-size:11px}</style>
<div class="nv-admin"><a href="/clients/admin/">← Back to Admin</a><a href="/clients/admin/${job}/">Activity &amp; ${PORTAL_BY_JOB[job] ? 'Code' : 'Password'}</a><b>Admin view · not tracked</b></div>`;

export async function onRequest({ request, env, params, waitUntil }, opts = {}) {
  const bucket = withPortals(env);   // a portal made with the New Company Portal button has no page in storage: it is drawn
  if (!bucket) return plain(503, 'Client pages are not available right now.');
  waitUntil = waitUntil || ((p) => p);
  await loadListings(bucket);

  const parts = (Array.isArray(params.path) ? params.path : [params.path || '']).filter(Boolean);
  const job = parts[0] || '';
  if (!job) return generalLogin(request, env, bucket, waitUntil);
  if (job === 'admin') return withAdminOffer(env, request, await adminRoute(request, env, bucket, parts.slice(1)));
  if (!SLUG_RE.test(job)) return plain(404, 'Not found.');
  if (DISABLED[job]) return plain(410, 'This page is no longer available.');
  if (LISTINGS[job]) return openListing(request, env, job);
  const url = new URL(request.url);
  const base = opts.base || SAMPLE_TOURS[job] || `/clients/${job}/`;
  const oldBase = `/clients/${job}/`;
  // a sample tour's old address: everyone goes to the sample address, query string included (?embed=1). The admin takes an
  // admin cookie along, so his own visits stay uncounted there too. Only reports sent by a page still open there are answered.
  if (SAMPLE_TOURS[job] && !opts.base && (request.method === 'GET' || request.method === 'HEAD')) {
    return redirect(url.origin + base + url.pathname.slice(oldBase.length) + url.search,
      (await isAdmin(request, env)) ? [await adminCookie(env, request), await adminCookie(env, request, base)] : []);
  }
  // samples don't count browsers marked as Gregg's (novakgs.com/?internal=1), like the other sample pages
  const uncounted = !!SAMPLE_TOURS[job] && /(?:^|;\s*)novak_internal=1(?:;|$)/.test(request.headers.get('Cookie') || '');
  if (parts.length === 1 && !url.pathname.endsWith('/')) return Response.redirect(url.origin + base, 301);
  const rest = parts.slice(1);

  let [accessObj, cleared] = await Promise.all([bucket.get(`${job}/_access.json`), PORTAL_BY_JOB[job] ? null : openRecord(bucket, job)]);
  // a company portal signs people in with the company code and texted codes, not a shared password. Its page still
  // needs a password record (it keys the sign-in cookies), so the first visit after the page is uploaded seals one
  // with a random password that nobody is told and that is never stored in plain form.
  if (!accessObj && PORTAL_BY_JOB[job] && (await bucket.head(`${job}/index.html`))) {
    const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
    const secret = hex(crypto.getRandomValues(new Uint8Array(32)));
    const acc = { title: PORTAL_BY_JOB[job].title, subtitle: 'Company Portal', sealed: true, salt, iter: 100000,
      hash: await pbkdf2(secret, salt, 100000), updated: new Date().toISOString().slice(0, 19) };
    await bucket.put(`${job}/_access.json`, JSON.stringify(acc), { httpMetadata: { contentType: 'application/json' } });
    accessObj = await bucket.get(`${job}/_access.json`);
  }
  // a 360 tour (360 Panorama program): its end date, and an open link with no password
  const tour = await tourOf(bucket, job);
  // open to anyone with the link: the tour's own setting, or Clear Password on the admin page (functions/_lib/page-open.js)
  const open = !!(tour && tour.open) || !!cleared;
  if (open) accessObj = openAccess(tour || cleared);
  if (!accessObj) return (await isAdmin(request, env)) ? redirect(`/clients/admin/${job}/?e=nopw`, [await adminCookie(env, request)]) : plain(404, 'Not found.');
  let access;
  try { access = await accessObj.json(); } catch { return plain(503, 'This page is not available right now.'); }
  // the sign-in screen shows the portal's own name (the stored title stays for the password record)
  if (NAMES[job]) access = { ...access, title: NAMES[job].title,
    subtitle: PORTAL_BY_JOB[job] && PORTAL_BY_JOB[job].foundingPartner ? 'Founding Partner Company Portal' : 'Company Portal' };
  if (!access.hash || !access.salt) return plain(503, 'This page is not available right now.');
  const expected = await sessionToken(access, job);
  const admin = await isAdmin(request, env);
  // an agent signed in with their cell (portals in AGENT_PORTALS). The quick check reads only the cookie's signature;
  // page loads check the agent's row too (below), so an agent who was turned off is out at their next page load.
  let agent = admin ? null : await agentSession(request, env, bucket, job, true);
  const editor = !admin && await canEdit(request, bucket, job, tour, { readCookie, safeEqual });      // gave the tour's editing password, so they can also look
  const signedIn = admin || !!agent || editor || open || safeEqual(readCookie(request, COOKIE), expected);
  if (!admin && tourOver(tour)) return overPage(tour);
  // a portal job's old address: visitors go to the portal. The admin goes there too (Gregg, Dec 16), carrying an admin
  // cookie for the portal addresses, since the usual one only reaches /clients/.
  if (!opts.base && portalOf(job) && (request.method === 'GET' || request.method === 'HEAD')) {
    const to = url.origin + jobBase(job) + url.pathname.slice(oldBase.length) + url.search;
    return admin ? redirect(to, [await adminCookie(env, request, PORTAL_ROOT)]) : Response.redirect(to, 302);
  }
  const sid = readCookie(request, 'nv_sid');

  // the client changes their own 360 tour
  if (tour) {
    const r = await editRoute({ request, env, bucket, job, base, rest, tour, admin, editor, waitUntil,
      K: { plain, redirect, safeEqual, pbkdf2, lockedOut, noteFail, log: (l) => logEvents(env, request, job, sid, l) } });
    if (r) return r;
  }

  // the contact form on a 360 tour
  if (tour && rest.length === 1 && rest[0] === '_contact') {
    if (!signedIn) return plain(401, 'Not authorized.');
    return tourMessage({ request, env, bucket, job, tour, iph: await ipHash(client(request).ip), log: (l) => admin || waitUntil(logEvents(env, request, job, sid, l)) });
  }

  // activity reports from the page (never from the admin)
  if (rest.length === 1 && rest[0] === '_t') {
    if (request.method !== 'POST') return plain(405, 'Not allowed.');
    if (!signedIn || admin || uncounted) return new Response(null, { status: 204 });
    let list = [];
    try { list = await request.json(); } catch {}
    list = (Array.isArray(list) ? list : []).slice(0, 40)
      .filter((e) => Array.isArray(e) && UI_KINDS.includes(e[0]))
      .map(([k, d, ts]) => [k, k === 'time' ? String(Math.min(Math.max(parseInt(d, 10) || 0, 0), 7200)) : String(d || ''),
        Math.abs((Number(ts) || 0) - Date.now()) < 864e5 ? Number(ts) : Date.now()]);
    if (!(agent && agent.mode.test)) waitUntil(logEvents(env, request, job, sid, list));   // the test copy logs nothing
    return new Response(null, { status: 204 });
  }
  // package order from the page's order form (How It Works, Step 1). Signed-in clients, and Gregg from the admin view:
  // his go to the list and alert email too, marked "Submitted by: Novak admin" (Gregg, Dec 20: "Let admin submit too").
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
    // a company portal is named for the portal, not the job folder it is stored under (Gregg, Dec 20: "Fix the label")
    const where = { page: jobBase(job), portal: !!portalOf(job) };
    if (where.portal && NAMES[job]) title = NAMES[job].title;
    const at = new Date().toISOString();
    if (agent && agent.mode.test) return jsonOut({ ok: true, test: true, ref: 'test-copy' });   // test copy: saved nowhere
    if (agent) agent = await agentSession(request, env, bucket, job, false);
    const rec = { at, job, admin, ...(agent ? { agent: { name: agent.name, phone: agent.phone } } : {}), order,
      lines: [...(admin ? [ADMIN_BY_LINE] : []), ...packageOrderLines(order)], sharepoint: null };
    // always keep a copy in R2 first, so an order is never lost if SharePoint or email is down
    const ref = `${at.replace(/[:.]/g, '-')}-${newSid()}`;
    const key = `_orders/${job}/${ref}.json`;
    await bucket.put(key, JSON.stringify(rec, null, 2), { httpMetadata: { contentType: 'application/json' } });
    if (!admin) waitUntil(logEvents(env, request, job, sid, [['order', `${order.pkg}${order.addOn3d ? ' + 3D' : ''}${order.addOn360 ? ' + 360' : ''} · ${order.name}`]]));
    try {
      rec.sharepoint = await savePackageOrder(env, job, title, order, { admin, ...where, review: url.origin + reviewPath(job, ref) });
    } catch (e) {
      rec.sharepoint = { ok: false, reason: String(e && e.message || e).slice(0, 300) };
      console.error('package order to SharePoint failed:', rec.sharepoint.reason);
    }
    try { await bucket.put(key, JSON.stringify(rec, null, 2), { httpMetadata: { contentType: 'application/json' } }); } catch {}
    return jsonOut({ ok: true, ref });
  }
  // Step 2 land access details (How It Works, Step 2). Signed-in clients and the admin view, like Step 1. Goes onto the
  // Step 1 request's list item.
  if (rest.length === 1 && rest[0] === '_access') {
    const jsonOut = (body, status = 200) => new Response(JSON.stringify(body), { status,
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' } });
    if (request.method !== 'POST') return plain(405, 'Not allowed.');
    if (!signedIn) return jsonOut({ ok: false, error: 'Your session ended. Reload the page and sign in again.' }, 401);
    let fd;
    try { fd = await request.formData(); } catch { return jsonOut({ ok: false, error: 'Unsupported form submission.' }, 400); }
    if (String(fd.get('website') || '').trim()) return jsonOut({ ok: true });   // honeypot
    if (agent && agent.mode.test) return jsonOut({ ok: true, test: true });   // test copy: saved nowhere
    const acc = readPackageAccess(fd);
    const ref = String(fd.get('orderRef') || '').trim();
    let itemId = '';
    if (/^[\w-]{10,80}$/.test(ref)) {
      try { const o = await bucket.get(`_orders/${job}/${ref}.json`); if (o) { const j = await o.json(); itemId = String(j?.sharepoint?.id || ''); } } catch {}
    }
    let title = '';
    try { const m = await bucket.get(`${job}/manifest.json`); if (m) { const j = await m.json(); title = String(j.site || j.title || ''); } } catch {}
    // a company portal is named for the portal, not the job folder it is stored under (Gregg, Dec 20: "Fix the label")
    const where = { page: jobBase(job), portal: !!portalOf(job) };
    if (where.portal && NAMES[job]) title = NAMES[job].title;
    const at = new Date().toISOString();
    const rec = { at, job, admin, orderRef: ref, access: acc, lines: [...(admin ? [ADMIN_BY_LINE] : []), ...packageAccessLines(acc)], sharepoint: null };
    const key = `_access/${job}/${at.replace(/[:.]/g, '-')}-${newSid()}.json`;
    await bucket.put(key, JSON.stringify(rec, null, 2), { httpMetadata: { contentType: 'application/json' } });
    try {
      rec.sharepoint = await savePackageAccess(env, job, title, itemId, acc, { admin, ...where });
    } catch (e) {
      rec.sharepoint = { ok: false, reason: String(e && e.message || e).slice(0, 300) };
      console.error('access details to SharePoint failed:', rec.sharepoint.reason);
    }
    try { await bucket.put(key, JSON.stringify(rec, null, 2), { httpMetadata: { contentType: 'application/json' } }); } catch {}
    return jsonOut({ ok: true });
  }
  // agent sign-in, code, Face ID / fingerprint, the 6-digit PIN, sign-out and the agency admin's Team page
  if (rest.length === 1 && AGENT_PORTALS[job] && ['_join', '_code', '_signout', '_team', '_passkey', '_pk', '_pin'].includes(rest[0])) {
    return agentRoute({ request, env, bucket, job, base, access, ip: client(request).ip, waitUntil, isAdmin: admin,
      checkPassword: async (pw) => !!pw && safeEqual(await pbkdf2(pw, access.salt, access.iter || 100000), access.hash),
      logEvents: (s, list) => logEvents(env, request, job, s, list), newSid }, rest[0]);
  }
  // SignWell signing from a quote card's Review and Sign (functions/_lib/signwell.js): POST <portal>/_sign/<request> starts or
  // reuses the document and answers the signing window's address. Off until SIGNWELL_API_KEY is set.
  if (rest.length === 2 && rest[0] === '_sign' && PORTAL_BY_JOB[job]) {
    // GET: the signing page, opened in its own tab from the card (signwell.js signPage); POST: that page asks for the document
    const page = request.method === 'GET', cardBack = `${base}#ip-sow-${String(rest[1]).slice(-12).replace(/[^\w-]/g, '')}`;
    const out = (body, status = 200) => (page
      ? signPage({ back: cardBack, message: body.ok ? '' : body.error || 'This quote can’t be signed here.', status })
      : new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' } }));
    if (!page && request.method !== 'POST') return plain(405, 'Not allowed.');
    if (!page && request.headers.get('Origin') !== url.origin) return out({ ok: false }, 403);
    if (!signwellOn(env)) return out({ ok: false, error: 'Signing isn’t set up yet.' }, 404);
    if (!signedIn) return page ? redirect(base, []) : out({ ok: false, error: 'Your session ended. Reload the page and sign in again.' }, 401);
    let who = agent;
    if (agent) { who = await agentSession(request, env, bucket, job, false); if (!who && !safeEqual(readCookie(request, COOKIE), expected)) return out({ ok: false }, 401); }
    const ref = rest[1];
    if (!/^[\w-]{10,80}$/.test(ref)) return out({ ok: false }, 404);
    let orec = null, s = null;
    try { const o = await bucket.get(`_orders/${job}/${ref}.json`); orec = o ? await o.json() : null; } catch {}
    try { const o = await bucket.get(`_sow/${job}/${ref}.json`); s = o ? await o.json() : null; } catch {}
    if (!orec || !isSowCard(s) || !seesOwnQuote(orec, who)) return out({ ok: false }, 404);
    // the same rule as the card's button (functions/_lib/agents.js sowCards)
    const mine = admin || (who && orec.agent && String(who.phone || '') === String(orec.agent.phone)) || !orec.agent;
    if (!mine) return out({ ok: false, error: 'Only the agent who asked for this quote can sign it.' }, 403);
    if (page) return signPage({ title: (s.card && s.card.name) || 'Quote', back: cardBack });
    const r = await startSigning(env, bucket, { job, ref, review: s, rec: orec, admin });
    if (r.ok && !admin && !(who && who.mode && who.mode.test)) waitUntil(logEvents(env, request, job, sid, [['sign', r.done ? 'signed' : 'opened']]));
    return out(r, r.ok ? 200 : 400);
  }
  // the PDF of a quote whose SOW Gregg made (Gregg, Dec 22), from its card's View the Quote PDF link: only a visitor who
  // may see the card can open it (Gregg, the portal's shared password, agency admins), and only while its request is kept
  if (rest.length === 2 && rest[0] === '_quote' && PORTAL_BY_JOB[job] && (request.method === 'GET' || request.method === 'HEAD')) {
    if (!signedIn) return plain(401, 'Not authorized.');
    let who = agent;
    if (agent) {   // read the agent's row, so one who was turned off is out; the shared password still counts
      who = await agentSession(request, env, bucket, job, false);
      if (!who && !safeEqual(readCookie(request, COOKIE), expected)) return plain(401, 'Not authorized.');
    }
    const ref = rest[1];
    if (!/^[\w-]{10,80}$/.test(ref)) return plain(404, 'Not found.');
    let orec = null; try { const o = await bucket.get(`_orders/${job}/${ref}.json`); orec = o ? await o.json() : null; } catch {}
    // Gregg, the shared password and agency admins; and the agent who sent this request (Gregg, Dec 22)
    if (!orec || !seesOwnQuote(orec, who)) return plain(404, 'Not found.');
    let s = null; try { const o = await bucket.get(`_sow/${job}/${ref}.json`); s = o ? await o.json() : null; } catch {}
    // once it's signed in SignWell (functions/_lib/signwell.js), the link opens the signed copy
    const st = signwellOn(env) ? await signState(bucket, job, ref).catch(() => null) : null;
    const signed = st && st.status === 'completed' ? await bucket.get(signedPdfKey(job, ref)) : null;
    const obj = signed || (isSowCard(s) && s.pdf ? await bucket.get(sowPdfKey(job, ref)) : null);
    if (!obj) return plain(404, 'Not found.');
    const h = new Headers({ 'Content-Type': 'application/pdf', 'Content-Disposition': `inline; filename="${String(s.pdf).replace(/[^\w .,()-]/g, '') || 'Quote.pdf'}"`,
      'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow', 'X-Content-Type-Options': 'nosniff', 'Content-Length': String(obj.size) });
    if (!admin && !(who && who.mode && who.mode.test)) waitUntil(logEvents(env, request, job, sid, [['download', s.pdf]]));
    return new Response(request.method === 'HEAD' ? null : obj.body, { status: 200, headers: h });
  }
  // private names, checked as decoded, the way the file is looked up below (functions/listings does the same)
  const isPrivate = (p) => { try { return decodeURIComponent(p).split('/').some((x) => x.startsWith('_') || x.startsWith('.')); } catch { return true; } };
  if (rest.some(isPrivate)) return plain(404, 'Not found.');
  const agentLine = AGENT_PORTALS[job] ? loginLink(base, env, request) : '';

  if (request.method === 'POST') {
    if (cleared) return redirect(base);   // a sign-in screen left open from before the password was cleared
    const ip = client(request).ip;
    if (await lockedOut(env, ip)) return loginPage(base, access, 429, 'locked', agentLine);
    let given = '';
    try { given = String((await request.formData()).get('password') || ''); } catch { return loginPage(base, access, 400, true, agentLine); }
    const ok = given && safeEqual(await pbkdf2(given, access.salt, access.iter || 100000), access.hash);
    if (!ok) { waitUntil(noteFail(env, ip)); return loginPage(base, access, 401, true, agentLine); }
    const s = sid || newSid();
    waitUntil(logEvents(env, request, job, s, [['login', 'Project link']]));
    return redirect(base, [`${COOKIE}=${expected}; Path=${base}; Max-Age=${MAX_AGE}; HttpOnly; Secure; SameSite=Lax`, sidCookie(s, base)]);
  }
  if (request.method !== 'GET' && request.method !== 'HEAD') return plain(405, 'Not allowed.');

  const last = rest.length ? rest[rest.length - 1] : '';
  const page = rest.length === 0 || url.pathname.endsWith('/') || /\.html?$/i.test(last);   // any HTML page of the project
  // a page load by an agent: read their row, so one who was turned off is signed out now
  let passwordUser = signedIn && !admin && !agent;
  if (agent && page) {
    agent = await agentSession(request, env, bucket, job, false);
    if (!agent) {
      passwordUser = safeEqual(readCookie(request, COOKIE), expected);
      if (!passwordUser) {
        const r = agentFront(base, env, request, job) || loginPage(base, access, 401, false, agentLine);
        r.headers.append('Set-Cookie', `nv_agent=; Path=${base}; Max-Age=0; HttpOnly; Secure; SameSite=Lax`);
        return r;
      }
    }
  }
  if (!signedIn) return page ? (agentFront(base, env, request, job) || loginPage(base, access, 401, false, agentLine)) : plain(401, 'Not authorized.');

  // a 360 tour the client has changed: the program's version with their changes on top
  if (tour && rest.length === 1 && rest[0] === 'manifest.json') { const r = await tourManifest(request, bucket, job, oldBase, base); if (r) return r; }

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
  h.set('Cache-Control', ['html', 'json'].includes(ext) || rest[0] === 'hub' ? 'private, no-cache' : 'private, max-age=3600');   // hub/: a new portal's scripts, drawn from the sample's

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
      if (!s) { s = newSid(); h.append('Set-Cookie', tour && open ? frameCookie(sidCookie(s, base)) : sidCookie(s, base)); }
      if (agent) waitUntil(noteAgentVisit(env, agent, !sid));
      if (!(agent && agent.mode.test) && !uncounted) waitUntil(logEvents(env, request, job, s, [['page', rest.filter((x) => x !== 'index.html').join('/')],
        ...(agent && !sid ? [['agent', agent.name]] : [])]));
      rw = new HTMLRewriter().on('body', { element(el) { el.append(BEACON(base), { html: true }); } });
      if (agent) rw = rw.on('body', { element(el) { el.prepend(AGENT_BAR(agent, base, rest.length === 0 && offerPasskey(request)), { html: true }); } });
    }
    rw = rw.on('head', { element(el) { el.append(PHONE_TAGS, { html: true }); } });   // phone layout (phone/v1)
    // test copies (any address but novakgs.com): the page's own links to novakgs.com scripts and styles load this copy's
    // files instead, so a change can be checked here before it goes live. novakgs.com itself is left as it is.
    if (!/^(www\.)?novakgs\.com$/i.test(url.hostname)) {
      const local = (a) => ({ element(el) { const v = el.getAttribute(a) || ''; if (/^https:\/\/(www\.)?novakgs\.com\//i.test(v)) el.setAttribute(a, v.replace(/^https:\/\/(www\.)?novakgs\.com/i, '')); } });
      rw = rw.on('script[src]', local('src')).on('link[href]', local('href'));
    }
    // the portal's own page code (client-order/*.js and *.css) gets a version on its address, so browsers and Cloudflare's
    // cache load the copy that was just deployed (Gregg, Dec 22: the EXIT portal kept an old order-hub.js without the
    // Review and Sign button). The pages in R2 name those files with no version; bump CLIENT_ORDER_V whenever a file in
    // client-order/ changes.
    const versioned = (a) => ({ element(el) {
      const v = el.getAttribute(a) || '';
      if (/^(https:\/\/(www\.)?novakgs\.com)?\/client-order\/[^?#]+\.(js|css)$/i.test(v)) el.setAttribute(a, `${v}?v=${CLIENT_ORDER_V}`);
    } });
    rw = rw.on('script[src]', versioned('src')).on('link[href]', versioned('href'));
    if (PORTAL_LISTINGS[job]) {
      // the UC Listing Pages cards (client-order/order-hub.js): an agent gets only their listings, and links in the page
      // to listings they can't see are taken out
      const mine = listingsFor(job, agent);
      const hidden = PORTAL_LISTINGS[job].filter((l) => !mine.includes(l));
      rw = rw.on('head', { element(el) { el.prepend(listingsScript(mine.map((l) => ({ ...l, href: listingUrl(l.href, url.hostname) })), PORTAL_LISTINGS[job].length), { html: true }); } });
      // a company with its own listing address (functions/_lib/listing-hosts.js): every link to its listings goes there
      const links = portalLinks(url.hostname);
      if (links) rw = rw.on('body', { element(el) { el.append(links, { html: true }); } });
      if (hidden.length) rw = rw.on('a[href]', { element(el) { const x = el.getAttribute('href') || ''; if (hidden.some((l) => x.startsWith(l.href))) el.remove(); } });
    }
    if (PORTAL_PROJECTS[job] || PORTAL_BY_JOB[job]) {
      // in-progress quotes and projects, left pane of the listings tab (client-order/order-hub.js), on every company portal:
      // the hand-written cards and one for each made SOW; agency admins, the shared password and Gregg only
      const cards = await portalProjects(bucket, job, agent, admin, base, { on: signwellOn(env) });
      // null for an agent who can't see them, so the portal Menu leaves out its In Progress link (Gregg, Dec 22)
      // an agent who isn't an agency admin gets a list only when one of their own quotes is there (Gregg, Dec 22)
      rw = rw.on('head', { element(el) { el.prepend(projectsScript(seesProjects(agent) || cards.length ? cards : null), { html: true }); } });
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
  if (isDownload && !admin && !uncounted && (!range || range.offset === 0)) {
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

// ---------------------------------------------------------------------------------------------- listing pages
// /clients/<listing job>/ (the admin page's Open button, or an old link) goes to the listing. Gregg, signed in as
// admin, gets a cookie for the listing's own address so he can open it without its password and is not tracked.
const LVIEW = 'nv_lview';
const viewSig = async (env, job, kind, exp) => hex(await crypto.subtle.sign('HMAC', await adminKey(env), new TextEncoder().encode(`listing-${kind}:${job}:${exp}`)));
async function openListing(request, env, job) {
  const url = new URL(request.url), L = LISTINGS[job];
  if (!(await isAdmin(request, env))) return Response.redirect(url.origin + L.path, 302);
  const [exp] = readCookie(request, ADMIN_COOKIE).split('.');
  const now = Math.floor(Date.now() / 1000);
  // on the client's own address the admin cookie can't reach, so the link carries a pass for this one listing, good for
  // two minutes. That address swaps it for its own cookie (listingGate), which opens and untracks this listing only.
  const to = listingUrl(L.path, url.hostname);
  if (to !== L.path) return redirect(`${to}?nvpass=${now + 120}.${await viewSig(env, job, 'pass', now + 120)}`, [await adminCookie(env, request)]);
  return redirect(L.path, [await adminCookie(env, request),
    `${LVIEW}=${exp}.${await adminSig(env, exp)}; Path=${L.path}; Max-Age=${Math.max(0, Number(exp) - now)}; HttpOnly; Secure; SameSite=Lax`]);
}

// Called by functions/listings for every request under a listing in LISTINGS. Returns { res } to answer with
// (login page, sign-in, activity report), or { gated, view, download } to serve the file and track it.
// site: the client's own address the listing is opened on, or none on novakgs.com.
export async function listingGate({ request, env, waitUntil, site }, job, rest) {
  waitUntil = waitUntil || ((p) => p);
  const bucket = env.CLIENT_DATA, base = site ? site.base : LISTINGS[job].path;
  const good = async (v, kind) => {
    const [e, s] = String(v || '').split('.');
    return !!(env.ADMIN_PASSWORD && e && s && Number(e) > Date.now() / 1000 && safeEqual(s, kind ? await viewSig(env, job, kind, e) : await adminSig(env, e)));
  };
  const pass = site && request.method === 'GET' ? new URL(request.url).searchParams.get('nvpass') : null;
  if (pass) {   // Gregg, from the admin page (openListing): the pass becomes a cookie, and leaves the address either way
    const exp = Math.floor(Date.now() / 1000) + ADMIN_TTL;
    return { res: redirect(base, await good(pass, 'pass') ? [`${LVIEW}=${exp}.${await viewSig(env, job, 'view', exp)}; Path=${base}; Max-Age=${ADMIN_TTL}; HttpOnly; Secure; SameSite=Lax`] : []) };
  }
  const admin = await good(readCookie(request, LVIEW), site ? 'view' : '');
  const log = (s, list) => { if (!(site && site.test)) waitUntil(logEvents(env, request, job, s, list)); };   // a test address counts nothing
  let access = null;
  const o = await bucket.get(`${job}/_access.json`);
  if (o) {
    try { access = await o.json(); } catch {}
    if (!access || !access.hash || !access.salt) return { res: plain(503, 'This listing is not available right now.') };
    access = { ...access, kind: 'listing', site };
  }
  const expected = access ? await sessionToken(access, job) : '';
  const signedIn = admin || !access || safeEqual(readCookie(request, COOKIE), expected);
  const sid = readCookie(request, 'nv_sid');

  if (rest.length === 1 && rest[0] === '_t') {
    if (request.method !== 'POST') return { res: plain(405, 'Not allowed.') };
    if (!signedIn || admin) return { res: new Response(null, { status: 204 }) };
    let list = [];
    try { list = await request.json(); } catch {}
    list = (Array.isArray(list) ? list : []).slice(0, 40)
      .filter((e) => Array.isArray(e) && UI_KINDS.includes(e[0]))
      .map(([k, d, ts]) => [k, k === 'time' ? String(Math.min(Math.max(parseInt(d, 10) || 0, 0), 7200)) : String(d || ''),
        Math.abs((Number(ts) || 0) - Date.now()) < 864e5 ? Number(ts) : Date.now()]);
    log(sid, list);
    return { res: new Response(null, { status: 204 }) };
  }
  if (request.method === 'POST' && rest.length === 0) {
    if (!access) return { res: redirect(base) };
    const ip = client(request).ip;
    if (await lockedOut(env, ip)) return { res: loginPage(base, access, 429, 'locked') };
    let given = '';
    try { given = String((await request.formData()).get('password') || ''); } catch { return { res: loginPage(base, access, 400, true) }; }
    const ok = given && safeEqual(await pbkdf2(given, access.salt, access.iter || 100000), access.hash);
    if (!ok) { waitUntil(noteFail(env, ip)); return { res: loginPage(base, access, 401, true) }; }
    const s = sid || newSid();
    log(s, [['login', 'Listing page']]);
    return { res: redirect(base, [`${COOKIE}=${expected}; Path=${base}; Max-Age=${MAX_AGE}; HttpOnly; Secure; SameSite=Lax`, sidCookie(s, base)]) };
  }
  if (request.method !== 'GET' && request.method !== 'HEAD') return { res: plain(405, 'Not allowed.') };
  if (!signedIn) {
    const page = rest.length === 0 || /\.html?$/i.test(rest[rest.length - 1] || '');
    return { res: page ? loginPage(base, access, 401, false) : plain(401, 'Not authorized.') };
  }
  return {
    gated: !!access,
    admin,
    // the listing page itself: count the visit and add the activity script (never for the admin)
    view(h) {
      if (admin) return '';
      let s = sid;
      if (!s) { s = newSid(); h.append('Set-Cookie', sidCookie(s, base)); }
      log(s, [['page', '']]);
      return BEACON(base);
    },
    download(name) { if (!admin) log(sid, [['download', name]]); },
  };
}
