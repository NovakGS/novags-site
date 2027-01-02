// The Novak app's server: /app/api/<route>. Every answer is JSON.
//
// Rebuilt Dec 18-19, 2026 from the live pages (Gregg: "the master templates should be derived by completely analyzing every
// bit of code from those pages", and "just use Travis' Peaceful Waters listing as the example"):
//   - Sign-in is the live company portal's own Agent Sign-In (functions/_lib/agents.js): the same agents table, the same
//     texted 6-digit code, the same 30-day sign-in. One account for the portal and the app. Signing in here also signs the
//     agent in to their portal, so the app can show the live portal pages without asking again.
//   - The portal's five sections (How It Works, Pricing, What You Get, Listings, Request) and the listing pages are the
//     live pages themselves, shown inside the app (app-src). Nothing about packages, prices or the request form is
//     copied here, so the app always matches what is live.
//   - Listings are the portal's own list (PORTAL_LISTINGS), filtered per agent exactly as the portal filters them.
//
// One front door (Gregg, Dec 20: "i want to be able to send all clients to novakgs.com/app"): a cell the app doesn't know
// gets a sign-up form (name, email and the company code). The code picks the portal (AGENT_PORTALS[job].code in
// _lib/agents.js, 'uchp' for the UCHP portal); after the texted code the person joins that portal as an Agent, the same
// as signing up from the portal link (which keeps working). Wrong company codes are limited to 5 per connection an hour.
//
// Live (novakgs.com): pa_ tables, codes texted through Quo once QUO_API_KEY and QUO_FROM are set (same as the portal).
// Test copy (any other address): pa_test_ tables, no texts (the code shows on screen), and the test copy password is
// asked, the same rule the portal's test copy has. Two sample numbers sign in as test agents of the UCHP portal there.
import { AGENT_PORTALS, portalByCode, agentMode, normPhone, showPhone, firstName, listingsFor, APP_AGENTS as A } from '../../_lib/agents.js';
import { listingUrl } from '../../_lib/listing-hosts.js';
import { PORTALS, PORTAL_ROOT, logEvents, newSid, listingJob, isAdmin, adminCookie, lockedOut, noteFail } from '../../clients/[[path]].js';
import { COMPANY_PORTALS } from '../../_lib/company-portals.js';
import { checkDevPassword, devPasswordHint } from '../../_lib/portal.js';
import { sendAppSignupAlert } from '../../api/quote.js';

const APP = '/app/';
const APP_COOKIE = 'nv_app', APP_PENDING = 'nv_app_p';
const NOVAK_TEL = '+16088200224';
const portalName = (job) => Object.keys(PORTALS).find((n) => PORTALS[n] === job) || '';
const portalBase = (job) => (portalName(job) ? `${PORTAL_ROOT}${portalName(job)}/` : `/clients/${job}/`);
const jobs = () => Object.keys(AGENT_PORTALS);   // read each time: a portal can be added while the site runs
// test copy only: sample numbers that sign in as test agents of the UCHP portal (kept in pa_test_agents, never pa_agents)
const SAMPLES = {
  '+16085550101': { job: 'hamele-26-244', name: 'Test Agency Admin', first: 'Test', role: 'admin', label: 'Agency Admin' },
  '+16085550102': { job: 'hamele-26-244', name: 'Test Agent', first: 'Test', role: 'agent', label: 'Agent' },
};

