// Novak app API at /app/api/ (Gregg, Dec 18 2026: "a Novak app, available for download on my website. iOS/Android
// friendly", built as an installable web app with React and Vite; the app itself is in /app/, its source in app-src/).
//
// Same people, companies and records as the client portal (_lib/portal.js): every read for a client goes through a
// Scope bound to the company of their verified membership, never to an id the app sends. Cookies are set on /app/ only.
// Sign-in: an invite link or a cell number, then a 6-digit code (texted on novakgs.com only; shown on screen in the
// test copy, which also asks for the dev password), then Face ID / fingerprint on later visits (passkeys, the same
// checks as the agent portal: _lib/passkeys.js).
import {
  NOVAK_TEL, USER_COOKIE, PENDING_COOKIE, COMPANY_COOKIE, ROLES, STAGES, DONE_FROM, REQUEST_STATUSES, FORMATS,
  portalMode, db, Scope, id, normPhone, showPhone, clearCookie, signedCookie, readSigned, userSession, userCookie,
  chosenCompany, issueCode, checkCode, findInvite, useInvite, makeInvite, audit, activity, checkDevPassword, devPasswordHint,
  stageIndex, clientStage, sign, safeEqual,
} from '../../_lib/portal.js';
import { streamFile } from '../../_lib/portal-ui.js';
import { resetDemo } from '../../_lib/portal-admin.js';
import { b64u, unb64u, readClientData, checkNewKey, checkSignature, deviceName } from '../../_lib/passkeys.js';
import { readPackageOrder, packageOrderLines, savePackageOrder, QuoteUserError } from '../../api/quote.js';

const APP = '/app/';
const PK_COOKIE = 'nv_app_pk';           // this device: the passkey's id once used here, 0 = chose Not Now
const PK_MIN = 5, PK_MAX = 10;
const enc = new TextEncoder();

// The Step 1 Land Packages and prices, as on the company portal's request form (client-order/order-hub.js, Dec 2026).
// Keep the two in step when prices change. The estimate is before any discount already agreed with a company.
export const PACKAGES = [
  { key: 'see', name: 'See', full: 'Listing Media', base: 199, rate: 3.40 },
  { key: 'read', name: 'Read', full: 'Mapped & Measured', base: 499, rate: 5.00 },
  { key: 'know', name: 'Know', full: 'Acreage & Buildability', base: 649, rate: 5.50 },
  { key: 'exp', name: 'Experience', full: 'Recreation & Complete Land', base: 1049, rate: 10.00 },
];
const ADD_3D = { base: 149, rate: 4.50 }, NO_GROUND = 50;
const COMPARISON_PDF = '/land-intelligence/NovakGS_Land-Intelligence-Packages.pdf?v=3';
const ORDER_CHOICES = {
  listStatus: ['Coming Soon', 'Active', 'Prospective'],
  propertyType: ['Farm', 'Recreation/Hunting', 'Commercial', 'Lots/Development', 'Home/Structure on Acreage', 'Other'],
};

const json = (body, status = 200, cookies = []) => {
  const h = new Headers({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' });
  cookies.forEach((c) => h.append('Set-Cookie', c));
  return new Response(JSON.stringify(body), { status, headers: h });
};
const err = (error, status = 400, cookies = []) => json({ error }, status, cookies);
const str = (v, n) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, n);
const long = (v, n) => String(v == null ? '' : v).replace(/\r/g, '').trim().slice(0, n);
const parseJ = (s, d) => { try { return s ? JSON.parse(s) : d; } catch { return d; } };

export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const mode = portalMode(env, request);
  if (!mode.on) return err('The Novak app isn’t set up here.', 503);
  if (request.method === 'POST') {
    // the app only ever posts from its own pages
    const origin = request.headers.get('Origin');
    if (!origin || origin !== url.origin) return err('Not allowed.', 403);
  } else if (request.method !== 'GET' && request.method !== 'HEAD') return err('Not allowed.', 405);
  const d = await db(env, mode);
  const parts = url.pathname.replace(/^\/app\/api\/?/, '').split('/').filter(Boolean).map((s) => decodeURIComponent(s));
  let body = null;
  if (request.method === 'POST') {
    const text = await request.text();
    if (text.length > 64000) return err('That’s too much to send at once.', 413);
    try { body = text ? JSON.parse(text) : {}; } catch { return err('Something went wrong. Please try again.'); }
  }
  const ctx = { request, env, mode, d, url, parts, body: body && typeof body === 'object' ? body : {}, ip: request.headers.get('CF-Connecting-IP') || 'local', waitUntil: (p) => context.waitUntil(p) };
  try {
    return await route(ctx);
  } catch (e) {
    console.error('app api error:', e && e.stack || e);
    return err('Something went wrong. Please try again, or call (608) 820-0224.', 500);
  }
}

