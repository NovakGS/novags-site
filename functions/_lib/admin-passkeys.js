// Face ID / fingerprint for Gregg's own admin login (Dec 17 2026). Same checks as the agents' (functions/_lib/passkeys.js),
// same pop-up and pages (functions/_lib/agents.js), kept in their own table (admin_passkeys) with their own cookie.
//   - A passkey can only be added by someone already signed in as admin. The admin password always keeps working.
//   - Every row is signed with a key made from ADMIN_PASSWORD: changing the password turns every admin passkey off, and a
//     row written straight into the database by anything else is ignored.
//   - A sign-in gives the same 24-hour admin cookie as the password does.
import { b64u, unb64u, readClientData, checkNewKey, checkSignature, deviceName } from './passkeys.js';
import { PK_JS, PK_OFFER, PK_WORDS, passkeyPage } from './agents.js';
import { PIN_TRIES, PIN_MAX, newPin, devOf, hashPin, pinProblem, pinCookie, clearPinCookie, readPinCookie, pinLoginBox, pinSection, sameText } from './pins.js';

const COOKIE = 'nv_apk';           // this browser: the passkey's id once used here, 1 = has one, 0 = chose Not Now
// Where the sign-in lives. The admin page is the default; the Ops app (functions/ops, Dec 30 2026) passes its own, so its
// cookies and pages stay under /ops/. The devices, PINs, and checks are the same ones for both.
const HERE = { base: '/clients/admin/', path: '/clients/', login: '/clients/', home: 'Admin' };
const MIN = 5, MAX = 10;
const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const WORDS = { ...PK_WORDS, kicker: 'Admin Sign-In', title: 'Skip the Password Next Time?', other: 'the password', home: 'Admin', color: '#e8711a', ink: '#12161c', tour: false };
const PIN_COOKIE = 'nv_apin';      // this browser's admin PIN secret (functions/_lib/pins.js)

const read = (request) => {
  const m = /(?:^|;\s*)nv_apk=([A-Za-z0-9_-]+)/.exec(request.headers.get('Cookie') || '');
  return m ? m[1] : '';
};
const setCookie = (v, at = HERE) => `${COOKIE}=${v}; Path=${at.path}; Max-Age=${(v ? 395 : 90) * 86400}; HttpOnly; Secure; SameSite=Lax`;
const clearPk = (at) => `${COOKIE}=; Path=${at.path}; Max-Age=0; HttpOnly; Secure; SameSite=Lax`;
export const clearAdminPk = clearPk(HERE);
const known = (request) => { const v = read(request); return v && v !== '0' ? v : ''; };
const on = (env) => !!(env.ADMIN_PASSWORD && env.NOVAK_DB);