const json = (body, status = 200, cookies = []) => {
  const h = new Headers({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' });
  for (const c of cookies) h.append('Set-Cookie', c);
  return new Response(JSON.stringify(body), { status, headers: h });
};
const oops = (error, status = 400, cookies = []) => json({ error }, status, cookies);
const enc = (o) => btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/=+$/, '');
const dec = (v) => { try { return JSON.parse(decodeURIComponent(escape(atob(v)))); } catch { return null; } };

// the agent's rows (one per portal)
async function rowsFor(d, mode, phone) {
  const JOBS = jobs(), q = JOBS.map(() => '?').join(',');
  const r = await d.prepare(`SELECT * FROM ${mode.P}agents WHERE phone = ? AND portal IN (${q}) ORDER BY id`).bind(phone, ...JOBS).all();
  return r.results || [];
}

// nv_app = <job>.<id>.<epoch>.<exp>.<sig>, signed with the portal's own agent key
async function appCookie(ctx, a) {
  const exp = Math.floor(Date.now() / 1000) + A.SESSION_DAYS * 86400;
  const v = `${a.id}.${a.epoch}.${exp}`;
  const sig = await A.sign(ctx.bucket, a.portal, ctx.mode, `app:${v}`);
  return `${APP_COOKIE}=${a.portal}.${v}.${sig}; Path=${APP}; Max-Age=${A.SESSION_DAYS * 86400}; HttpOnly; Secure; SameSite=Lax`;
}
async function session(ctx) {
  const p = A.cookieOf(ctx.request, APP_COOKIE).split('.');
  if (p.length !== 5) return null;
  const [job, id, epoch, exp, sig] = p;
  if (!AGENT_PORTALS[job] || !/^\d+$/.test(id) || !/^\d+$/.test(epoch) || !(Number(exp) > Date.now() / 1000)) return null;
  if (!A.safeEqual(sig, await A.sign(ctx.bucket, job, ctx.mode, `app:${id}.${epoch}.${exp}`))) return null;
  const a = await A.getAgent(ctx.env, ctx.mode, job, id);
  if (!a || a.status !== 'on' || String(a.epoch) !== epoch) return null;
  return a;
}

// texts (or, on a test copy, shows) a 6-digit code for this portal, with the portal's own limits, and keeps who is signing
// in, plus a new person's sign-up details (extra: n name, f first name, m email, r 1), in a signed 15-minute cookie
async function sendCode(ctx, phone, job, extra) {
  const { mode, d } = ctx, now = Date.now();
  // the portal's own limits: 3 codes per number per 15 minutes and 10 a day; 10 codes per connection an hour
  const [byPhone, byDay, byIp] = (await d.batch([
    d.prepare(`SELECT COUNT(*) AS n FROM ${mode.P}codes WHERE portal = ? AND phone = ? AND ts > ?`).bind(job, phone, now - 15 * 60e3),
    d.prepare(`SELECT COUNT(*) AS n FROM ${mode.P}codes WHERE portal = ? AND phone = ? AND ts > ?`).bind(job, phone, now - 86400e3),
    d.prepare(`SELECT COUNT(*) AS n FROM ${mode.P}codes WHERE ip = ? AND ts > ?`).bind(ctx.ip, now - 3600e3),
  ])).map((r) => (r.results && r.results[0] && r.results[0].n) || 0);
  if (byPhone >= 3 || byDay >= 10 || byIp >= 10) return oops('Too many codes were sent. Please wait 15 minutes and try again.', 429);
  const code = String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000));
  await d.prepare(`INSERT INTO ${mode.P}codes (portal, phone, hash, exp, ts, ip) VALUES (?, ?, ?, ?, ?, ?)`)
    .bind(job, phone, await A.sha(`${job}|${phone}|${code}`), now + A.CODE_MIN * 60e3, now, ctx.ip).run();
  if (mode.texting) {
    try { await A.sendCode(ctx.env, phone, code); } catch (e) {
      console.error('app code text failed:', String(e && e.message || e));
      return oops('We couldn’t send the text just now. Please try again in a minute, or call (608) 820-0224.', 502);
    }
  }
  const v = enc({ p: phone, j: job, e: now + 15 * 60e3, ...extra });
  const pc = `${APP_PENDING}=${v}.${await A.sign(ctx.bucket, job, mode, `apppend:${v}`)}; Path=${APP}; Max-Age=900; HttpOnly; Secure; SameSite=Lax`;
  return json({ phone: showPhone(phone), code: mode.test ? code : '', company: extra.r ? AGENT_PORTALS[job].company : '' }, 200, [pc]);
}

