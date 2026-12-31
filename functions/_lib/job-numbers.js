// Job numbers (YY-NNN) for New Job. This is the only place a new number comes from once it is turned on: the Ops app asks here
// when Gregg taps New Job on his phone, and New-Job.ps1 on his PC asks here too (functions/api/job-numbers.js).
//   - One INSERT picks the number and saves it, so two requests at once can't get the same one. A repeat of the same request
//     (a double tap, or a retry after a lost connection) carries the same key and gets the same number back.
//   - It starts above every number the PC has seen: its counter, job folders, SharePoint, and the jobs list. The PC sends
//     them when this is turned on and again with every request, so a folder made by hand still counts.
//   - Every year from 2027 starts at 001 (Gregg, Dec 31 2026: "Start at 27-001"). In 2026 the PC's JobStart setting still counts.
// The PC still makes the folders. A job from the phone waits here until the helper on the PC picks it up.
export const TYPES = [[1, 'Mapping'], [2, 'Volumetrics'], [3, 'Cut/Fill Analysis'], [4, 'Construction Progress'], [5, 'Thermal Inspection'], [6, 'Thermal Recovery'], [7, 'Land Intel'], [8, 'Farm Productivity Panel'], [9, 'Real Estate'], [10, '360 Panorama(s)']];
const DATED = [2, 3, 4];                    // the types New-Job.ps1 asks a first flight date for
const FLOOR = 220, TOP = 999;               // JobStart minus one when the PC hasn't sent its setting
const TRIES = 3, WAIT = 5 * 60e3, STUCK = 15 * 60e3;
const NUM = /^(\d{2})-(\d{3})(?=_|$)/;
const COLS = 'number, kind, client, site, flight, state, folder, note, made, changed';

let ready = false;
async function db(env) {
  const d = env.NOVAK_DB;
  if (!d) throw new Error('no database');
  if (!ready) {
    // state: used (already on the PC), pc (New-Job.ps1 has it), waiting, making, made, stopped (needs a look)
    await d.batch([
      d.prepare('CREATE TABLE IF NOT EXISTS ops_jobs (number TEXT PRIMARY KEY, yr INTEGER NOT NULL, seq INTEGER NOT NULL, kind INTEGER, client TEXT, site TEXT, flight TEXT, state TEXT NOT NULL, folder TEXT, note TEXT, tries INTEGER DEFAULT 0, ask TEXT UNIQUE, made INTEGER, changed INTEGER)'),
      d.prepare('CREATE TABLE IF NOT EXISTS ops_job_set (k TEXT PRIMARY KEY, v TEXT)'),
    ]);
    ready = true;
  }
  return d;
}
async function settings(d) {
  const s = Object.fromEntries(((await d.prepare('SELECT k, v FROM ops_job_set').all()).results || []).map((r) => [r.k, r.v]));
  return { on: s.on === '1', floor: thisYear() >= 27 ? 0 : Number.isInteger(Number(s.floor)) && s.floor ? Number(s.floor) : FLOOR, seen: Number(s.seen) || 0 };
}
const put = (d, k, v) => d.prepare('INSERT INTO ops_job_set (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v').bind(k, String(v));
export const thisYear = (t = Date.now()) => Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', year: '2-digit' }).format(t));
const nextSeq = async (d, floor, yr = thisYear()) => Math.max(floor, (await d.prepare('SELECT MAX(seq) AS n FROM ops_jobs WHERE yr = ?').bind(yr).first())?.n || 0) + 1;
const code = (yr, seq) => `${String(yr).padStart(2, '0')}-${String(seq).padStart(3, '0')}`;

