// The Ops app's own door (Gregg, Dec 30 2026: "i want it to be a fingerprint login so only i can access it").
// Only a passkey registered here opens /ops/ and its data. The site's admin password, admin PIN, and admin passkeys don't,
// and neither does being signed in to the admin pages: they have their own cookie and table, and this file reads neither.
//   - The very first device is set up with the admin password plus that device's fingerprint. Once one is registered, that
//     page is gone for good: another device can only be added from inside the app, right after a fingerprint sign-in.
//   - The last device can't be removed, so the first-device page never comes back on its own.
//   - Lost every device: raise ROUND below by one and publish. That drops every device and opens the first-device page
//     again (it still needs the admin password).
//   - Sign-ins are random tokens kept (hashed) in D1, so nothing here can be made up by someone who knows a password.
// A device decides how it checks its owner. The site can require that it did, but not that it used the fingerprint rather
// than the screen lock code the device offers as a fallback: passkeys don't tell a site which one was used.
import { b64u, unb64u, readClientData, checkNewKey, checkSignature, deviceName } from './passkeys.js';
import { sameText } from './pins.js';

const ROUND = 1;
export const HOST = 'novakgs.com';               // passkeys belong to one address, so the app lives at this one only
const COOKIE = 'nv_ops', PATH = '/ops/';
const HOURS = 12, RECENT = 10 * 60e3, MAX = 6, CHALLENGE = 5 * 60e3;
const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const sha = async (s) => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
const random = () => hex(crypto.getRandomValues(new Uint8Array(32)));
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const out = (body, status = 200, cookie = '') => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', ...(cookie ? { 'Set-Cookie': cookie } : {}) } });
const setCookie = (v, age) => `${COOKIE}=${v}; Path=${PATH}; Max-Age=${age}; HttpOnly; Secure; SameSite=Lax`;
export const clearCookie = setCookie('', 0);

// Every page of the app goes out with these. The Content-Security-Policy keeps the app out of GA4 (Gregg, Dec 30 2026: "I don't
// want it to"): Cloudflare adds Zaraz, which sends GA4 its page views, to every page of the site as it leaves, so it can't be
// removed here, only refused by the browser. Two parts of it matter:
//   - it allows files under /ops/ by path, never 'self', because Zaraz loads from this same address (/cdn-cgi/zaraz/);
//   - Zaraz writes its own pass (a nonce) into script-src, so script-src-elem, which it leaves alone, is what stops it.
// A new outside service (a map, a font) has to be added here before a screen can use it.
const OURS = `https://${HOST}${PATH}`;
export const PRIVATE_PAGE = {
  'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'same-origin', 'X-Frame-Options': 'DENY',
  'Content-Security-Policy': [
    "default-src 'none'", `script-src ${OURS} https://${HOST}/qr.js`, `script-src-elem ${OURS} https://${HOST}/qr.js`, "script-src-attr 'none'", `connect-src ${OURS}`, `worker-src ${OURS}`, `manifest-src ${OURS}`,
    `style-src ${OURS} https://fonts.googleapis.com 'unsafe-inline'`, 'font-src https://fonts.gstatic.com', `img-src ${OURS} https://${HOST}/logo-dark.png data:`,
    `form-action ${OURS}`, "base-uri 'none'", "frame-ancestors 'none'",
  ].join('; '),
};

let ready = false;
async function db(env) {
  const d = env.NOVAK_DB;
  if (!d) throw new Error('no database');
  if (!ready) {
    await d.batch([
      d.prepare('CREATE TABLE IF NOT EXISTS ops_devices (id INTEGER PRIMARY KEY, round INTEGER, cred TEXT UNIQUE, spki TEXT, alg INTEGER, count INTEGER DEFAULT 0, device TEXT, created INTEGER, last_used INTEGER)'),
      d.prepare('CREATE TABLE IF NOT EXISTS ops_sessions (token TEXT PRIMARY KEY, device INTEGER, made INTEGER, exp INTEGER)'),
      d.prepare('CREATE TABLE IF NOT EXISTS ops_challenges (token TEXT PRIMARY KEY, kind TEXT, exp INTEGER)'),
    ]);
    ready = true;
  }
  return d;
}
const devices = async (d) => (await d.prepare('SELECT * FROM ops_devices WHERE round = ? ORDER BY created').bind(ROUND).all()).results || [];

