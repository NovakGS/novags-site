// Novak|GS Ops: Gregg's own internal app (Dec 30 2026: "make a new internal-use Novak app, outside of Power Apps. starting
// with the Go/No-Go Flight Conditions", "keep it out of M365 logins"). It is separate from the clients' app at /app/.
//   /ops/            the app (ops/index.html), only for a device whose fingerprint is registered (functions/_lib/ops-auth.js)
//   /ops/api/...     its data, behind the same check. Weather comes from functions/_lib/ops-weather.js; saved places are in D1.
// Nothing here calls Microsoft 365, apart from copying the Power App's calendar days over once (functions/_lib/calendars.js)
// and putting a tracked link in an Outlook draft (functions/_lib/tracked-links.js). Later screens (jobs, time, pre-flight ...) get their own file under ops/screens/ and
// their own routes in API below, with their data in D1 tables that start with ops_, and files in R2.
import { adminCookie, lockedOut, noteFail } from '../clients/[[path]].js';
import { HOST, PRIVATE_PAGE, session, passkeyStep, signOut, doorPage, devicesPage } from '../_lib/ops-auth.js';
import { BASE, RUN_RE, baseHold, forecastHour, kept, keptNow, runTime } from '../_lib/ops-weather.js';
import { board, phoneJob, tryAgain } from '../_lib/job-numbers.js';
import { SLOT, SLOTS, central, change, cutoff, week } from '../_lib/calendars.js';
import { linkBoard, linkStep } from '../_lib/tracked-links.js';
import { findPlace, listPlaces, savePlace, removePlace } from '../_lib/ops-places.js';

const HOUR = 36e5;
const json = (body, status = 200, extra = {}) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', ...extra } });

const spot = (q) => {
  const lat = Number(q.get('lat')), lon = Number(q.get('lon'));
  if (!q.get('lat') || !q.get('lon') || !(lat > 24 && lat < 50 && lon > -125 && lon < -66)) return null;   // the forecast maps cover the lower 48
  return { lat: Math.round(lat * 1000) / 1000, lon: Math.round(lon * 1000) / 1000 };
};
const origin = (ctx) => new URL(ctx.request.url).origin;

async function calendars(ctx) {
  const days = await week(ctx.env, HOST), now = central();
  return { slots: SLOTS, step: SLOT, today: now.day, from: cutoff(now.min), days };
}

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
  'GET places': async (ctx) => json({ base: BASE, places: await listPlaces(ctx.env) }),
  'POST places': async (ctx) => {
    const b = await ctx.request.json().catch(() => null), r = await savePlace(ctx.env, b || {});
    return r.error ? json(r, 400) : json(r);
  },
  'GET jobs': async (ctx) => json(await board(ctx.env)),
  'POST jobs': async (ctx) => {
    const b = await ctx.request.json().catch(() => null) || {}, r = b.again ? await tryAgain(ctx.env, b.again) : await phoneJob(ctx.env, b);
    return json(r, r.error ? 400 : 200);
  },
  'GET calendars': async (ctx) => json(await calendars(ctx)),
  'POST calendars': async (ctx) => {
    const b = await ctx.request.json().catch(() => null) || {}, r = await change(ctx.env, HOST, b.changes);
    return r.error ? json(r, 400) : json(await calendars(ctx));
  },
  'GET links': async (ctx) => json(await linkBoard(ctx.env)),
  'POST links': async (ctx) => {
    const b = await ctx.request.json().catch(() => null) || {}, r = await linkStep(ctx.env, b);
    return r.error ? json(r, 400) : json(b.step === 'draft' ? r : { ...r, board: await linkBoard(ctx.env) });
  },
  'GET hold': async (ctx) => json({ nogo: ((await baseHold(origin(ctx), ctx.waitUntil)) || { nogo: [] }).nogo }),
  'DELETE places': async (ctx, q) => { await removePlace(ctx.env, q.get('id')); return json({ ok: true }); },
};

export async function onRequest(ctx) {
  const { request, env, params } = ctx, url = new URL(request.url), parts = [].concat(params.path || []), name = parts.join('/'), get = request.method === 'GET';
  // one address only: a passkey belongs to it, and the test copies of the site share its database
  if (url.hostname !== HOST) return get && url.hostname === `www.${HOST}` ? Response.redirect(`https://${HOST}/ops/`, 302) : new Response('This app isn’t on this copy of the site.', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'X-Robots-Tag': 'noindex' } });
  if (url.pathname === '/ops') return Response.redirect(`${url.origin}/ops/${url.search}`, 301);
  // the app's own built files hold no data; the browser fetches some of them without the sign-in (manifest, icons)
  if (get && /\.(js|css|png|svg|webmanifest|woff2)$/.test(name)) {
    const r = await ctx.next(), h = new Headers(r.headers);
    h.set('Cache-Control', 'no-cache');      // always check for a newer file
    return new Response(r.body, { status: r.status, statusText: r.statusText, headers: h });
  }
  let who = null;
  try { who = await session(request, env); }
  catch (e) { console.warn('ops door', String((e && e.message) || e)); return json({ error: 'The app can’t check your sign-in right now. Try again in a minute.' }, 503); }

  if (parts[0] === 'api') {
    if (!who) return json({ error: 'Your sign-in ended.' }, 401);
    if (!get && request.headers.get('Origin') !== url.origin) return json({ error: 'Not allowed.' }, 403);
    const f = parts.length === 2 && API[`${request.method} ${parts[1]}`];
    if (!f) return json({ error: 'Not found.' }, 404);
    try { return await f({ request, env, waitUntil: (p) => ctx.waitUntil(p) }, url.searchParams); }
    catch (e) { console.warn('ops api', parts[1], String((e && e.message) || e)); return json({ error: 'That didn’t work. Try again in a minute.' }, 502); }
  }
  if (name === '_pk') {
    const ip = request.headers.get('CF-Connecting-IP') || '';
    return passkeyStep(request, env, who, { lockedOut: () => lockedOut(env, ip), noteFail: () => noteFail(env, ip) });
  }
  if (!get) return json({ error: 'Not allowed.' }, 405);
  if (name === '_signout') return signOut(request, env);
  // his admin page, without typing the password again: a fingerprint sign-in here is good for the same day-long admin sign-in
  if (name === '_admin') return who ? new Response(null, { status: 303, headers: { Location: '/clients/admin/', 'Cache-Control': 'no-store', 'Set-Cookie': await adminCookie(env) } }) : doorPage(env, '/ops/_admin');
  if (name === '_devices') return who ? devicesPage(env, who) : doorPage(env, '/ops/_devices');
  if (name !== '') return new Response('Not found.', { status: 404, headers: { 'Content-Type': 'text/plain', 'X-Robots-Tag': 'noindex' } });
  if (!who) return doorPage(env);
  const page = await env.ASSETS.fetch(new Request(`${url.origin}/ops/`)), h = new Headers(page.headers);
  for (const [k, v] of Object.entries(PRIVATE_PAGE)) h.set(k, v);
  h.set('X-Ops-App', '1');
  return new Response(page.body, { status: page.status, headers: h });
}