// Names become part of a folder name: YY-NNN_Client_Site
const name = (s, max) => String(s ?? '').replace(/[<>:"/\\|?*\u0000-\u001f\u007f]/g, ' ').replace(/_/g, '-').replace(/\s+/g, ' ').trim().replace(/^[-. ]+|[. ]+$/g, '').slice(0, max).trim();
export function readJob(b) {
  const kind = Number(b.kind), client = name(b.client, 60), site = name(b.site, 80), flight = DATED.includes(kind) ? String(b.flight || '') : '';
  if (!TYPES.some(([n]) => n === kind)) return { error: 'Pick a job type.' };
  if (!client) return { error: 'Enter a client.' };
  if (!site) return { error: 'Enter a site.' };
  if (flight && (!/^20\d\d-\d\d-\d\d$/.test(flight) || new Date(`${flight}T00:00:00Z`).toISOString().slice(0, 10) !== flight)) return { error: 'That flight date isn’t a real date.' };
  return { kind, client, site, flight };
}

// state: 'waiting' for a phone job, 'pc' for one New-Job.ps1 is making itself
async function take(d, floor, job, ask, state) {
  const yr = thisYear(), now = Date.now();
  const row = await d.prepare(`INSERT INTO ops_jobs (number, yr, seq, kind, client, site, flight, state, ask, made, changed)
    SELECT printf('%02d-%03d', ?1, n), ?1, n, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?8 FROM (SELECT MAX(?9, COALESCE((SELECT MAX(seq) FROM ops_jobs WHERE yr = ?1), 0)) + 1 AS n) WHERE n <= ${TOP}
    ON CONFLICT(ask) DO NOTHING RETURNING ${COLS}`).bind(yr, job.kind, job.client, job.site, job.flight, state, ask, now, floor).first();
  return row || d.prepare(`SELECT ${COLS} FROM ops_jobs WHERE ask = ?`).bind(ask).first();
}
const okAsk = (s) => /^[A-Za-z0-9-]{16,64}$/.test(String(s || ''));

// Every number already on the PC. Only adds: a number is never freed or changed here.
async function noteSeen(d, list, jobStart) {
  const now = Date.now(), have = new Set(((await d.prepare('SELECT number FROM ops_jobs').all()).results || []).map((r) => r.number)), add = [];
  for (const raw of (Array.isArray(list) ? list : []).slice(0, 2000)) {
    const text = String(raw).slice(0, 255), m = NUM.exec(text);
    if (!m || have.has(`${m[1]}-${m[2]}`)) continue;
    have.add(`${m[1]}-${m[2]}`);
    const [client = '', ...rest] = text.slice(7).split('_'), words = (s) => name(s.replace(/-+/g, ' '), 120);
    add.push(d.prepare("INSERT OR IGNORE INTO ops_jobs (number, yr, seq, client, site, state, folder, made, changed) VALUES (?, ?, ?, ?, ?, 'used', ?, ?, ?)").bind(`${m[1]}-${m[2]}`, Number(m[1]), Number(m[2]), words(client), words(rest.join(' ')), text.length > 6 ? text : '', now, now));
  }
  const js = Number(jobStart);
  if (Number.isInteger(js) && js >= 1 && js <= TOP) add.push(put(d, 'floor', js - 1));
  for (let i = 0; i < add.length; i += 50) await d.batch(add.slice(i, i + 50));
  return add.length;
}

// ---------------------------------------------------------------- the app
export async function board(env) {
  const d = await db(env), s = await settings(d), yr = thisYear(), n = await nextSeq(d, s.floor, yr);
  const jobs = s.on ? (await d.prepare(`SELECT ${COLS} FROM ops_jobs ORDER BY yr DESC, seq DESC LIMIT 12`).all()).results || [] : [];
  return { on: s.on, next: n <= TOP ? code(yr, n) : '', pc: s.seen, types: TYPES, dated: DATED, jobs };
}
export async function phoneJob(env, b) {
  const d = await db(env), s = await settings(d);
  if (!s.on) return { error: 'New Job isn’t turned on yet.' };
  const job = readJob(b);
  if (job.error) return job;
  if (!okAsk(b.ask)) return { error: 'Reload the app and try again.' };
  const row = await take(d, s.floor, job, b.ask, 'waiting');
  return row ? { job: row } : { error: 'There are no numbers left this year.' };
}
export async function tryAgain(env, number) {
  const r = await (await db(env)).prepare("UPDATE ops_jobs SET state = 'waiting', tries = 0, note = '', changed = 0 WHERE number = ? AND state = 'stopped' RETURNING number").bind(String(number || '')).first();
  return r ? { ok: true } : { error: 'That job isn’t stopped.' };
}

// ---------------------------------------------------------------- the PC
export async function pc(env, b) {
  const d = await db(env), act = String(b.action || ''), num = String(b.number || ''), now = Date.now();
  if (act === 'status') { const s = await settings(d); return { on: s.on, next: code(thisYear(), await nextSeq(d, s.floor)), waiting: (await d.prepare("SELECT COUNT(*) AS n FROM ops_jobs WHERE state IN ('waiting', 'making', 'stopped')").first()).n }; }
  if (act === 'start') {   // before it is turned on, and any time after
    const added = await noteSeen(d, b.seen, b.jobStart), s = await settings(d);
    return { on: s.on, added, next: code(thisYear(), await nextSeq(d, s.floor)) };
  }
  if (act === 'on') {
    if (!(await d.prepare('SELECT 1 AS x FROM ops_jobs LIMIT 1').first())) return { error: 'Send the numbers in use first.', status: 409 };
    await put(d, 'on', 1).run(); return { on: true };
  }
  if (act === 'off') {
    const w = await d.prepare("SELECT number FROM ops_jobs WHERE state IN ('waiting', 'making', 'stopped') ORDER BY made LIMIT 1").first();
    if (w) return { error: `${w.number} is still waiting for its folder.`, status: 409 };
    await put(d, 'on', 0).run(); return { on: false };
  }
  if (act === 'take') {    // New-Job.ps1 run at the PC, or by another tool there
    const s = await settings(d);
    if (!s.on) return { on: false };          // the script then numbers the job the way it did before
    const job = readJob(b);
    if (job.error) return { error: job.error, status: 400 };
    if (!okAsk(b.ask)) return { error: 'Bad request key.', status: 400 };
    await noteSeen(d, b.seen, b.jobStart);
    const row = await take(d, (await settings(d)).floor, job, b.ask, 'pc');
    return row ? { on: true, number: row.number } : { error: 'There are no numbers left this year.', status: 409 };
  }
  if (act === 'work') {    // the helper, about once a minute: one job to make, or nothing
    const s = await settings(d);
    if (now - s.seen > 50e3) await put(d, 'seen', now).run();
    if (Array.isArray(b.seen)) await noteSeen(d, b.seen, b.jobStart);
    if (!s.on) return { on: false, job: null };
    const job = await d.prepare(`UPDATE ops_jobs SET state = 'making', tries = tries + 1, changed = ?1 WHERE number = (SELECT number FROM ops_jobs
      WHERE (state = 'waiting' AND (tries = 0 OR changed < ?1 - ${WAIT})) OR (state = 'making' AND changed < ?1 - ${STUCK}) ORDER BY made LIMIT 1) RETURNING number, kind, client, site, flight`).bind(now).first();
    return { on: true, job: job || null };
  }
  if (act === 'made') {
    const r = await d.prepare("UPDATE ops_jobs SET state = 'made', folder = ?, note = '', changed = ? WHERE number = ? AND state <> 'used' RETURNING number").bind(String(b.folder || '').slice(0, 255), now, num).first();
    return r ? { ok: true } : { error: 'No such job.', status: 404 };
  }
  if (act === 'failed') {
    const r = await d.prepare(`UPDATE ops_jobs SET state = CASE WHEN tries >= ${TRIES} THEN 'stopped' ELSE 'waiting' END, note = ?, changed = ? WHERE number = ? AND state = 'making' RETURNING state`).bind(String(b.note || '').replace(/\s+/g, ' ').trim().slice(0, 200), now, num).first();
    return r ? { ok: true, state: r.state } : { error: 'No such job.', status: 404 };
  }
  return { error: 'Unknown action.', status: 400 };
}