// who is asking: { device, made } for a sign-in made with a registered device, null for anyone else
export async function session(request, env) {
  const m = /(?:^|;\s*)nv_ops=([0-9a-f]{64})(?:;|$)/.exec(request.headers.get('Cookie') || '');
  if (!m) return null;
  const d = await db(env);
  return d.prepare('SELECT s.device, s.made FROM ops_sessions s JOIN ops_devices k ON k.id = s.device WHERE s.token = ? AND s.exp > ? AND k.round = ?')
    .bind(await sha(m[1]), Date.now(), ROUND).first();
}
async function startSession(d, device) {
  const t = random(), now = Date.now();
  await d.prepare('DELETE FROM ops_sessions WHERE exp < ?').bind(now).run();
  await d.prepare('INSERT INTO ops_sessions (token, device, made, exp) VALUES (?, ?, ?, ?)').bind(await sha(t), device, now, now + HOURS * 36e5).run();
  return setCookie(t, HOURS * 3600);
}
export async function signOut(request, env) {
  const m = /(?:^|;\s*)nv_ops=([0-9a-f]{64})/.exec(request.headers.get('Cookie') || '');
  if (m) await (await db(env)).prepare('DELETE FROM ops_sessions WHERE token = ?').bind(await sha(m[1])).run();
  return new Response(null, { status: 303, headers: { Location: PATH, 'Cache-Control': 'no-store', 'Set-Cookie': clearCookie } });
}

// a question for the device to sign, good once, for five minutes, and only for the step it was made for
async function newChallenge(d, kind) {
  const t = random(), now = Date.now();
  await d.prepare('DELETE FROM ops_challenges WHERE exp < ?').bind(now).run();
  await d.prepare('INSERT INTO ops_challenges (token, kind, exp) VALUES (?, ?, ?)').bind(await sha(t), kind, now + CHALLENGE).run();
  return b64u(enc.encode(t));
}
async function useChallenge(d, text, kind) {
  const r = await d.prepare('DELETE FROM ops_challenges WHERE token = ? AND kind = ? AND exp > ? RETURNING token').bind(await sha(text), kind, Date.now()).first();
  if (!r) throw new Error('challenge not ours, used, or expired');
}
const newKeyOptions = (challenge, have) => ({ challenge, rpId: HOST, name: 'Novak|GS Ops', have: have.map((k) => k.cred) });

// POST /ops/_pk: { step }. who: session(). limits: the site's shared count of wrong passwords.
export async function passkeyStep(request, env, who, limits) {
  if (request.method !== 'POST') return out({ error: 'Not allowed.' }, 405);
  if (request.headers.get('Origin') !== `https://${HOST}`) return out({ error: 'Not allowed.' }, 403);
  const q = await request.json().catch(() => null);
  if (!q || typeof q !== 'object') return out({ error: 'Something went wrong. Try again.' }, 400);
  const origin = `https://${HOST}`, d = await db(env), have = await devices(d), step = String(q.step || '');

  if (step === 'in-start') return out({ challenge: await newChallenge(d, 'in'), rpId: HOST, allow: have.map((k) => k.cred) });
  if (step === 'in') {
    try {
      await useChallenge(d, readClientData(unb64u(q.clientData), 'webauthn.get', origin), 'in');
      const key = have.find((k) => k.cred === q.id);
      if (!key) throw new Error('not a registered device');
      const count = await checkSignature(q, key, HOST);
      await d.prepare('UPDATE ops_devices SET count = ?, last_used = ? WHERE id = ?').bind(count, Date.now(), key.id).run();
      return out({ ok: true }, 200, await startSession(d, key.id));
    } catch (e) { console.warn('ops sign-in refused:', String((e && e.message) || e)); return out({ error: 'This device isn’t registered for the app, or the check didn’t finish. Try again.' }, 401); }
  }

  if (step === 'first-start') {
    if (have.length) return out({ error: 'A device is already registered. Sign in with it.' }, 403);
    if (!env.ADMIN_PASSWORD) return out({ error: 'Set-up isn’t available on this copy of the site.' }, 503);
    if (await limits.lockedOut()) return out({ error: 'Too many tries. Wait 15 minutes, then try again.' }, 429);
    if (!q.password || !sameText(String(q.password).slice(0, 300), env.ADMIN_PASSWORD)) { await limits.noteFail(); return out({ error: 'That password didn’t match. Try again.' }, 401); }
    return out(newKeyOptions(await newChallenge(d, 'first'), have));
  }
  if (step === 'add-start' || step === 'remove') {
    if (!who) return out({ error: 'Your sign-in ended.', again: true }, 401);
    if (Date.now() - who.made > RECENT) return out({ error: 'Sign in again first.', again: true }, 401);
    if (step === 'add-start') return have.length >= MAX ? out({ error: 'You have the most devices allowed. Remove one first.' }, 400) : out(newKeyOptions(await newChallenge(d, 'add'), have));
    const gone = await d.prepare('DELETE FROM ops_devices WHERE id = ? AND round = ? AND (SELECT COUNT(*) FROM ops_devices WHERE round = ?) > 1 RETURNING id').bind(Number(q.device) || 0, ROUND, ROUND).first();
    if (!gone) return out({ error: 'Your only device can’t be removed. Add another one first.' }, 400);
    await d.prepare('DELETE FROM ops_sessions WHERE device = ?').bind(gone.id).run();
    return out({ ok: true });
  }
  if (step === 'first' || step === 'add') {
    if (step === 'add' && !who) return out({ error: 'Your sign-in ended.', again: true }, 401);
    try {
      await useChallenge(d, readClientData(unb64u(q.clientData), 'webauthn.create', origin), step);
      const k = await checkNewKey(q, HOST);
      // the count is checked inside the insert, so two first devices at the same moment can't both get in
      const only = step === 'first' ? '= 0' : `BETWEEN 1 AND ${MAX - 1}`;
      const row = await d.prepare(`INSERT INTO ops_devices (round, cred, spki, alg, count, device, created) SELECT ?, ?, ?, ?, ?, ?, ? WHERE (SELECT COUNT(*) FROM ops_devices WHERE round = ?) ${only} RETURNING id`)
        .bind(ROUND, k.cred, k.spki, k.alg, k.count, deviceName(request.headers.get('User-Agent')), Date.now(), ROUND).first();
      if (!row) throw new Error('no room, or a first device is already registered');
      return out({ ok: true }, 200, step === 'first' ? await startSession(d, row.id) : '');
    } catch (e) { console.warn('ops device refused:', String((e && e.message) || e)); return out({ error: 'That didn’t save. Try again.' }, 400); }
  }
  return out({ error: 'Not found.' }, 404);
}