// the company code typed in the app: { job } for a match, or { res } with the answer to send. Wrong company codes are
// limited to 5 per connection an hour, so a code can't be guessed by trying many (live only: a test copy already asks for
// the test copy password, so strangers can't reach this step there).
async function companyCode(ctx) {
  const { mode, d, body } = ctx;
  const now = Date.now(), limit = !mode.test;
  let fails = 0;
  if (limit) {
    await d.prepare(`CREATE TABLE IF NOT EXISTS ${mode.P}appjoinfails (id INTEGER PRIMARY KEY, ip TEXT, ts INTEGER)`).run();
    fails = ((await d.prepare(`SELECT COUNT(*) AS n FROM ${mode.P}appjoinfails WHERE ip = ? AND ts > ?`).bind(ctx.ip, now - 3600e3).first()) || {}).n || 0;
    if (fails >= 5) return { res: oops('Too many company codes didn’t match. Please wait an hour, or call or text (608) 820-0224.', 429) };
  }
  const job = portalByCode(body.company);
  if (!job) {
    if (limit) await d.prepare(`INSERT INTO ${mode.P}appjoinfails (ip, ts) VALUES (?, ?)`).bind(ctx.ip, now).run();
    const typed = String(body.company || '').replace(/[^A-Za-z0-9 ]/g, '').trim().slice(0, 30);
    return { res: oops(`The company code${typed ? ` “${typed}”` : ''} didn’t match. Check it with your company, or call or text (608) 820-0224.${limit ? ` ${Math.max(0, 4 - fails)} tries left this hour.` : ''}`, 400) };
  }
  return { job };
}

// Gregg's own sign-in (Dec 21: "when i sign in, i want to be able to choose my admin page, or log in to any portal"):
// the admin password (the same one as novakgs.com/clients/, with its lockout), never a phone number. It gives the same
// 24-hour admin sign-in as the admin page, for /clients/, the portals and the app, so the app can open the admin page
// and every company portal as admin. Signing in on the admin page also signs the app in.
const adminPortals = () => Object.entries(COMPANY_PORTALS).map(([slug, p]) => ({ job: p.job, company: p.company, url: `${PORTAL_ROOT}${slug}/` }));
const adminInfo = () => ({ page: '/clients/admin/', portals: adminPortals() });
// this device has signed in as admin before (no secret: it only shows Gregg's Admin Page row in the app, which still asks
// for the admin password once the 24-hour admin sign-in has run out)
export const ADMIN_DEVICE = 'nv_admd=1; Path=/app/; Max-Age=34128000; HttpOnly; Secure; SameSite=Lax';
const adminDevice = (request) => A.cookieOf(request, 'nv_admd') === '1';

