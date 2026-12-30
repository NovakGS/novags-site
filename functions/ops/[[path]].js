// Novak|GS Ops: Gregg's own internal app (Dec 30 2026: "make a new internal-use Novak app, outside of Power Apps. starting
// with the Go/No-Go Flight Conditions", "keep it out of M365 logins"). It is separate from the clients' app at /app/.
//   /ops/            the app (ops/index.html), only for the site's admin sign-in: password, Face ID / fingerprint, or PIN
//   /ops/api/...     its data. Weather comes from functions/_lib/ops-weather.js; saved places are in D1 (NOVAK_DB).
// Nothing here calls Microsoft 365. Later screens (jobs, time, pre-flight ...) get their own file under ops/screens/ and
// their own routes in API below, with their data in D1 tables that start with ops_, and files in R2.
import { isAdmin, adminCookie, lockedOut, noteFail } from '../clients/[[path]].js';
import { adminPasskeyRoute, adminPinRoute, adminPkButton, adminPkKnown, withAdminOffer } from '../_lib/admin-passkeys.js';
import { sameText } from '../_lib/pins.js';
import { BASE, RUN_RE, forecastHour, kept, keptNow, runTime } from '../_lib/ops-weather.js';
import { findPlace, listPlaces, savePlace, removePlace } from '../_lib/ops-places.js';

const HOME = '/ops/', AT = { base: HOME, path: HOME, login: HOME, home: 'the App' };
const HOUR = 36e5;
const json = (body, status = 200, extra = {}) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', ...extra } });
const go = (to, cookies = []) => { const h = new Headers({ Location: to, 'Cache-Control': 'no-store' }); cookies.forEach((c) => h.append('Set-Cookie', c)); return new Response(null, { status: 303, headers: h }); };
const fresh = (env) => () => adminCookie(env, null, HOME);

// A test copy of the site (<branch>.novags-site.pages.dev) has no admin password, so nobody can sign in there. It opens the
// weather screen only: public weather, no saved places, and no database. Never true on novakgs.com or on any copy that has
// the password.
export const testCopy = (env, url) => !env.ADMIN_PASSWORD && /^[a-z0-9-]+\.novags-site\.pages\.dev$/.test(url.hostname);

const spot = (q) => {
  const lat = Number(q.get('lat')), lon = Number(q.get('lon'));
  if (!q.get('lat') || !q.get('lon') || !(lat > 24 && lat < 50 && lon > -125 && lon < -66)) return null;   // the forecast maps cover the lower 48
  return { lat: Math.round(lat * 1000) / 1000, lon: Math.round(lon * 1000) / 1000 };
};
const origin = (ctx) => new URL(ctx.request.url).origin;

const API = {
  'GET now': async (ctx, q) => {
    const here = spot(q);
    if (!here) return json({ error: 'That spot is outside the forecast maps, which cover the lower 48 states.' }, 400);
    return json(await keptNow(origin(ctx), ctx.waitUntil, here, q.get('fresh') === '1'));
  },
  // a few forecast hours at a time: each hour is 16 small downloads from NOAA
  'GET hours': async (ctx, q) => {
    const here = spot(q), run = q.get('run') || '', t = Number(q.get('t')), n = Math.min(2, Math.max(1, Number(q.get('n')) || 1));
    if (!here || !RUN_RE.test(run) || !Number.isInteger(t / HOUR) || Math.abs(t - Date.now()) > 48 * HOUR || t <= runTime(run) || Date.now() - runTime(run) > 12 * HOUR) return json({ error: 'Bad request.' }, 400);
    const hours = await Promise.all(Array.from({ length: n }, (x, i) => t + i * HOUR).map((h) => kept(origin(ctx), ctx.waitUntil, `hour/${run}/${h}/${here.lat},${here.lon}`, 5400, async () => { const body = await forecastHour(run, h, here); return { body, ok: !body.failed.length }; })));
    return json({ hours });
  },
  'GET find': async (ctx, q) => {
    const text = String(q.get('q') || '').trim().slice(0, 160);
    if (text.length < 3) return json({ error: 'Type an address, a town, or a latitude and longitude.' }, 400);
    const p = await findPlace(text);
    return p ? json({ place: p }) : json({ error: 'No match. Try adding the town and state.' }, 404);
  },
  'GET places': async (ctx) => json({ base: BASE, places: ctx.test ? [] : await listPlaces(ctx.env) }),
  'POST places': async (ctx) => {
    if (ctx.test) return json({ error: 'Places can’t be saved on this test copy.' }, 403);
    const b = await ctx.request.json().catch(() => null), r = await savePlace(ctx.env, b || {});
    return r.error ? json(r, 400) : json(r);
  },
  'DELETE places': async (ctx, q) => { if (ctx.test) return json({ error: 'Not on this test copy.' }, 403); await removePlace(ctx.env, q.get('id')); return json({ ok: true }); },
};

