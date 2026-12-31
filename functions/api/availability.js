// Cloudflare Pages Function: GET /api/availability?for=deer|livestock|pet
// Public, read-only open times for the next 7 days, in 30-minute slots, for the calendars on the recovery pages.
//   -> { ok, tz, today, firstSlot, lastSlot, slotMinutes, updated, weather, days: [{ date, weekday, open: [480, 510, ...], hold, custom }] }
// Without ?for= a time is open when any of the three calendars has it open: the quote page's quick-call calendar.
//
// The hours come from functions/_lib/calendars.js, changed in the Ops app. If they can't be read this answers with an error
// and the pages say to call or text, so a time he has closed never shows as open.
//
// Weather hold: when a reading is past a Go/No-Go limit in Cross Plains right now, open slots in the next 60 minutes become
// "hold". It is the same check and limits the Ops app shows. The Power App's weather row is the fallback.
import { baseHold } from '../_lib/ops-weather.js';
import { oldWeather } from '../_lib/old-calendar.js';
import { KINDS, SLOT, FIRST, LAST, SLOTS, central, cutoff, week } from '../_lib/calendars.js';

const KEEP = 5;          // seconds one answer is shared between visitors; the pages ask again every 15 seconds
const HOLD = 60;         // minutes ahead that a weather hold covers

const json = (body, status, cache) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': cache, 'access-control-allow-origin': '*' } });
const quiet = (what, p) => p.catch((e) => { console.error(what, String((e && e.message) || e)); return null; });

async function weather(env, origin, waitUntil) {
  const slow = new Promise((ok) => setTimeout(() => ok(null), 6000));
  return await quiet('app weather check failed:', Promise.race([baseHold(origin, waitUntil), slow])) || quiet('old weather row failed:', oldWeather(env));
}

export async function onRequestGet({ request, env, waitUntil }) {
  const url = new URL(request.url), kind = url.searchParams.get('for') || '', kinds = kind ? [kind] : KINDS;
  if (!kinds.every((k) => KINDS.includes(k))) return json({ ok: false, error: 'Unknown calendar.' }, 400, 'no-store');
  const cache = caches.default, key = new Request(`${url.origin}/api/availability?v=6&for=${kind}`), hit = await cache.match(key);
  if (hit) return hit;

  const [days, w] = await Promise.all([quiet('calendar read failed:', week(env, url.hostname)), weather(env, url.origin, (p) => waitUntil(p))]);
  if (!days) return json({ ok: false, error: 'The calendar can’t be read right now.' }, 503, 'no-store');
  const now = central(), held = !!(w && w.nogo.length), soon = (m) => m + SLOT > now.min && m < now.min + HOLD;
  const out = days.map((d) => {
    const today = d.day === now.day, open = SLOTS.filter((m) => kinds.some((k) => d.open[k].includes(m)));
    return { date: d.day, weekday: d.weekday, open: open.filter((m) => !today || m >= cutoff(now.min)), hold: today && held ? open.filter(soon) : [], custom: open.join() !== d.standard.join() };
  });
  const res = json({ ok: true, for: kind || 'any', tz: 'America/Chicago', today: now.day, firstSlot: FIRST, lastSlot: LAST, slotMinutes: SLOT, updated: new Date().toISOString(),
    weather: held ? { hold: true, updatedAt: w.updatedAt, reasons: w.nogo } : { hold: false }, days: out }, 200, `public, max-age=${KEEP}`);
  waitUntil(cache.put(key, res.clone()));
  return res;
}