const ROUTES = {
  // ------------------------------------------------------------------------------------------------ sign-in
  'GET info': async (ctx) => json({
    test: ctx.mode.test, on: ctx.mode.on, texting: ctx.mode.texting, phone: NOVAK_TEL,
    testPassword: ctx.mode.test ? devPasswordHint(ctx.env).replace(/&rsquo;/g, '’') : '',
    samples: ctx.mode.test ? Object.entries(SAMPLES).map(([p, s]) => ({ phone: showPhone(p), label: s.label })) : [],
  }),

  'POST signin': async (ctx) => {
    const { mode, body, d } = ctx;
    if (!mode.on) return oops('Signing in with a texted code isn’t turned on yet. Call or text (608) 820-0224.', 503);
    if (mode.test && !(await checkDevPassword(ctx.env, String(body.testpw || '')))) {
      return oops(`This test copy asks for ${devPasswordHint(ctx.env).replace(/&rsquo;/g, '’')}. That password didn’t work.`, 401);
    }
    const phone = normPhone(body.phone);
    if (!phone) return oops('Enter a 10-digit US cell number.');
    let rows = await rowsFor(d, mode, phone);
    if (!rows.length && mode.test && SAMPLES[phone]) {
      const s = SAMPLES[phone], now = Date.now();
      await d.prepare(`INSERT OR IGNORE INTO ${mode.P}agents (portal, phone, name, first, role, status, all_listings, listings, epoch, created, last_seen, visits)
        VALUES (?, ?, ?, ?, ?, 'on', 1, '[]', 1, ?, ?, 0)`).bind(s.job, phone, s.name, s.first, s.role, now, now).run();
      await A.logChange(d, mode, s.job, `${s.name} (Novak app test copy)`, `Sample number ${showPhone(phone)} added`);
      rows = await rowsFor(d, mode, phone);
    }
    // a cell the app doesn't know yet: the app asks for name, email and company code (POST register)
    if (!rows.length) return json({ isNew: true, phone: showPhone(phone) });
    const on = rows.filter((r) => r.status === 'on');
    if (!on.length) return oops(`This number’s access is turned off. Ask ${AGENT_PORTALS[rows[0].portal].admin} or Novak Geospatial Solutions™.`, 403);
    return sendCode(ctx, phone, on[0].portal, {});
  },

  // first time in the app: name, email and the company code, then the texted code (POST verify adds them to the portal)
  'POST register': async (ctx) => {
    const { mode, body, d } = ctx;
    if (!mode.on) return oops('Signing up with a texted code isn’t turned on yet. Call or text (608) 820-0224.', 503);
    if (mode.test && !(await checkDevPassword(ctx.env, String(body.testpw || '')))) {
      return oops(`This test copy asks for ${devPasswordHint(ctx.env).replace(/&rsquo;/g, '’')}. That password didn’t work.`, 401);
    }
    const clean = (k, n) => String(body[k] || '').replace(/\s+/g, ' ').trim().slice(0, n);
    const phone = normPhone(body.phone), first = clean('first', 30), last = clean('last', 40);
    const email = clean('email', 120).replace(/\s/g, '').toLowerCase();
    if (!phone) return oops('Enter a 10-digit US cell number.');
    if (!first || !last) return oops('Enter your first and last name.');
    if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(email)) return oops('Enter a valid email address.');
    const rows = await rowsFor(d, mode, phone);
    if (rows.length) {   // already signed up (from the portal link or here): a plain sign-in
      const on = rows.filter((r) => r.status === 'on');
      if (!on.length) return oops(`This number’s access is turned off. Ask ${AGENT_PORTALS[rows[0].portal].admin} or Novak Geospatial Solutions™.`, 403);
      return sendCode(ctx, phone, on[0].portal, {});
    }
    const found = await companyCode(ctx);
    if (found.res) return found.res;
    return sendCode(ctx, phone, found.job, { n: `${first} ${last}`, f: first, m: email, r: 1 });
  },

  'POST verify': async (ctx) => {
    const { mode, d, body } = ctx;
    const [v, sig] = A.cookieOf(ctx.request, APP_PENDING).split('.');
    const pend = v ? dec(v) : null;
    if (!pend || !AGENT_PORTALS[pend.j] || !A.safeEqual(sig || '', await A.sign(ctx.bucket, pend.j, mode, `apppend:${v}`)) || !(pend.e > Date.now())) {
      return oops('That sign-in timed out. Enter your cell number again.', 401);
    }
    const given = String(body.code || '').replace(/\D/g, ''), now = Date.now();
    const row = await d.prepare(`SELECT * FROM ${mode.P}codes WHERE portal = ? AND phone = ? AND used = 0 AND exp > ? ORDER BY ts DESC LIMIT 1`).bind(pend.j, pend.p, now).first();
    if (!row) return oops('That code expired. Go back and send a new one.', 401);
    if (row.tries >= A.CODE_TRIES) return oops('Too many tries. Go back and send a new code.', 429);
    if (!given || !A.safeEqual(await A.sha(`${pend.j}|${pend.p}|${given}`), row.hash)) {
      await d.prepare(`UPDATE ${mode.P}codes SET tries = tries + 1 WHERE id = ?`).bind(row.id).run();
      return oops(`That code didn’t match. ${Math.max(0, A.CODE_TRIES - row.tries - 1)} tries left.`, 401);
    }
    await d.prepare(`UPDATE ${mode.P}codes SET used = 1 WHERE portal = ? AND phone = ?`).bind(pend.j, pend.p).run();
    if (pend.r && !(await d.prepare(`SELECT id FROM ${mode.P}agents WHERE portal = ? AND phone = ?`).bind(pend.j, pend.p).first())) {
      // a new sign-up with the company code: an Agent of that portal, seeing all its listings until an agency admin
      // unticks some, the same as signing up from the portal link
      await d.prepare(`INSERT INTO ${mode.P}agents (portal, phone, name, first, email, role, status, all_listings, listings, epoch, created, last_seen, visits)
        VALUES (?, ?, ?, ?, ?, 'agent', 'on', 1, '[]', 1, ?, ?, 0)`).bind(pend.j, pend.p, pend.n || 'New Agent', pend.f || null, pend.m || null, now, now).run();
      await A.logChange(d, mode, pend.j, `${pend.n || 'New Agent'} (sign-up)`, `${pend.add ? 'Added this company in the Novak app' : 'Signed up in the Novak app'} with the company code, ${showPhone(pend.p)}`);
      // email Gregg about the new person (live only; a test copy emails nobody). Runs after the answer, so a failed
      // email never holds up or undoes the sign-up.
      if (!mode.test) {
        const P = AGENT_PORTALS[pend.j];
        ctx.waitUntil(sendAppSignupAlert(ctx.env, {
          name: pend.n, phone: showPhone(pend.p), email: pend.m, company: P.company, code: P.code, when: now,
          portalUrl: new URL(ctx.request.url).origin + portalBase(pend.j),
        }));
      }
    }
    const on = (await rowsFor(d, mode, pend.p)).filter((r) => r.status === 'on');
    if (!on.length) return oops('This number’s access is turned off.', 403);
    const first = on.find((r) => r.portal === pend.j) || on[0];
    const cookies = [await appCookie(ctx, first), A.clearCookie(APP_PENDING, APP)];
    for (const a of on) {   // signed in to each of their portals too, the same as the portal's own sign-in
      const base = portalBase(a.portal), s = newSid();
      cookies.push(await A.sessionCookie(ctx.bucket, a.portal, mode, base, a), `nv_sid=${s}; Path=${base}; HttpOnly; Secure; SameSite=Lax`);
      await d.prepare(`UPDATE ${mode.P}agents SET last_seen = ?, visits = visits + 1 WHERE id = ?`).bind(now, a.id).run();
      if (!mode.test) ctx.waitUntil(logEvents(ctx.env, ctx.request, a.portal, s, [['login', 'Novak app'], ['agent', `${a.name} · ${showPhone(a.phone)}`]]));
    }
    return json({ ok: true }, 200, cookies);
  },

  // Add Company (Gregg, Dec 21: "a single phone number can register to multiple portals"): a signed-in person types
  // another company's code, gets a texted code at the same cell, and joins that portal as an Agent (POST verify), with
  // the name and email they already gave. The app then opens the new company; the switcher (POST switch) moves between them.
  'POST addcompany': async (ctx) => {
    const a = await session(ctx);
    if (!a) return oops('Please sign in.', 401);
    const found = await companyCode(ctx);
    if (found.res) return found.res;
    const mine = await rowsFor(ctx.d, ctx.mode, a.phone);
    const row = mine.find((r) => r.portal === found.job);
    if (row && row.status !== 'on') return oops(`Your access to ${AGENT_PORTALS[found.job].company} is turned off. Ask ${AGENT_PORTALS[found.job].admin} or Novak Geospatial Solutions™.`, 403);
    if (row) return oops(`You’re already in ${AGENT_PORTALS[found.job].company}. Switch to it at the top of the app.`, 409);
    return sendCode(ctx, a.phone, found.job, { n: a.name, f: a.first || null, m: a.email || null, r: 1, add: 1 });
  },

  // the company switcher: another portal this same cell already belongs to, with no new code (the cell was confirmed
  // when it joined that portal)
  'POST switch': async (ctx) => {
    const a = await session(ctx);
    if (!a) return oops('Please sign in.', 401);
    const to = (await rowsFor(ctx.d, ctx.mode, a.phone)).find((r) => r.portal === String(ctx.body.job || '') && r.status === 'on');
    if (!to) return oops('That company isn’t one of yours.', 403);
    const base = portalBase(to.portal), s = newSid();
    await ctx.d.prepare(`UPDATE ${ctx.mode.P}agents SET last_seen = ?, visits = visits + 1 WHERE id = ?`).bind(Date.now(), to.id).run();
    return json({ ok: true }, 200, [await appCookie(ctx, to), await A.sessionCookie(ctx.bucket, to.portal, ctx.mode, base, to),
      `nv_sid=${s}; Path=${base}; HttpOnly; Secure; SameSite=Lax`]);
  },

  'POST adminsignin': async (ctx) => {
    const { env, request, body } = ctx;
    if (!env.ADMIN_PASSWORD) return oops('Admin sign-in isn’t set up on this copy of the site.', 503);
    if (await lockedOut(env, ctx.ip)) return oops('Too many tries. Please wait and try again.', 429);
    const given = String(body.password || '');
    if (!given || !A.safeEqual(given, env.ADMIN_PASSWORD)) {
      ctx.waitUntil(noteFail(env, ctx.ip));
      return oops('That password didn’t work.', 401);
    }
    return json({ ok: true }, 200, [await adminCookie(env, null, APP), await adminCookie(env, null, '/clients/'), await adminCookie(env, null, PORTAL_ROOT), ADMIN_DEVICE]);
  },

  'POST signout': async (ctx) => {
    const a = await session(ctx);
    const cookies = [A.clearCookie(APP_COOKIE, APP), A.clearCookie('nv_admin', APP)];
    if (a) { const base = portalBase(a.portal); cookies.push(A.clearCookie('nv_agent', base), A.clearCookie('nv_sid', base)); }
    return json({ ok: true }, 200, cookies);
  },

  // ------------------------------------------------------------------------------------------------ who and what
  // The agent, their portal and the listings their portal shows them. Each call also renews the portal's own sign-in,
  // so a portal page opened in the app never asks again while the app is signed in.
  'GET me': async (ctx) => {
    const a = await session(ctx);
    const admin = await isAdmin(ctx.request, ctx.env);
    // Gregg signed in as admin with no agent account in the app: the admin page and every company portal
    if (!a && admin) {
      return json({ test: ctx.mode.test, admin: adminInfo(), agent: null, portal: null, portals: [], listings: [] }, 200,
        [await adminCookie(ctx.env, ctx.request, '/clients/'), await adminCookie(ctx.env, ctx.request, PORTAL_ROOT)]);
    }
    if (!a) return oops('Please sign in.', 401, [A.clearCookie(APP_COOKIE, APP)]);
    const job = a.portal, P = AGENT_PORTALS[job], base = portalBase(job), origin = new URL(ctx.request.url).origin;
    // locked: the listing page has its own password set on the admin page (LISTINGS in functions/clients), so a buyer
    // needs that password as well as the link
    const listings = await Promise.all(listingsFor(job, a).map(async (l) => {
      const lj = listingJob(l.href);
      const locked = !!(lj && await ctx.bucket.head(`${lj}/_access.json`));
      return { id: l.id, name: l.name, agent: l.agent, where: l.where, pkg: l.pkg, ac: l.ac, flown: l.flown, status: l.status,
        note: String(l.note || '').replace(/&rsquo;/g, '’'), href: l.href, img: l.img, share: new URL(listingUrl(l.href, new URL(origin).hostname), origin).href, locked };
    }));
    return json({
      test: ctx.mode.test,
      agent: { name: a.name, first: firstName(a), phone: showPhone(a.phone), admin: a.role === 'admin', role: a.role === 'admin' ? 'Agency Admin' : 'Agent' },
      portal: { job, url: base, company: P.company, admin: P.admin },
      // every company this cell belongs to, for the switcher and Add Company
      portals: (await rowsFor(ctx.d, ctx.mode, a.phone)).filter((r) => r.status === 'on' && AGENT_PORTALS[r.portal])
        .map((r) => ({ job: r.portal, company: AGENT_PORTALS[r.portal].company, role: r.role === 'admin' ? 'Agency Admin' : 'Agent', current: r.portal === job })),
      listings,
      admin: admin ? adminInfo() : null,
      adminDevice: admin || adminDevice(ctx.request),
    }, 200, [await A.sessionCookie(ctx.bucket, job, ctx.mode, base, a), ...(admin ? [await adminCookie(ctx.env, ctx.request, '/clients/'), await adminCookie(ctx.env, ctx.request, PORTAL_ROOT)] : [])]);
  },
};