export async function onRequest(ctx) {
  const { request, env, params, waitUntil } = ctx, url = new URL(request.url), parts = [].concat(params.path || []), name = parts.join('/');
  if (url.pathname === '/ops') return Response.redirect(`${url.origin}/ops/${url.search}`, 301);
  // the app's own built files hold no data; the browser fetches some of them without the sign-in (manifest, icons)
  if (request.method === 'GET' && /\.(js|css|png|svg|webmanifest|woff2)$/.test(name)) return ctx.next();
  const test = testCopy(env, url), admin = test || await isAdmin(request, env);

  if (parts[0] === 'api') {
    if (!admin) return json({ error: 'Your sign-in ended.' }, 401);
    if (request.method !== 'GET' && request.headers.get('Origin') !== url.origin) return json({ error: 'Not allowed.' }, 403);
    const f = parts.length === 2 && API[`${request.method} ${parts[1]}`];
    if (!f) return json({ error: 'Not found.' }, 404);
    try { return await f({ request, env, waitUntil: (p) => ctx.waitUntil(p), test }, url.searchParams); }
    catch (e) { console.warn('ops api', parts[1], String((e && e.message) || e)); return json({ error: 'That didn’t work. Try again in a minute.' }, 502); }
  }
  if (!test) {
    if (name === '_passkey' || name === '_pk') return adminPasskeyRoute(request, env, name, admin, fresh(env), AT);
    if (name === '_pin') return adminPinRoute(request, env, admin, fresh(env), AT);
    if (name === '_signout') return go(HOME, [`nv_admin=; Path=${HOME}; Max-Age=0; HttpOnly; Secure; SameSite=Lax`]);
  }
  if (name !== '') return new Response('Not found.', { status: 404, headers: { 'Content-Type': 'text/plain', 'X-Robots-Tag': 'noindex' } });
  if (admin && request.method === 'GET') {
    const page = await env.ASSETS.fetch(new Request(`${url.origin}/ops/`)), h = new Headers(page.headers);
    h.set('Cache-Control', 'no-store'); h.set('X-Robots-Tag', 'noindex, nofollow'); h.set('X-Ops-App', '1'); h.set('Referrer-Policy', 'same-origin'); h.set('X-Frame-Options', 'DENY');
    if (!test) h.append('Set-Cookie', await adminCookie(env, request, HOME));
    const out = new Response(page.body, { status: page.status, headers: h });
    return test ? new HTMLRewriter().on('html', { element(el) { el.setAttribute('data-test', '1'); } }).transform(out) : withAdminOffer(env, request, out, AT);
  }
  if (request.method === 'GET' || request.method === 'HEAD') return signInPage(env, request);
  if (request.method !== 'POST') return json({ error: 'Not allowed.' }, 405);
  // password sign-in: the same password, lockout, and 24 hours as the admin page
  if (request.headers.get('Origin') && request.headers.get('Origin') !== url.origin) return new Response('Not allowed.', { status: 403 });
  const ip = request.headers.get('CF-Connecting-IP') || '';
  if (!env.ADMIN_PASSWORD) return signInPage(env, request, 'Sign-in isn&rsquo;t set up on this copy of the site.', 503);
  if (await lockedOut(env, ip)) return signInPage(env, request, 'Too many tries. Wait 15 minutes, then try again.', 429);
  let given = '';
  try { given = String((await request.formData()).get('password') || ''); } catch {}
  if (!given || !sameText(given, env.ADMIN_PASSWORD)) { ctx.waitUntil(noteFail(env, ip)); return signInPage(env, request, 'That password didn&rsquo;t match. Try again.', 401); }
  return go(HOME, [await adminCookie(env, null, HOME), ...(adminPkKnown(env, request) ? [] : [`nv_apk=; Path=${HOME}; Max-Age=0; HttpOnly; Secure; SameSite=Lax`])]);
}

function signInPage(env, request, err = '', status = 200) {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><meta name="robots" content="noindex, nofollow">
<title>Sign In | Novak|GS Ops</title><meta name="theme-color" content="#0a0d12"><link rel="manifest" href="/ops/manifest.webmanifest"><link rel="icon" href="/ops/icons/icon-192.png"><link rel="apple-touch-icon" href="/ops/icons/apple-touch-icon.png"><meta name="apple-mobile-web-app-title" content="Novak Ops">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Roboto:wght@400;500;600;700&display=swap"><link rel="stylesheet" href="/ops/ops.css"></head>
<body class="signin"><main><img src="/logo-dark.png" alt="Novak Geospatial Solutions™" width="220" height="102"><h1>Ops</h1>
${adminPkButton(env, request, AT)}
<form method="post" action="/ops/"><input type="text" name="username" value="Admin" autocomplete="username" hidden><label for="pw">Admin Password</label><input id="pw" name="password" type="password" autocomplete="current-password" required>
${err ? `<p class="err" role="alert">${err}</p>` : ''}<button type="submit">Sign In</button></form></main></body></html>`;
  return new Response(html, { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'same-origin', 'X-Frame-Options': 'DENY' } });
}