async function route(ctx) {
  const [a, b, c] = ctx.parts;
  const post = ctx.request.method === 'POST';
  // signed out is fine for these
  if (a === 'info') return info(ctx);
  if (a === 'invite' && b) return inviteInfo(ctx, b);
  if (a === 'signin' && post) return signIn(ctx);
  if (a === 'join' && post) return join(ctx);
  if (a === 'verify' && post) return verify(ctx);
  if (a === 'signout' && post) return json({ ok: true }, 200, [clearCookie(USER_COOKIE, APP), clearCookie(COMPANY_COOKIE, APP), clearCookie(PENDING_COOKIE, APP)]);
  if (a === 'pk' && post) return passkeys(ctx);

  const user = await userSession(ctx.request, ctx.env, ctx.mode, ctx.d);
  if (!user) return err('Please sign in.', 401);
  if (a === 'me') return me(ctx, user);
  if (a === 'company' && post) return pickCompany(ctx, user);
  if (a === 'signout-all' && post) {
    await ctx.d.prepare(`UPDATE ${ctx.mode.P}users SET epoch = epoch + 1 WHERE id = ?`).bind(user.id).run();
    return json({ ok: true }, 200, [clearCookie(USER_COOKIE, APP), clearCookie(COMPANY_COOKIE, APP)]);
  }
  const company = await chosenCompany(ctx.request, ctx.env, ctx.mode, user);
  if (!company) return err(user.memberships.length ? 'Choose a company first.' : 'Your account isn’t part of a company’s portal right now.', 409);
  const v = { user, company, role: company.role, scope: new Scope(ctx.d, ctx.mode, company.company_id) };
  switch (a) {
    case 'home': return home(ctx, v);
    case 'properties': return b ? property(ctx, v, b) : json({ properties: (await v.scope.properties()).map(propOut) });
    case 'projects': return b ? project(ctx, v, b) : projects(ctx, v);
    case 'requests': return b ? requestOne(ctx, v, b) : json({ requests: (await v.scope.requests()).map(reqOut) });
    case 'request': return post ? newRequest(ctx, v) : requestForm(ctx, v);
    case 'files': return b && c === 'download' ? download(ctx, v, b) : json({ files: (await v.scope.deliverables()).map(fileOut) });
    case 'listings': return b ? listingOne(ctx, v, b) : json({ listings: (await v.scope.listings()).map((l) => listOut(ctx, l)) });
    case 'team': return team(ctx, v);
    default: return err('Not found.', 404);
  }
}

// ---------------------------------------------------------------------------------------------- shapes sent to the app
// Only these fields leave the server. A project's and a request's internal notes are never read by the Scope at all.
const propOut = (p) => ({ id: p.id, name: p.name, address: p.address, city: p.city, county: p.county, state: p.state, acres: p.acres,
  lat: p.lat, lon: p.lon, thumb: safePath(p.thumb_url), listing: safePath(p.listing_url), summary: p.summary,
  projects: p.n_projects, lastStage: p.last_status ? clientStage(p.last_status) : '', lastUpdate: p.last_update || null });
const projOut = (p) => ({ id: p.id, name: p.name, type: p.type, propertyId: p.property_id, property: p.property_name || '', stage: clientStage(p.status),
  step: stageIndex(p.status) + 1, steps: STAGES.length, done: stageIndex(p.status) >= DONE_FROM, requested: p.requested, completed: p.completed,
  description: p.description, updated: p.updated || p.created });