export async function onRequest(context) {
  const { request, env, params } = context;
  const url = new URL(request.url);
  const path = (Array.isArray(params.path) ? params.path : [params.path || '']).filter(Boolean).join('/');
  const route = ROUTES[`${request.method} ${path}`];
  if (!route) return oops('Not found.', 404);
  if (request.method === 'POST') {
    const origin = request.headers.get('Origin');
    if (!origin || origin !== url.origin) return oops('Not allowed.', 403);
  }
  if (!env.NOVAK_DB || !env.CLIENT_DATA) return oops('The app isn’t available right now. Please try again soon.', 503);
  const mode = agentMode(env, request);
  let body = {};
  if (request.method === 'POST') {
    try { const t = await request.text(); body = t ? JSON.parse(t) : {}; } catch { return oops('Unsupported request.'); }
    if (!body || typeof body !== 'object') body = {};
  }
  const ctx = { request, env, bucket: env.CLIENT_DATA, mode, body, ip: request.headers.get('CF-Connecting-IP') || '',
    waitUntil: context.waitUntil ? context.waitUntil.bind(context) : () => {} };
  try {
    ctx.d = await A.db(env, mode.P);
    return await route(ctx);
  } catch (e) {
    console.error('app api error:', path, String(e && e.stack || e));
    return oops('Something went wrong. Please try again.', 500);
  }
}