async function mac(env, msg) {
  const raw = await crypto.subtle.digest('SHA-256', enc.encode('novak-admin-passkeys-v1:' + env.ADMIN_PASSWORD));
  const k = await crypto.subtle.importKey('raw', raw, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', k, enc.encode(msg)));
}
function same(a, b) {
  if (typeof a !== 'string' || a.length !== b.length) return false;
  let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
let ready = false;
async function db(env) {
  const d = env.NOVAK_DB;
  if (!ready) {
    await d.batch([
      d.prepare(`CREATE TABLE IF NOT EXISTS admin_passkeys (id INTEGER PRIMARY KEY, cred TEXT UNIQUE, spki TEXT, alg INTEGER, mac TEXT,
        count INTEGER DEFAULT 0, device TEXT, created INTEGER, last_used INTEGER)`),
      d.prepare('CREATE TABLE IF NOT EXISTS admin_pkused (sig TEXT PRIMARY KEY, exp INTEGER)'),
      // 6-digit PINs (Dec 22 2026): dev is the hash of the browser's cookie secret, mac ties the row to ADMIN_PASSWORD
      d.prepare(`CREATE TABLE IF NOT EXISTS admin_pins (id INTEGER PRIMARY KEY, dev TEXT UNIQUE, salt TEXT, hash TEXT, iter INTEGER,
        fails INTEGER DEFAULT 0, mac TEXT, device TEXT, created INTEGER, last_used INTEGER)`),
    ]);
    ready = true;
  }
  return d;
}
const rowMac = (env, k) => mac(env, `key|${k.cred}|${k.spki}|${k.alg}`);
async function listKeys(env, d) {
  const rows = (await d.prepare('SELECT * FROM admin_passkeys ORDER BY created').all()).results || [];
  const ok = await Promise.all(rows.map(async (k) => same(k.mac, await rowMac(env, k))));
  return rows.filter((k, i) => ok[i]);
}
async function newChallenge(env, kind) {
  const v = `${kind}.${Date.now() + MIN * 60e3}.${hex(crypto.getRandomValues(new Uint8Array(16)))}`;
  return b64u(enc.encode(`${v}.${await mac(env, 'challenge|' + v)}`));
}
async function useChallenge(env, d, text, kind) {
  const at = text.lastIndexOf('.'), v = text.slice(0, at), sig = text.slice(at + 1), [k, exp] = v.split('.');
  if (!same(sig, await mac(env, 'challenge|' + v))) throw new Error('not our challenge');
  if (k !== kind || !(Number(exp) > Date.now())) throw new Error('challenge expired');
  await d.prepare('DELETE FROM admin_pkused WHERE exp < ?').bind(Date.now()).run();
  await d.prepare('INSERT INTO admin_pkused (sig, exp) VALUES (?, ?)').bind(sig, Number(exp)).run();   // fails if used before
}

// The Face ID button above the password box on /clients/, only in a browser where it is already set up. Since Dec 22 a
// browser with a PIN gets the PIN box first (functions/_lib/pins.js); ?pin= carries a message back from a wrong PIN.
const PIN_SAY = {
  gone: 'The PIN on this browser isn&rsquo;t set up anymore. Sign in with the password.',
  off: `That was ${PIN_TRIES} wrong tries, so the PIN on this browser was turned off. Sign in with the password, then set a new PIN.`,
  digits: 'Enter your 6-digit PIN.',
};
export function adminPkButton(env, request, at = HERE) {
  if (!on(env)) return '';
  const pk = !!known(request), pin = !!readPinCookie(request, PIN_COOKIE);
  const q = new URL(request.url).searchParams, m = q.get('pin') || '';
  const left = Math.max(0, Math.min(PIN_TRIES, Number(q.get('left')) || 0));
  const say = m === 'wrong' ? `That PIN didn&rsquo;t match. ${left} ${left === 1 ? 'try' : 'tries'} left before it turns off.` : PIN_SAY[m] || '';
  return (pin ? pinLoginBox(`${at.base}_pin`, say, pk ? '' : 'or enter a password') : say ? `<p class="err" role="alert">${say}</p>` : '')
    + (pk ? `<div data-pk hidden>
  <button type="button" data-pk-in style="width:100%"${pin ? ' class="line"' : ''}>Sign In with Face ID or Fingerprint</button>
  <p class="err" data-pk-err role="alert" style="margin-top:10px" hidden></p>
  <p class="help" style="text-align:center;margin-top:14px">or enter a password</p></div>${PK_JS(at.base, WORDS)}` : '');
}
// does /clients/ show the Face ID button in this browser? (a password sign-in otherwise asks about Face ID again)
export const adminPkKnown = (env, request) => on(env) && !!known(request);

// The pop-up on the admin pages, until this browser has a passkey or a PIN, or Not Now was chosen since the last sign-in
export function withAdminOffer(env, request, response, at = HERE) {
  if (!on(env) || request.method !== 'GET' || read(request) || readPinCookie(request, PIN_COOKIE) || response.status !== 200
    || !(response.headers.get('Content-Type') || '').includes('text/html')) return response;
  return new HTMLRewriter().on('body', { element(el) { el.append(PK_OFFER(at.base, { ...WORDS, home: at.home }, true), { html: true }); } }).transform(response);
}

// /clients/admin/_passkey (the list of devices) and /clients/admin/_pk (setup and sign-in). admin: already signed in.
export async function adminPasskeyRoute(request, env, name, admin, freshCookie, at = HERE) {
  const BASE = at.base, words = { ...WORDS, home: at.home };
  const url = new URL(request.url), { origin, hostname } = url;
  const go = (to, cookies = []) => {
    const h = new Headers({ Location: to, 'Cache-Control': 'no-store' });
    cookies.forEach((c) => h.append('Set-Cookie', c));
    return new Response(null, { status: 303, headers: h });
  };
  const out = (body, status = 200, cookies = []) => {
    const h = new Headers({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' });
    cookies.forEach((c) => h.append('Set-Cookie', c));
    return new Response(JSON.stringify(body), { status, headers: h });
  };
  if (!on(env)) return go(at.login);
  if (request.method === 'POST' && request.headers.get('Origin') !== origin) return out({ error: 'Not allowed.' }, 403);
  const d = await db(env);

  if (name === '_passkey') {
    if (!admin) return go(at.login);
    if (request.method === 'POST') {
      let f;
      try { f = await request.formData(); } catch { return go(`${BASE}_passkey`); }
      if (f.get('act') === 'remove') await d.prepare('DELETE FROM admin_passkeys WHERE id = ?').bind(Number(f.get('id')) || 0).run();
      return go(`${BASE}_passkey`, [clearPk(at)]);
    }
    return passkeyPage(BASE, await listKeys(env, d), url.searchParams.get('ok') === '1', !!known(request), words,
      pinSection(`${BASE}_pin`, await listPins(env, d, request), !!readPinCookie(request, PIN_COOKIE), WORDS.other, url.searchParams.get('pin') || ''));
  }

  if (request.method !== 'POST') return out({ error: 'Not allowed.' }, 405);
  let q;
  try { q = await request.json(); } catch {}
  if (!q || typeof q !== 'object') return out({ error: 'Something went wrong. Please try again.' }, 400);
  if (q.step === 'fail') {   // what the browser said when Face ID / fingerprint didn't work (Dec 22), for the log only
    console.warn('admin passkey browser error:', String(q.what).slice(0, 20), String(q.name).slice(0, 40), String(q.msg).slice(0, 200), deviceName(request.headers.get('User-Agent')));
    return out({ ok: true });
  }
  if (q.step === 'login-start') {
    const v = known(request);
    return out({ rpId: hostname, challenge: await newChallenge(env, 'in'), allow: v.length > 1 ? [v] : [] });
  }
  if (q.step === 'login') {
    let gone = false;
    try {
      await useChallenge(env, d, readClientData(unb64u(q.clientData), 'webauthn.get', origin), 'in');
      const key = await d.prepare('SELECT * FROM admin_passkeys WHERE cred = ?').bind(String(q.id || '').slice(0, 1400)).first();
      if (!key || !same(key.mac, await rowMac(env, key))) { gone = true; throw new Error('unknown passkey'); }
      const count = await checkSignature(q, key, hostname);
      await d.prepare('UPDATE admin_passkeys SET count = ?, last_used = ? WHERE id = ?').bind(count, Date.now(), key.id).run();
      return out({ ok: true, to: BASE }, 200, [await freshCookie(), setCookie(key.cred, at)]);
    } catch (e) {
      console.warn('admin passkey refused:', String(e && e.message || e));
      return out({ error: 'That didn&rsquo;t work. Sign in with the password instead.' }, 401, gone ? [clearPk(at)] : []);
    }
  }

  if (!admin) return out({ error: 'Your sign-in ended. Reload the page and sign in again.' }, 401);
  if (q.step === 'later') return out({ ok: true }, 200, [setCookie(0, at)]);
  const keys = await listKeys(env, d);
  if (q.step === 'here' && keys.length) return out({ ok: true, to: `${BASE}_passkey?ok=1` }, 200, [setCookie(1, at)]);
  if (q.step === 'add-start') {
    if (keys.length >= MAX) return out({ error: 'You have the most devices allowed. Remove one first.' }, 400);
    return out({ rpId: hostname, challenge: await newChallenge(env, 'add'), user: (await mac(env, 'user')).slice(0, 32),
      name: 'Admin', display: 'Novak|GS Admin', have: keys.map((k) => k.cred) });
  }
  if (q.step === 'add') {
    try {
      await useChallenge(env, d, readClientData(unb64u(q.clientData), 'webauthn.create', origin), 'add');
      if (keys.length >= MAX) throw new Error('too many');
      const k = await checkNewKey(q, hostname);
      await d.prepare('INSERT INTO admin_passkeys (cred, spki, alg, mac, count, device, created) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .bind(k.cred, k.spki, k.alg, await rowMac(env, k), k.count, deviceName(request.headers.get('User-Agent')), Date.now()).run();
      return out({ ok: true, to: `${BASE}_passkey?ok=1` }, 200, [setCookie(k.cred, at)]);
    } catch (e) { console.warn('admin passkey setup refused:', String(e && e.message || e)); return out({ error: 'That didn&rsquo;t save. Please try again.' }, 400); }
  }
  return out({ error: 'Not found.' }, 404);
}

// ---------------------------------------------------------------------------------------------- 6-digit PIN (Dec 22 2026)
const pinMac = (env, r) => mac(env, `pin|${r.dev}|${r.salt}|${r.hash}|${r.iter}`);
async function listPins(env, d, request) {
  const rows = (await d.prepare('SELECT * FROM admin_pins ORDER BY created').all()).results || [];
  const ok = await Promise.all(rows.map(async (r) => same(r.mac, await pinMac(env, r))));
  const secret = readPinCookie(request, PIN_COOKIE), mine = secret ? await devOf(secret) : '';
  return rows.filter((r, i) => ok[i]).map((r) => ({ ...r, here: !!mine && r.dev === mine }));
}
// POST /clients/admin/_pin: act=signin (from /clients/), act=set and act=remove (from the Face ID / Fingerprint page)
export async function adminPinRoute(request, env, admin, freshCookie, at = HERE) {
  const BASE = at.base;
  const url = new URL(request.url);
  const go = (to, cookies = []) => {
    const h = new Headers({ Location: to, 'Cache-Control': 'no-store' });
    cookies.forEach((c) => h.append('Set-Cookie', c));
    return new Response(null, { status: 303, headers: h });
  };
  if (!on(env) || request.method !== 'POST') return go(at.login);
  if (request.headers.get('Origin') && request.headers.get('Origin') !== url.origin) return new Response('Not allowed.', { status: 403 });
  let f;
  try { f = await request.formData(); } catch { return go(at.login); }
  const d = await db(env), act = String(f.get('act') || ''), pin = String(f.get('pin') || '').replace(/\s/g, '');
  const secret = readPinCookie(request, PIN_COOKIE), dev = secret ? await devOf(secret) : '';
  const clear = clearPinCookie(PIN_COOKIE, at.path);

  if (act === 'signin') {
    if (!dev) return go(at.login + '?pin=gone', [clear]);
    if (!/^\d{6}$/.test(pin)) return go(at.login + '?pin=digits');
    const row = await d.prepare('SELECT * FROM admin_pins WHERE dev = ?').bind(dev).first();
    if (!row || !same(row.mac, await pinMac(env, row))) return go(at.login + '?pin=gone', [clear]);
    if (!sameText(await hashPin(pin, row.salt, row.iter), row.hash)) {
      // the count goes up in the database first, so tries sent at the same moment can't get extra guesses
      const r = await d.prepare('UPDATE admin_pins SET fails = fails + 1 WHERE id = ? RETURNING fails').bind(row.id).first();
      const fails = r ? r.fails : PIN_TRIES;
      if (fails >= PIN_TRIES) {
        await d.prepare('DELETE FROM admin_pins WHERE id = ?').bind(row.id).run();
        console.warn('admin PIN turned off after wrong tries:', row.device);
        return go(at.login + '?pin=off', [clear]);
      }
      return go(`${at.login}?pin=wrong&left=${PIN_TRIES - fails}`);
    }
    if (row.fails >= PIN_TRIES) return go(at.login + '?pin=off', [clear]);
    await d.prepare('UPDATE admin_pins SET fails = 0, last_used = ? WHERE id = ?').bind(Date.now(), row.id).run();
    return go(BASE, [await freshCookie()]);
  }

  if (!admin) return go(at.login);
  if (act === 'remove') {
    const row = await d.prepare('DELETE FROM admin_pins WHERE id = ? RETURNING dev').bind(Number(f.get('id')) || 0).first();
    return go(`${BASE}_passkey?pin=removed#pin`, row && row.dev === dev ? [clear] : []);
  }
  if (act === 'set') {
    const bad = pinProblem(pin, String(f.get('again') || '').replace(/\s/g, ''));
    if (bad) return go(`${BASE}_passkey?pin=${/match/.test(bad) ? 'match' : /easy/.test(bad) ? 'easy' : 'digits'}#pin`);
    try {
      if (dev) await d.prepare('DELETE FROM admin_pins WHERE dev = ?').bind(dev).run();   // changing this browser's PIN
      if ((await listPins(env, d, request)).length >= PIN_MAX) return go(`${BASE}_passkey?pin=max#pin`);
      const p = await newPin(pin);
      await d.prepare('INSERT INTO admin_pins (dev, salt, hash, iter, fails, mac, device, created) VALUES (?, ?, ?, ?, 0, ?, ?, ?)')
        .bind(p.dev, p.salt, p.hash, p.iter, await pinMac(env, p), deviceName(request.headers.get('User-Agent')), Date.now()).run();
      return go(`${BASE}_passkey?pin=set#pin`, [pinCookie(PIN_COOKIE, at.path, p.secret)]);
    } catch (e) { console.warn('admin PIN not saved:', String(e && e.message || e)); return go(`${BASE}_passkey?pin=err#pin`); }
  }
  return go(`${BASE}_passkey`);
}
