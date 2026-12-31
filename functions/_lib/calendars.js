// Open times for the public deer, livestock, and pet calendars. Gregg changes them on the Calendars screen of the Ops app
// (functions/ops, ops/screens/calendars.js); functions/api/availability.js gives them to the public pages.
//   - Hours are one-hour blocks (Gregg, Dec 31 2026: "make the calendar only do it by the hour, not half-hours"). Each starts
//     at the standard hours below. ops_avail holds only the hours he has set himself, one row per
//     calendar, so the three can differ, and two changes at once can't undo each other.
//   - Before Dec 31 2026 the hours lived in the Power App's SharePoint list. The first request on the live site copies that
//     list's coming days here once (oldDays), and from then on the list isn't read again.
import { oldDays } from './old-calendar.js';

export const KINDS = ['deer', 'livestock', 'pet'];
export const DAYS = 7, SLOT = 60, FIRST = 8 * 60, LAST = 21 * 60;      // from 8:00 AM; the last hour ends at 10:00 PM
const TZ = 'America/Chicago', HOST = 'novakgs.com';
export const SLOTS = Array.from({ length: (LAST - FIRST) / SLOT + 1 }, (x, i) => FIRST + i * SLOT);

// Standard open hours [start, end), by weekday from Sunday
const DAY = [[480, 1020]], LATE = [[480, 1320]];
const STANDARD = [LATE, LATE, [[480, 1050], [1170, 1320]], DAY, DAY, DAY, DAY];      // Tuesday is off 5:30 to 7:30 PM, so 5, 6, and 7 PM are closed
export const weekday = (day) => new Date(`${day}T12:00:00Z`).getUTCDay();
export const standard = (day) => SLOTS.filter((m) => STANDARD[weekday(day)].some(([a, b]) => m >= a && m + SLOT <= b));

export function central(t = Date.now()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(t).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, min: Number(p.hour) * 60 + Number(p.minute) };
}
export const addDays = (day, n) => new Date(Date.parse(`${day}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
// Today, nothing before the end of the next full hour can be booked: at 3:19 PM, everything before 5:00 PM is closed.
export const cutoff = (min) => (Math.floor(min / 60) + 2) * 60;

let ready = false;
async function db(env) {
  const d = env.NOVAK_DB;
  if (!d) throw new Error('no database');
  if (!ready) {
    await d.batch([
      d.prepare('CREATE TABLE IF NOT EXISTS ops_avail (day TEXT NOT NULL, kind TEXT NOT NULL, slot INTEGER NOT NULL, open INTEGER NOT NULL, changed INTEGER, PRIMARY KEY (day, kind, slot))'),
      d.prepare('CREATE TABLE IF NOT EXISTS ops_avail_set (k TEXT PRIMARY KEY, v TEXT)'),
    ]);
    ready = true;
  }
  return d;
}

const WRITE = `INSERT INTO ops_avail (day, kind, slot, open, changed)
  SELECT json_extract(c.value, '$.day'), k.value, json_extract(c.value, '$.slot'), json_extract(c.value, '$.open'), ?2 FROM json_each(?1) AS c, json_each(c.value, '$.kinds') AS k WHERE true`;

// The coming week: [{ day, weekday, standard: [slots], open: { deer: [slots], livestock: [slots], pet: [slots] } }]
// host: a test copy of the site shares this database, so only the live site copies the old list over.
export async function week(env, host) {
  const d = await db(env), today = central().day, last = addDays(today, DAYS - 1), set = new Map(), key = (day, kind, slot) => `${day} ${kind} ${slot}`;
  if (!(await d.prepare("SELECT v FROM ops_avail_set WHERE k = 'copied'").first())) {
    const old = await oldDays(env, today), rows = [];      // the old list has half hours: an hour is open when both halves were
    for (const [day, open] of Object.entries(old)) for (const slot of SLOTS) rows.push({ day, slot, open: open.includes(slot) && open.includes(slot + 30) ? 1 : 0, kinds: KINDS });
    if (host === HOST) {
      await d.batch([d.prepare(`${WRITE} ON CONFLICT (day, kind, slot) DO NOTHING`).bind(JSON.stringify(rows), Date.now()), d.prepare("INSERT OR IGNORE INTO ops_avail_set (k, v) VALUES ('copied', ?)").bind(new Date().toISOString())]);
    } else for (const r of rows) for (const kind of KINDS) set.set(key(r.day, kind, r.slot), r.open);
  }
  for (const r of (await d.prepare('SELECT day, kind, slot, open FROM ops_avail WHERE day BETWEEN ? AND ?').bind(today, last).all()).results || []) set.set(key(r.day, r.kind, r.slot), r.open);
  return Array.from({ length: DAYS }, (x, i) => {
    const day = addDays(today, i), std = standard(day);
    return { day, weekday: weekday(day), standard: std, open: Object.fromEntries(KINDS.map((kind) => [kind, SLOTS.filter((m) => { const v = set.get(key(day, kind, m)); return v === undefined ? std.includes(m) : v === 1; })])) };
  });
}

// changes: [{ day, slot, open, kinds: ['deer', ...] }], all saved together or not at all
export async function change(env, host, changes) {
  const today = central().day, last = addDays(today, DAYS - 1);
  if (!Array.isArray(changes) || !changes.length || changes.length > DAYS * SLOTS.length * KINDS.length) return { error: 'Nothing to change.' };
  const rows = [];
  for (const c of changes) {
    const kinds = [...new Set(Array.isArray(c?.kinds) ? c.kinds : [])];
    if (!c || !SLOTS.includes(c.slot) || typeof c.open !== 'boolean' || !kinds.length || !kinds.every((k) => KINDS.includes(k)) || !/^\d{4}-\d{2}-\d{2}$/.test(c.day)) return { error: 'That time isn’t on the calendar.' };
    if (c.day >= today && c.day <= last) rows.push({ day: c.day, slot: c.slot, open: c.open ? 1 : 0, kinds });      // a day that ended while the app was open is skipped
  }
  await week(env, host);           // so the old list can't be copied over the top of a change later
  const d = await db(env);
  await d.batch([
    d.prepare(`${WRITE} ON CONFLICT (day, kind, slot) DO UPDATE SET open = excluded.open, changed = excluded.changed`).bind(JSON.stringify(rows), Date.now()),
    d.prepare('DELETE FROM ops_avail WHERE day < ?').bind(addDays(today, -30)),
  ]);
  return { ok: true };
}