const fileOut = (f) => {
  const fm = FORMATS[f.file_type] || FORMATS.other;
  return { id: f.id, name: f.name, description: f.description, type: fm.label, group: fm.group, link: !!fm.link, size: f.size, version: f.version,
    project: f.project_name || '', property: f.property_name || '', projectId: f.project_id, propertyId: f.property_id, when: f.published_ts || f.uploaded,
    open: fm.link ? safePath(f.viewer_url) : `${APP}api/files/${f.id}/download` };
};
const reqOut = (r) => {
  const np = parseJ(r.new_property, null), det = parseJ(r.details, null);
  return { id: r.id, status: REQUEST_STATUSES[r.status] || r.status, open: r.status === 'submitted' || r.status === 'reviewing',
    property: r.property_name || (np && np.name) || 'New property', services: parseJ(r.services, []), description: r.description,
    when: r.ts, note: r.client_note || '', projectId: r.project_id, by: `${r.first || ''} ${r.last || ''}`.trim(),
    estimate: det && det.estimate || '', lines: det && det.lines || [] };
};
// a listing, with the full address to send a buyer (a site path becomes this site's address)
const listOut = (ctx, l) => {
  const u = safePath(l.url);
  return { id: l.id, name: l.name, place: l.place, acres: l.acres, status: l.status, agent: l.agent, note: l.note, lat: l.lat, lon: l.lon,
    thumb: safePath(l.thumb_url), open: u, share: u.startsWith('/') ? `${ctx.url.origin}${u}` : u, updated: l.updated || l.created };
};
// a same-site path or an https address, nothing else (thumbnails, listing pages, viewer links)
function safePath(u) {
  const s = String(u || '').trim();
  if (/^\/(?!\/)[^\s<>"']*$/.test(s)) return s;
  try { const x = new URL(s); return x.protocol === 'https:' ? x.href : ''; } catch { return ''; }
}

// ---------------------------------------------------------------------------------------------- sign-in
async function info(ctx) {
  return json({ dev: ctx.mode.dev, texting: ctx.mode.texting, devPassword: ctx.mode.dev ? devPasswordHint(ctx.env).replace(/&rsquo;/g, '’') : '', phone: NOVAK_TEL,
    hasPasskey: knownPk(ctx.request).length > 1 });
}
async function pendCookie(ctx, pend) {
  const v = btoa(unescape(encodeURIComponent(JSON.stringify({ ...pend, e: Date.now() + 15 * 60e3 })))).replace(/=+$/, '');
  return signedCookie(ctx.env, ctx.mode, PENDING_COOKIE, v, 900, APP);
}
async function readPend(ctx) {
  const v = await readSigned(ctx.request, ctx.env, ctx.mode, PENDING_COOKIE);
  if (!v) return null;
  try { const p = JSON.parse(decodeURIComponent(escape(atob(v)))); return p.e > Date.now() ? p : null; } catch { return null; }
}
async function devOk(ctx) { return !ctx.mode.dev || checkDevPassword(ctx.env, String(ctx.body.devpw || '')); }

async function signIn(ctx) {
  const { d, mode, env, body } = ctx;
  const phone = normPhone(str(body.phone, 30));
  if (!phone) return err('Enter a 10-digit US cell number.');
  if (!(await devOk(ctx))) return err('That test copy password didn’t work.', 401);
  let u = await d.prepare(`SELECT id, status FROM ${mode.P}users WHERE phone = ?`).bind(phone).first();
  // test copy only: a sample number with no sample data yet loads the fictional sample companies first (Gregg, Dec 18)
  if (!u && mode.dev && /^\+1608555010[1-5]$/.test(phone)) {
    await resetDemo(ctx);
    u = await d.prepare(`SELECT id, status FROM ${mode.P}users WHERE phone = ?`).bind(phone).first();
  }
  if (!u) return err('No Novak app account uses that number yet. Use the invite link your company or Novak sent you, or call (608) 820-0224.', 404);
  if (u.status !== 'on') return err('This number’s access is turned off. Call (608) 820-0224.', 403);
  const r = await issueCode(env, mode, d, phone, ctx.ip);
  if (!r.ok) return err(r.error.replace(/&rsquo;/g, '’'), r.status);
  return json({ ok: true, phone: showPhone(phone), code: r.code || '' }, 200, [await pendCookie(ctx, { p: phone })]);
}

async function inviteInfo(ctx, token) {
  const inv = await findInvite(ctx.d, ctx.mode, token);
  if (!inv) return err('That isn’t a valid invite link.', 404);
  if (!inv.usable) return err(inv.why === 'expired' ? 'This invite link has expired.' : inv.why === 'used' ? 'This invite link has been used up.' : 'This invite link has been turned off.', 410);
  return json({ company: inv.company_name, role: ROLES[inv.role] || inv.role });
}
async function join(ctx) {
  const { d, mode, env, body } = ctx;
  const inv = await findInvite(d, mode, String(body.token || ''));
  if (!inv || !inv.usable) return err('This invite link can’t be used now. Ask your company for a new one, or call (608) 820-0224.', 410);
  const first = str(body.first, 30), last = str(body.last, 40), email = str(body.email, 120).replace(/\s/g, '').toLowerCase();
  const phone = normPhone(str(body.phone, 30));
  if (!first || !last) return err('Enter your first and last name.');
  if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(email)) return err('Enter a valid email address.');
  if (!phone) return err('Enter a 10-digit US cell number.');
  if (!(await devOk(ctx))) return err('That test copy password didn’t work.', 401);
  const r = await issueCode(env, mode, d, phone, ctx.ip);
  if (!r.ok) return err(r.error.replace(/&rsquo;/g, '’'), r.status);
  return json({ ok: true, phone: showPhone(phone), code: r.code || '' }, 200, [await pendCookie(ctx, { p: phone, inv: inv.id, f: first, l: last, m: email })]);
}

async function verify(ctx) {
  const { d, mode, env } = ctx;
  const pend = await readPend(ctx);
  if (!pend) return err('That sign-in timed out. Start again.', 401);
  const r = await checkCode(mode, d, pend.p, String(ctx.body.code || '').replace(/\D/g, ''));
  if (!r.ok) return err(r.error.replace(/&rsquo;/g, '’'), r.status);
  const now = Date.now();
  let u = await d.prepare(`SELECT * FROM ${mode.P}users WHERE phone = ?`).bind(pend.p).first();
  if (u && u.status !== 'on') return err('This number’s access is turned off. Call (608) 820-0224.', 403);
  let co = 0;
  if (pend.inv) {
    // joining with an invite: check it again now and use one seat of it
    const inv = await d.prepare(`SELECT * FROM ${mode.P}invites WHERE id = ?`).bind(id(pend.inv)).first();
    if (!inv || !(await useInvite(d, mode, inv.id))) return err('That invite link can’t be used now. It may have expired, been used up or been turned off.', 410);
    if (!u) {
      await d.prepare(`INSERT INTO ${mode.P}users (phone, first, last, email, status, epoch, created, last_seen, visits) VALUES (?, ?, ?, ?, 'on', 1, ?, ?, 0)`)
        .bind(pend.p, pend.f || '', pend.l || '', pend.m || null, now, now).run();
      u = await d.prepare(`SELECT * FROM ${mode.P}users WHERE phone = ?`).bind(pend.p).first();
    }
    const had = await d.prepare(`SELECT status FROM ${mode.P}memberships WHERE company_id = ? AND user_id = ?`).bind(inv.company_id, u.id).first();
    if (had && had.status !== 'on') return err('Your access to this company is turned off. Ask your company, or call (608) 820-0224.', 403);
    if (!had) {
      await d.prepare(`INSERT INTO ${mode.P}memberships (company_id, user_id, role, status, invite_id, created) VALUES (?, ?, ?, 'on', ?, ?)`)
        .bind(inv.company_id, u.id, inv.role, inv.id, now).run();
      const nm = `${u.first || ''} ${u.last || ''}`.trim();
      await audit(d, mode, inv.company_id, `${nm} (invite)`, `Joined as ${ROLES[inv.role] || inv.role} with ${showPhone(u.phone)} using invite #${inv.id}${inv.label ? ` (${inv.label})` : ''} in the app`);
      await activity(d, mode, inv.company_id, 'team', `${u.first || nm} joined the portal`);
    }
    co = inv.company_id;
  }
  if (!u) return err('No Novak app account uses that number yet.', 404);
  return json({ ok: true }, 200, await signedIn(ctx, u, co));
}
async function signedIn(ctx, u, co) {
  const { d, mode, env } = ctx;
  await d.prepare(`UPDATE ${mode.P}users SET last_seen = ?, visits = visits + 1 WHERE id = ?`).bind(Date.now(), u.id).run();
  const cookies = [await userCookie(env, mode, u, APP), clearCookie(PENDING_COOKIE, APP)];
  if (co) cookies.push(await signedCookie(env, mode, COMPANY_COOKIE, String(co), 30 * 86400, APP));
  return cookies;
}

async function me(ctx, user) {
  const company = await chosenCompany(ctx.request, ctx.env, ctx.mode, user);
  const keys = await passkeysOf(ctx, user.id);
  // which tabs the app shows: a realtor with listings only sees Listings in place of Properties and Projects
  let features = null;
  if (company) {
    const P = ctx.mode.P, co = company.company_id;
    const [a, b, c] = await ctx.d.batch([
      ctx.d.prepare(`SELECT COUNT(*) AS n FROM ${P}listings WHERE company_id = ? AND hidden = 0`).bind(co),
      ctx.d.prepare(`SELECT COUNT(*) AS n FROM ${P}properties WHERE company_id = ? AND status != 'archived'`).bind(co),
      ctx.d.prepare(`SELECT COUNT(*) AS n FROM ${P}projects WHERE company_id = ?`).bind(co),
    ]);
    const n = (x) => (x.results && x.results[0] && x.results[0].n) || 0;
    features = { listings: n(a), properties: n(b), projects: n(c) };
  }
  return json({
    user: { first: user.first, last: user.last, phone: showPhone(user.phone), email: user.email },
    company: company ? { id: company.company_id, name: company.name, role: company.role, roleName: ROLES[company.role] || company.role } : null,
    companies: user.memberships.map((m) => ({ id: m.company_id, name: m.name, roleName: ROLES[m.role] || m.role })),
    passkeys: keys.map((k) => ({ id: k.id, device: k.device, created: k.created, lastUsed: k.last_used })),
    features, pkHere: knownPk(ctx.request).length > 1, pkDeclined: knownPk(ctx.request) === '0', dev: ctx.mode.dev,
  });
}
async function pickCompany(ctx, user) {
  const pick = id(ctx.body.id);
  if (!user.memberships.some((m) => m.company_id === pick)) return err('You aren’t part of that company.', 403);
  return json({ ok: true }, 200, [await signedCookie(ctx.env, ctx.mode, COMPANY_COOKIE, String(pick), 30 * 86400, APP)]);
}

// ---------------------------------------------------------------------------------------------- Face ID / fingerprint
const knownPk = (request) => { const m = /(?:^|;\s*)nv_app_pk=([A-Za-z0-9_-]{1,1400})/.exec(request.headers.get('Cookie') || ''); return m ? m[1] : ''; };
const pkCookie = (v) => `${PK_COOKIE}=${v}; Path=${APP}; Max-Age=${(v ? 395 : 90) * 86400}; HttpOnly; Secure; SameSite=Lax`;
const passkeysOf = async (ctx, uid) => (await ctx.d.prepare(`SELECT id, cred, device, created, last_used FROM ${ctx.mode.P}passkeys WHERE user_id = ? ORDER BY created`).bind(uid).all()).results || [];
// a challenge is a signed note (purpose, person, expiry, random); once used, its signature is kept so it can't be used again
async function newChallenge(ctx, kind, uid) {
  const v = `${kind}.${uid}.${Date.now() + PK_MIN * 60e3}.${[...crypto.getRandomValues(new Uint8Array(16))].map((x) => x.toString(16).padStart(2, '0')).join('')}`;
  return b64u(enc.encode(`${v}.${await sign(ctx.env, ctx.mode, 'apppk:' + v)}`));
}
async function useChallenge(ctx, text, kind, uid) {
  const at = text.lastIndexOf('.'), v = text.slice(0, at), sg = text.slice(at + 1);
  if (!safeEqual(sg, await sign(ctx.env, ctx.mode, 'apppk:' + v))) throw new Error('not our challenge');
  const [k, u, exp] = v.split('.');
  if (k !== kind || u !== String(uid) || !(Number(exp) > Date.now())) throw new Error('challenge expired');
  await ctx.d.prepare(`DELETE FROM ${ctx.mode.P}pkused WHERE exp < ?`).bind(Date.now()).run();
  await ctx.d.prepare(`INSERT INTO ${ctx.mode.P}pkused (sig, exp) VALUES (?, ?)`).bind(sg, Number(exp)).run();
}
async function passkeys(ctx) {
  const { request, env, mode, d, body: q } = ctx;
  const { origin, hostname } = new URL(request.url);
  if (q.step === 'login-start') {
    const v = knownPk(request);
    return json({ rpId: hostname, challenge: await newChallenge(ctx, 'in', 0), allow: v.length > 1 ? [v] : [] });
  }
  if (q.step === 'login') {
    let u, key, gone = false;
    try {
      await useChallenge(ctx, readClientData(unb64u(q.clientData), 'webauthn.get', origin), 'in', 0);
      key = await d.prepare(`SELECT * FROM ${mode.P}passkeys WHERE cred = ?`).bind(String(q.id || '').slice(0, 1400)).first();
      if (!key) { gone = true; throw new Error('unknown passkey'); }
      const count = await checkSignature(q, key, hostname);
      u = await d.prepare(`SELECT * FROM ${mode.P}users WHERE id = ?`).bind(key.user_id).first();
      if (!u) throw new Error('no user');
      if (u.status === 'on') await d.prepare(`UPDATE ${mode.P}passkeys SET count = ?, last_used = ? WHERE id = ?`).bind(count, Date.now(), key.id).run();
    } catch (e) {
      console.warn('app passkey sign-in refused:', String(e && e.message || e));
      return err('That didn’t work. Sign in with a texted code instead, then set up Face ID or fingerprint again.', 401, gone ? [clearCookie(PK_COOKIE, APP)] : []);
    }
    if (u.status !== 'on') return err('This number’s access is turned off. Call (608) 820-0224.', 403);
    return json({ ok: true }, 200, [...(await signedIn(ctx, u, 0)), pkCookie(key.cred)]);
  }
  const me = await userSession(request, env, mode, d);
  if (!me) return err('Your sign-in ended. Sign in again.', 401);
  if (q.step === 'later') return json({ ok: true }, 200, [pkCookie(0)]);
  const mine = await passkeysOf(ctx, me.id);
  if (q.step === 'remove') {
    const x = await d.prepare(`DELETE FROM ${mode.P}passkeys WHERE user_id = ? AND id = ? RETURNING cred`).bind(me.id, id(q.id)).first();
    return json({ ok: true }, 200, x && x.cred === knownPk(request) ? [clearCookie(PK_COOKIE, APP)] : []);
  }
  if (q.step === 'add-start') {
    if (mine.length >= PK_MAX) return err('You have the most devices allowed. Remove one first.');
    return json({ rpId: hostname, challenge: await newChallenge(ctx, 'add', me.id), user: (await sign(env, mode, 'apppkuser:' + me.id)).slice(0, 32),
      name: showPhone(me.phone), display: `${me.first || ''} ${me.last || ''}`.trim() || showPhone(me.phone), have: mine.map((k) => k.cred) });
  }
  if (q.step === 'add') {
    let cred;
    try {
      await useChallenge(ctx, readClientData(unb64u(q.clientData), 'webauthn.create', origin), 'add', me.id);
      if (mine.length >= PK_MAX) throw new Error('too many');
      const k = await checkNewKey(q, hostname), device = deviceName(request.headers.get('User-Agent'));
      await d.prepare(`INSERT INTO ${mode.P}passkeys (user_id, cred, spki, alg, count, device, created) VALUES (?, ?, ?, ?, ?, ?, ?)`)
        .bind(me.id, k.cred, k.spki, k.alg, k.count, device, Date.now()).run();
      cred = k.cred;
    } catch (e) { console.warn('app passkey setup refused:', String(e && e.message || e)); return err('That didn’t save. Please try again.'); }
    return json({ ok: true }, 200, [pkCookie(cred)]);
  }
  return err('Not found.', 404);
}

// ---------------------------------------------------------------------------------------------- company screens
async function home(ctx, v) {
  const [counts, props, active, files, act, reqs, lists] = await Promise.all([v.scope.counts(), v.scope.properties(), v.scope.projects({ active: true }),
    v.scope.deliverables({ limit: 5 }), v.scope.activity(8), v.scope.requests(), v.scope.listings()]);
  return json({ counts, properties: props.map(propOut), active: active.slice(0, 6).map(projOut), files: files.map(fileOut), listings: lists.map((l) => listOut(ctx, l)),
    activity: act.map((x) => ({ when: x.ts, text: x.text })), openRequests: reqs.filter((r) => r.status === 'submitted' || r.status === 'reviewing').map(reqOut) });
}
async function listingOne(ctx, v, lid) {
  const l = await v.scope.listing(lid);
  return l ? json({ listing: listOut(ctx, l) }) : err('Not found.', 404);
}
async function property(ctx, v, pid) {
  const p = await v.scope.property(pid);
  if (!p) return err('Not found.', 404);
  const [projs, files] = await Promise.all([v.scope.projects({ property: p.id }), v.scope.deliverables({ property: p.id })]);
  return json({ property: propOut(p), projects: projs.map(projOut), files: files.map(fileOut) });
}
async function projects(ctx, v) {
  const [all, reqs] = await Promise.all([v.scope.projects(), v.scope.requests()]);
  return json({ projects: all.map(projOut), requests: reqs.map(reqOut) });
}
async function project(ctx, v, pid) {
  const p = await v.scope.project(pid);
  if (!p) return err('Not found.', 404);
  const [ups, files] = await Promise.all([v.scope.updates(p.id), v.scope.deliverables({ project: p.id })]);
  return json({ project: projOut(p), stages: STAGES.map((s) => s.client),
    updates: ups.map((u) => ({ when: u.ts, text: u.body, stage: u.status ? clientStage(u.status) : '' })), files: files.map(fileOut) });
}
async function requestOne(ctx, v, rid) {
  const r = await v.scope.request(rid);
  return r ? json({ request: reqOut(r) }) : err('Not found.', 404);
}
async function download(ctx, v, did) {
  const f = await v.scope.deliverableFile(did);   // this company's, published only
  if (!f || !f.r2_key || !f.r2_key.startsWith(`${ctx.mode.R}c${v.company.company_id}/`)) return err('Not found.', 404);
  return streamFile(ctx, f);
}

// ---------------------------------------------------------------------------------------------- project request (Step 1)
async function requestForm(ctx, v) {
  return json({ packages: PACKAGES, add3d: ADD_3D, noGround: NO_GROUND, comparisonPdf: COMPARISON_PDF, choices: ORDER_CHOICES,
    properties: (await v.scope.properties()).map((p) => ({ id: p.id, name: p.name, address: p.address, acres: p.acres, lat: p.lat, lon: p.lon })),
    you: { name: `${v.user.first || ''} ${v.user.last || ''}`.trim(), phone: showPhone(v.user.phone), email: v.user.email || '', company: v.company.name } });
}
async function newRequest(ctx, v) {
  const { d, mode, env, body } = ctx;
  const co = v.company.company_id;
  // an existing property must be this company's; otherwise the form's location fields describe a new one
  let prop = null;
  if (body.propertyId) {
    prop = await v.scope.property(body.propertyId);
    if (!prop) return err('Pick one of your properties, or choose a new property.');
  }
  const pk = PACKAGES.find((p) => p.key === body.package);
  if (!pk) return err('Please pick a Land Package.');
  // the same checks as the company portal's Step 1 form (api/quote.js), fed from the app's fields
  const fd = new FormData();
  const set = (k, val) => { if (val != null && val !== '') fd.set(k, String(val)); };
  set('package', `${pk.name} (${pk.full})`);
  if (body.addOn3d || pk.key === 'exp') set('addOn3d', '1');
  if (body.skipSee && pk.key !== 'see') set('skipSee', '1');
  if (body.noGroundPhotos && !body.skipSee) set('noGroundPhotos', '1');
  set('name', str(body.name, 120) || `${v.user.first || ''} ${v.user.last || ''}`.trim());
  set('company', v.company.name);
  set('phone', showPhone(v.user.phone));
  set('email', str(body.email, 160) || v.user.email || '');
  set('address', str(body.address, 255) || (prop && [prop.address, prop.city, prop.state].filter(Boolean).join(', ')) || '');
  set('parcel', str(body.parcel, 120));
  const lat = Number(body.lat), lng = Number(body.lng);
  if (Number.isFinite(lat) && Number.isFinite(lng) && lat && lng) { set('lat', lat); set('lng', lng); }
  else if (prop && prop.lat && prop.lon) { set('lat', prop.lat); set('lng', prop.lon); }
  set('acres', str(body.acres, 20) || (prop && prop.acres) || '');
  set('listPrice', str(body.listPrice, 40)); set('listDate', str(body.listDate, 10));
  set('listStatus', str(body.listStatus, 40)); set('propertyType', str(body.propertyType, 60)); set('propertyTypeOther', str(body.propertyTypeOther, 120));
  set('notes', long(body.notes, 4000));
  set('landowner', str(body.landowner, 200));
  if (body.notifyBeforeVisits) set('notifyBeforeVisits', '1');
  if (body.notesNA) set('notesNA', '1'); else set('accessNotes', long(body.accessNotes, 4000));
  // the estimate is worked out here from the same prices, not taken from the app
  const ac = Number(String(body.acres || (prop && prop.acres) || '').replace(/,/g, '')) || 0;
  if (ac > 0) {
    const pr = (o) => Math.round(o.base + o.rate * ac);
    let tot = pr(pk);
    if (pk.key !== 'exp' && body.addOn3d) tot += pr(ADD_3D);
    if (body.skipSee && pk.key !== 'see') tot -= Math.round(pr(PACKAGES[0]) * 0.75);
    if (body.noGroundPhotos && !body.skipSee) tot -= NO_GROUND;
    set('estimate', `$${tot.toLocaleString('en-US')}`);
  }
  let order;
  try { order = readPackageOrder(fd); } catch (e) {
    if (e instanceof QuoteUserError || (e && e.name === 'UserError')) return err(e.message);
    throw e;
  }
  // one request a minute per person, 20 a day per company, so a stuck button can't flood Novak's list
  const now = Date.now();
  const recent = await d.prepare(`SELECT SUM(CASE WHEN user_id = ? AND ts > ? THEN 1 ELSE 0 END) AS mine, COUNT(*) AS n FROM ${mode.P}requests WHERE company_id = ? AND ts > ?`)
    .bind(v.user.id, now - 60e3, co, now - 86400e3).first();
  if ((recent && recent.mine) > 0 || (recent && recent.n) >= 20) return err('A request was just sent. Please wait a minute before sending another.', 429);
  const lines = packageOrderLines(order);
  const np = prop ? null : { name: order.address || (order.parcel ? `Parcel ${order.parcel}` : 'New property'), address: order.address, acres: order.acres,
    parcel: order.parcel, lat: order.lat, lon: order.lng, notes: order.notes };
  const services = [`‘${pk.name}’ Land Package`, ...(order.addOn3d && pk.key !== 'exp' ? ['3D Interactive Parcel Map'] : [])];
  const access = [order.landowner ? `Landowner: ${order.landowner}` : '', `Notify before visits: ${order.notify ? 'Yes' : 'No'}`, order.accessNotes ? `Access notes: ${order.accessNotes}` : ''].filter(Boolean).join('\n');
  const res = await d.prepare(`INSERT INTO ${mode.P}requests (company_id, user_id, property_id, new_property, services, description, instructions, status, ts, details)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'submitted', ?, ?)`).bind(co, v.user.id, prop ? prop.id : null, np ? JSON.stringify(np) : null, JSON.stringify(services),
    lines.map(([k, x]) => `${k}: ${x}`).join('\n') + (order.notes ? `\n\n${order.notes}` : ''), access, now,
    JSON.stringify({ estimate: order.estimate, lines, order })).run();
  const rid = res.meta && res.meta.last_row_id;
  const who = `${v.user.first || ''} ${v.user.last || ''}`.trim();
  await audit(d, mode, co, who, `Sent request #${rid} from the app (${order.pkg})`);
  await activity(d, mode, co, 'request', `${v.user.first || 'Someone'} sent a project request`);
  // live only: the same Quote Requests list item and alert email as the company portal's Step 1. The test copy sends nothing.
  if (mode.live) {
    ctx.waitUntil(savePackageOrder(env, `app:${co}`, v.company.name, order).catch((e) => console.error('app request to SharePoint failed:', String(e && e.message || e))));
  }
  return json({ ok: true, id: rid, estimate: order.estimate, test: mode.dev });
}

// ---------------------------------------------------------------------------------------------- team & access (owners and administrators)
async function team(ctx, v) {
  const { d, mode, body } = ctx;
  const can = v.role === 'owner' || v.role === 'admin';
  if (!can) return err('Only the company owner or an administrator can manage people.', 403);
  const co = v.company.company_id, who = `${v.user.first || ''} ${v.user.last || ''}`.trim();
  if (ctx.request.method === 'POST') {
    if (body.act === 'invite') {
      const role = v.role === 'owner' && body.role === 'admin' ? 'admin' : 'member';   // only an owner can invite an administrator
      const days = [1, 7, 14, 30].includes(Number(body.days)) ? Number(body.days) : 14, uses = [0, 1, 5].includes(Number(body.uses)) ? Number(body.uses) : 1;
      const token = await makeInvite(d, mode, co, { role, label: str(body.label, 80), days, maxUses: uses, by: who });
      await audit(d, mode, co, who, `Made a ${ROLES[role]} invite link in the app`);
      return json({ ok: true, link: `${ctx.url.origin}${APP}#/join/${token}`, company: v.company.name });
    }
    if (body.act === 'revoke') {
      await d.prepare(`UPDATE ${mode.P}invites SET revoked = 1 WHERE id = ? AND company_id = ?`).bind(id(body.id), co).run();
      await audit(d, mode, co, who, `Turned off invite #${id(body.id)} in the app`);
      return json({ ok: true });
    }
    if (body.act === 'member') {
      const m = await d.prepare(`SELECT m.id, m.role, m.user_id, u.first FROM ${mode.P}memberships m JOIN ${mode.P}users u ON u.id = m.user_id WHERE m.id = ? AND m.company_id = ?`).bind(id(body.id), co).first();
      if (!m || m.user_id === v.user.id || m.role === 'owner' || (v.role === 'admin' && m.role !== 'member')) return err('You can’t change that person’s access.', 403);
      const on = body.status === 'on' ? 'on' : 'off';
      await d.prepare(`UPDATE ${mode.P}memberships SET status = ? WHERE id = ? AND company_id = ?`).bind(on, m.id, co).run();
      await audit(d, mode, co, who, `Turned ${on} ${m.first}'s access in the app`);
      return json({ ok: true });
    }
    return err('Not found.', 404);
  }
  const [members, invites] = await Promise.all([v.scope.members(), v.scope.invites()]);
  const now = Date.now();
  return json({ canInviteAdmin: v.role === 'owner',
    members: members.map((m) => ({ id: m.mid, name: `${m.first || ''} ${m.last || ''}`.trim(), phone: showPhone(m.phone), email: m.email, roleName: ROLES[m.role] || m.role,
      on: m.status === 'on', lastSeen: m.last_seen, me: m.id === v.user.id,
      canChange: m.id !== v.user.id && m.role !== 'owner' && (m.role === 'member' || v.role === 'owner') })),
    invites: invites.filter((i) => !i.revoked && !(i.expires && i.expires < now) && !(i.max_uses && i.uses >= i.max_uses))
      .map((i) => ({ id: i.id, label: i.label, roleName: ROLES[i.role] || i.role, uses: i.uses, maxUses: i.max_uses, expires: i.expires })) });
}