// ---------------------------------------------------------------------------------------------- pages
const FINGER = '<svg class="finger" viewBox="0 0 24 24" aria-hidden="true"><path d="M5.2 7.6A8.3 8.3 0 0 1 12 4a8.3 8.3 0 0 1 6.8 3.6M4 13.2V12a8 8 0 0 1 16 0c0 2 .1 3.700-.5 5.500M7 17.500c.4-1.500.5-3 .5-5.500a4.500 4.500 0 0 1 9 0c0 2.900-.1 5.200-1 7.500M9.300 20c1-2 1.200-4.600 1.200-8a1.500 1.500 0 0 1 3 0c0 3.500-.2 6-1.200 8.500"/></svg>';
function shell(title, body, status = 200) {
  return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><meta name="robots" content="noindex, nofollow">
<title>${title} | Novak|GS Ops</title><meta name="theme-color" content="#0a0d12"><link rel="manifest" href="/ops/manifest.webmanifest"><link rel="icon" href="/ops/icons/icon-192.png"><link rel="apple-touch-icon" href="/ops/icons/apple-touch-icon.png"><meta name="apple-mobile-web-app-title" content="Novak Ops">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Roboto:wght@400;500;600;700&display=swap"><link rel="stylesheet" href="/ops/ops.css"></head>
<body class="signin"><main><img src="/logo-dark.png" alt="Novak Geospatial Solutions™" width="220" height="102">${body}
<p class="err" id="err" role="alert" hidden></p></main><script type="module" src="/ops/signin.js"></script></body></html>`,
  { status, headers: { 'Content-Type': 'text/html; charset=utf-8', ...PRIVATE_PAGE } });
}
export async function doorPage(env, next = '') {
  const have = (await devices(await db(env))).length;
  if (have) return shell('Sign In', `<h1>Ops</h1><button type="button" class="big" data-step="in"${next ? ` data-next="${next}"` : ''}>${FINGER}Sign In with Fingerprint</button><button type="button" class="line" id="install" hidden>Install This App</button><p class="help" id="install-how" role="status" hidden></p>`);
  return shell('Set Up', `<h1>Set Up Your First Device</h1>
<p>This happens once. After it, only your registered devices can open the app, and this page is gone.</p>
<form id="first"><input type="text" name="username" value="Admin" autocomplete="username" hidden><label for="pw">Admin Password</label><input id="pw" name="password" type="password" autocomplete="current-password" required><button type="submit" class="big">${FINGER}Register My Fingerprint</button></form>`);
}
export async function devicesPage(env, who) {
  if (Date.now() - who.made > RECENT) return doorPage(env, '/ops/_devices');
  const day = (t) => new Date(t).toLocaleDateString('en-US', { timeZone: 'America/Chicago', month: 'short', day: 'numeric', year: 'numeric' });
  const have = await devices(await db(env)), here = who.device;
  return shell('My Devices', `<h1>My Devices</h1><ul class="devices">${have.map((k) => `<li><span>${esc(k.device)}${k.id === here ? ' (Signed In)' : ''}<small>Added ${day(k.created)}${k.last_used ? `, last used ${day(k.last_used)}` : ''}</small></span>${have.length > 1 ? `<button type="button" class="line" data-remove="${k.id}" aria-label="Remove ${esc(k.device)}">Remove</button>` : ''}</li>`).join('')}</ul>
<button type="button" class="big" data-step="add">${FINGER}Add This Device</button><p class="help"><a href="/ops/">&larr; Back to the App</a></p>`);
}
