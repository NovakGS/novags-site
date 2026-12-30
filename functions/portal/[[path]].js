// Novak client portal at /portal/ (client side). Data and access rules: _lib/portal.js. Novak admin: _lib/portal-admin.js.
// Every page a client sees reads through a Scope bound to the company of their verified membership.
import {
  BASE, NOVAK_TEL, USER_COOKIE, PENDING_COOKIE, COMPANY_COOKIE, VIEW_COOKIE, ADMIN_COOKIE, SERVICES, FORMATS, ROLES, REQUEST_STATUSES,
  portalMode, db, Scope, esc, id, normPhone, showPhone, clearCookie, signedCookie, readSigned, userSession, userCookie, chosenCompany,
  adminSession, issueCode, checkCode, findInvite, useInvite, makeInvite, audit, activity, checkDevPassword, devPasswordHint, clientStage,
} from '../_lib/portal.js';
import {
  shell, solo, respond, go, day, when, ago, acres, place, safeUrl, propCard, projectRow, delivRow, stageChip, requestChip, progress, empty,
  roleName, size, streamFile,
} from '../_lib/portal-ui.js';
import { adminRoute } from '../_lib/portal-admin.js';
import { listingUrl } from '../_lib/listing-hosts.js';

const notFound = () => new Response('Not found.', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });
const clean = (f, k, n) => String((f && f.get(k)) || '').replace(/\s+/g, ' ').trim().slice(0, n);
const cleanLong = (f, k, n) => String((f && f.get(k)) || '').replace(/\r/g, '').trim().slice(0, n);
const devPw = (ctx) => (ctx.mode.dev ? `<label class="l">Test copy password<input type="password" name="devpw" autocomplete="off" required></label>
<p class="faint">This test copy asks for ${devPasswordHint(ctx.env)} so a stranger who finds the address can&rsquo;t get in.</p>` : '');
const devBanner = (ctx) => (ctx.mode.dev ? `<div class="banner dev"><b>Test copy</b><span>No texts are sent here. Codes show on the screen.</span></div>` : '');

export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const mode = portalMode(env, request);
  if (!mode.on) return new Response('The client portal isn\u2019t set up here.', { status: 503 });
  // This /portal/ foundation is a test-copy build only. On novakgs.com it stays off until Gregg says to put it live (Dec 20).
  if (mode.live) return notFound();
  if (url.pathname === '/portal') return Response.redirect(url.origin + BASE, 301);
  if (request.method === 'POST') {
    const origin = request.headers.get('Origin');
    if (origin && origin !== url.origin) return new Response('Not allowed.', { status: 403 });
  } else if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Not allowed.', { status: 405 });
  const d = await db(env, mode);
  const parts = url.pathname.slice(BASE.length).split('/').filter(Boolean).map((s) => decodeURIComponent(s));
  const ctx = { request, env, mode, d, url, parts, ip: request.headers.get('CF-Connecting-IP') || 'local', waitUntil: (p) => context.waitUntil(p) };
  try {
    return await route(ctx);
  } catch (e) {
    console.error('portal error:', e && e.stack || e);
    return respond(`<!doctype html><meta charset="utf-8"><title>Something went wrong</title><p style="font-family:sans-serif;padding:24px">Something went wrong. Please try again, or call (608) 820-0224.</p>`, 500);
  }
}

async function route(ctx) {
  const { parts, request } = ctx;
  const [a, b] = parts;
  if (a === 'admin') return adminRoute(ctx, parts.slice(1));
  if (a === 'join') return join(ctx, b);
  if (a === 'code') return codeStep(ctx);
  if (a === 'signout') return go(BASE, [clearCookie(USER_COOKIE), clearCookie(COMPANY_COOKIE), clearCookie(PENDING_COOKIE)]);

  // who is looking: a signed-in person, or Novak viewing as a company (read only)
  const viewer = await whoIs(ctx);
  if (!viewer) {
    if (a === 'signin' || !a) return signIn(ctx);
    return go(BASE);
  }
  if (viewer.pick) return a === 'companies' ? companies(ctx, viewer) : go(`${BASE}companies`);
  if (a === 'companies') return companies(ctx, viewer);
  if (request.method === 'POST' && viewer.viewing) return new Response('Read only in admin view.', { status: 403 });
  const v = { ...viewer, scope: new Scope(ctx.d, ctx.mode, viewer.company.company_id) };
  switch (a || '') {
    case '': case 'signin': return dashboard(ctx, v);
    case 'properties': return b ? property(ctx, v, b) : properties(ctx, v);
    case 'projects': return b ? project(ctx, v, b) : projects(ctx, v);
    case 'requests': return b ? requestPage(ctx, v, b) : go(`${BASE}projects#requests`);
    case 'request': return requestForm(ctx, v);
    case 'deliverables': return deliverables(ctx, v);
    case 'files': return download(ctx, v, b);
    case 'team': return team(ctx, v);
    case 'account': return account(ctx, v);
    default: return notFound();
  }
}

async function whoIs(ctx) {
  const { request, env, mode, d } = ctx;
  // Novak's "view as company": needs a live admin cookie and a signed view choice
  if (await adminSession(request, env, mode)) {
    const co = Number(await readSigned(request, env, mode, VIEW_COOKIE)) || 0;
    if (co) {
      const c = await d.prepare(`SELECT id, name FROM ${mode.P}companies WHERE id = ?`).bind(co).first();
      if (c) return { viewing: true, role: 'novak', company: { company_id: c.id, name: c.name }, user: null };
    }
  }
  const user = await userSession(request, env, mode, d);
  if (!user) return null;
  const company = await chosenCompany(request, env, mode, user);
  if (!company) return { user, pick: true, role: '', company: null };
  return { user, company, role: company.role, multi: user.memberships.length > 1 };
}
const V = (ctx, v, title, tab) => ({ title, tab, company: v.company, user: v.user, role: v.role, viewing: v.viewing, dev: ctx.mode.dev, multi: v.multi });

// ---------------------------------------------------------------------------------------------- sign-in
function signInPage(ctx, { error = '', phone = '', status = 200 } = {}) {
  return solo('Client Portal Sign-In', `<div><p class="kicker">Client Portal</p><h1>Sign in</h1></div>
<p class="muted">Enter your cell number and we&rsquo;ll text you a 6-digit code.${ctx.mode.dev ? ' (Test copy: the code shows on the next screen; no text is sent.)' : ''}</p>
${error ? `<p class="err" role="alert">${error}</p>` : ''}
<form class="f" method="post" action="${BASE}signin"><label class="l">Cell phone<input type="tel" name="phone" inputmode="tel" autocomplete="tel" value="${esc(phone)}" required></label>
${devPw(ctx)}<button class="btn big" type="submit">Text me a code</button></form>
<p class="faint">New to the portal? Use the invite link your company or Novak sent you. Questions? Call or text <a href="tel:${NOVAK_TEL}">(608) 820-0224</a>.</p>`,
  { status, banner: devBanner(ctx) });
}
async function signIn(ctx) {
  const { request, mode, d, env } = ctx;
  if (request.method !== 'POST') return signInPage(ctx);
  let f;
  try { f = await request.formData(); } catch { return signInPage(ctx, { error: 'Something went wrong. Please try again.', status: 400 }); }
  const raw = clean(f, 'phone', 30), phone = normPhone(raw);
  if (!phone) return signInPage(ctx, { phone: raw, error: 'Enter a 10-digit US cell number.', status: 400 });
  if (mode.dev && !(await checkDevPassword(env, String(f.get('devpw') || '')))) return signInPage(ctx, { phone: raw, error: 'That test copy password didn&rsquo;t work.', status: 401 });
  const u = await d.prepare(`SELECT id, status FROM ${mode.P}users WHERE phone = ?`).bind(phone).first();
  if (!u) return signInPage(ctx, { phone: raw, status: 404, error: 'No portal account uses that number yet. Use your company&rsquo;s invite link to join, or call (608) 820-0224.' });
  if (u.status !== 'on') return signInPage(ctx, { phone: raw, status: 403, error: 'This number&rsquo;s portal access is turned off. Call (608) 820-0224.' });
  const r = await issueCode(env, mode, d, phone, ctx.ip);
  if (!r.ok) return signInPage(ctx, { phone: raw, error: r.error, status: r.status });
  return codePage(ctx, phone, { shown: r.code, cookies: [await pendCookie(ctx, { p: phone })] });
}
async function pendCookie(ctx, pend) {
  const v = btoa(unescape(encodeURIComponent(JSON.stringify({ ...pend, e: Date.now() + 15 * 60e3 })))).replace(/=+$/, '');
  return signedCookie(ctx.env, ctx.mode, PENDING_COOKIE, v, 900);
}
async function readPend(ctx) {
  const v = await readSigned(ctx.request, ctx.env, ctx.mode, PENDING_COOKIE);
  if (!v) return null;
  try { const p = JSON.parse(decodeURIComponent(escape(atob(v)))); return p.e > Date.now() ? p : null; } catch { return null; }
}
function codePage(ctx, phone, { error = '', shown = '', status = 200, cookies = [] } = {}) {
  return solo('Enter Your Code', `<div><p class="kicker">Client Portal</p><h1>Enter your code</h1></div>
<p class="muted">We sent a 6-digit code to ${esc(showPhone(phone))}. It expires in 10 minutes.</p>
${shown ? `<p class="test">Test copy, no text sent. Your code: <b>${esc(shown)}</b></p>` : ''}${error ? `<p class="err" role="alert">${error}</p>` : ''}
<form class="f" method="post" action="${BASE}code"><label class="l">6-digit code<input class="code" type="text" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}" required autofocus></label>
<button class="btn big" type="submit">Sign in</button></form>
<p class="faint"><a href="${BASE}">Use a different number or send a new code</a></p>`, { status, cookies, banner: devBanner(ctx) });
}
async function codeStep(ctx) {
  const { request, mode, d, env } = ctx;
  const pend = await readPend(ctx);
  if (!pend) return go(BASE);
  if (request.method !== 'POST') return codePage(ctx, pend.p);
  let given = '';
  try { given = String((await request.formData()).get('code') || '').replace(/\D/g, ''); } catch {}
  const r = await checkCode(mode, d, pend.p, given);
  if (!r.ok) return codePage(ctx, pend.p, { error: r.error, status: r.status });
  const now = Date.now();
  let u = await d.prepare(`SELECT * FROM ${mode.P}users WHERE phone = ?`).bind(pend.p).first();
  if (u && u.status !== 'on') return signInPage(ctx, { error: 'This number&rsquo;s portal access is turned off. Call (608) 820-0224.', status: 403 });
  let co = 0;
  if (pend.inv) {
    // joining with an invite: check the invite again now and use one seat of it
    const inv = await d.prepare(`SELECT * FROM ${mode.P}invites WHERE id = ?`).bind(id(pend.inv)).first();
    if (!inv || !(await useInvite(d, mode, inv.id))) {
      return solo('Invite Link', `<h1>That invite link can&rsquo;t be used now</h1><p class="muted">It may have expired, been used up or been turned off. Ask your company for a new link, or call (608) 820-0224.</p>`, { status: 410 });
    }
    if (!u) {
      await d.prepare(`INSERT INTO ${mode.P}users (phone, first, last, email, status, epoch, created, last_seen, visits) VALUES (?, ?, ?, ?, 'on', 1, ?, ?, 0)`)
        .bind(pend.p, pend.f || '', pend.l || '', pend.m || null, now, now).run();
      u = await d.prepare(`SELECT * FROM ${mode.P}users WHERE phone = ?`).bind(pend.p).first();
    }
    const had = await d.prepare(`SELECT status FROM ${mode.P}memberships WHERE company_id = ? AND user_id = ?`).bind(inv.company_id, u.id).first();
    if (had && had.status !== 'on') return signInPage(ctx, { error: 'Your access to this company&rsquo;s portal is turned off. Ask your company or call (608) 820-0224.', status: 403 });
    if (!had) {
      await d.prepare(`INSERT INTO ${mode.P}memberships (company_id, user_id, role, status, invite_id, created) VALUES (?, ?, ?, 'on', ?, ?)`)
        .bind(inv.company_id, u.id, inv.role, inv.id, now).run();
      const nm = `${u.first || ''} ${u.last || ''}`.trim();
      await audit(d, mode, inv.company_id, `${nm} (invite)`, `Joined as ${roleName(inv.role)} with ${showPhone(u.phone)} using invite #${inv.id}${inv.label ? ` (${inv.label})` : ''}`);
      await activity(d, mode, inv.company_id, 'team', `${u.first || nm} joined the portal`);
    }
    co = inv.company_id;
  }
  if (!u) return signInPage(ctx, { error: 'No portal account uses that number yet.', status: 404 });
  await d.prepare(`UPDATE ${mode.P}users SET last_seen = ?, visits = visits + 1 WHERE id = ?`).bind(now, u.id).run();
  const cookies = [await userCookie(env, mode, u), clearCookie(PENDING_COOKIE)];
  if (co) cookies.push(await signedCookie(env, mode, COMPANY_COOKIE, String(co), 30 * 86400));
  return go(BASE, cookies);
}

// ---------------------------------------------------------------------------------------------- invite link
async function join(ctx, token) {
  const { request, mode, d, env } = ctx;
  const inv = await findInvite(d, mode, token);
  if (!inv || !inv.usable) {
    const why = !inv ? 'isn&rsquo;t a valid invite link' : inv.why === 'expired' ? 'has expired' : inv.why === 'used' ? 'has been used up' : 'has been turned off';
    return solo('Invite Link', `<div><p class="kicker">Client Portal</p><h1>This link ${why}</h1></div>
<p class="muted">Ask your company for a new invite link, or call or text Novak Geospatial Solutions at <a href="tel:${NOVAK_TEL}">(608) 820-0224</a>.</p>
<p class="faint"><a href="${BASE}">Already have an account? Sign in</a></p>`, { status: inv ? 410 : 404, banner: devBanner(ctx) });
  }
  const form = ({ error = '', first = '', last = '', email = '', phone = '', status = 200 } = {}) => solo(`Join ${inv.company_name}`, `<div><p class="kicker">Client Portal Invite</p>
<h1>Join ${esc(inv.company_name)}</h1></div>
<p class="muted">You&rsquo;ve been invited to the Novak Geospatial Solutions client portal for <b>${esc(inv.company_name)}</b> as a ${esc(roleName(inv.role))}. We&rsquo;ll text your cell a 6-digit code to confirm it&rsquo;s you.</p>
${error ? `<p class="err" role="alert">${error}</p>` : ''}
<form class="f" method="post" action="${BASE}join/${esc(token)}"><div class="two"><label class="l">First name<input type="text" name="first" autocomplete="given-name" value="${esc(first)}" required></label>
<label class="l">Last name<input type="text" name="last" autocomplete="family-name" value="${esc(last)}" required></label></div>
<label class="l">Email<input type="email" name="email" autocomplete="email" value="${esc(email)}" required></label>
<label class="l">Cell phone<input type="tel" name="phone" inputmode="tel" autocomplete="tel" value="${esc(phone)}" required></label>
${devPw(ctx)}<button class="btn big" type="submit">Text me a code</button></form>
<p class="faint">Already have an account with this number? Enter it above and you&rsquo;ll be added to ${esc(inv.company_name)} after the code. We use your number only for sign-in codes and your email only about your projects.</p>`,
  { status, banner: devBanner(ctx) });
  if (request.method !== 'POST') return form();
  let f;
  try { f = await request.formData(); } catch { return form({ error: 'Something went wrong. Please try again.', status: 400 }); }
  const first = clean(f, 'first', 30), last = clean(f, 'last', 40), email = clean(f, 'email', 120).replace(/\s/g, '').toLowerCase(), raw = clean(f, 'phone', 30);
  const phone = normPhone(raw), back = (error, status = 400) => form({ first, last, email, phone: raw, error, status });
  if (!first || !last) return back('Enter your first and last name.');
  if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(email)) return back('Enter a valid email address.');
  if (!phone) return back('Enter a 10-digit US cell number.');
  if (mode.dev && !(await checkDevPassword(env, String(f.get('devpw') || '')))) return back('That test copy password didn&rsquo;t work.', 401);
  const r = await issueCode(env, mode, d, phone, ctx.ip);
  if (!r.ok) return back(r.error, r.status);
  return codePage(ctx, phone, { shown: r.code, cookies: [await pendCookie(ctx, { p: phone, inv: inv.id, f: first, l: last, m: email })] });
}

async function companies(ctx, v) {
  const { request, env, mode } = ctx;
  if (!v.user) return go(BASE);
  if (request.method === 'POST') {
    let f; try { f = await request.formData(); } catch { return go(`${BASE}companies`); }
    const pick = id(f.get('company'));
    if (!v.user.memberships.some((m) => m.company_id === pick)) return go(`${BASE}companies`);
    return go(BASE, [await signedCookie(env, mode, COMPANY_COOKIE, String(pick), 30 * 86400)]);
  }
  if (!v.user.memberships.length) {
    return solo('Client Portal', `<h1>No company yet</h1><p class="muted">Your account isn&rsquo;t part of any company&rsquo;s portal right now. Use your company&rsquo;s invite link, or call (608) 820-0224.</p><p><a class="btn ghost" href="${BASE}signout">Sign out</a></p>`);
  }
  return solo('Choose a Company', `<div><p class="kicker">Client Portal</p><h1>Choose a company</h1></div>
${v.user.memberships.map((m) => `<form method="post" action="${BASE}companies"><input type="hidden" name="company" value="${m.company_id}"><button class="btn ghost big" type="submit" style="justify-content:space-between;width:100%">${esc(m.name)} <span class="chip">${esc(roleName(m.role))}</span></button></form>`).join('')}
<p class="faint"><a href="${BASE}signout">Sign out</a></p>`);
}

// ---------------------------------------------------------------------------------------------- dashboard
async function dashboard(ctx, v) {
  const s = v.scope;
  const [counts, props, active, recent, feed, reqs] = await Promise.all([s.counts(), s.properties(), s.projects({ active: true }), s.deliverables({ limit: 5 }), s.activity(10), s.requests()]);
  const openReqs = reqs.filter((r) => r.status === 'submitted' || r.status === 'reviewing');
  const name = v.user ? (v.user.first || '') : '';
  const stat = (n, label, href) => `<a class="stat" href="${href}"><b>${n}</b><span>${label}</span></a>`;
  return shell(V(ctx, v, 'Home', 'home'), `<section class="card welcome"><div><p class="kicker">${esc(v.company.name)}</p>
<h1>${name ? `Welcome back, ${esc(name)}` : 'Welcome'}</h1><p class="muted">Your properties, projects and files from Novak Geospatial Solutions, in one place.</p></div>
${v.viewing ? '' : `<a class="btn big" href="${BASE}request">Request New Project</a>`}</section>
<section class="stats">${stat(counts.active, 'Active projects', `${BASE}projects`)}${stat(counts.completed, 'Completed', `${BASE}projects?show=done`)}
${stat(counts.recent, 'New files (30 days)', `${BASE}deliverables`)}${stat(counts.open, 'Open requests', `${BASE}projects#requests`)}</section>
<section><div class="sec-hd"><div><p class="kicker">My Properties</p><h2>Properties</h2></div><a href="${BASE}properties">See all</a></div>
${props.length ? `<div class="grid three">${props.slice(0, 6).map((p) => propCard(p, `${BASE}properties/${p.id}`)).join('')}</div>`
    : empty('No properties yet. When Novak sets up a property for your company, or you request a project on a new property, it shows here.')}</section>
<div class="two-col"><section class="card"><div class="sec-hd"><div><p class="kicker">In Progress</p><h2>Active Projects</h2></div><a href="${BASE}projects">All projects</a></div>
${active.length ? `<div class="list">${active.slice(0, 5).map((p) => projectRow(p, `${BASE}projects/${p.id}`)).join('')}</div>` : empty('No active projects right now.')}
${openReqs.length ? `<p class="sm" style="margin-top:12px"><b>${openReqs.length}</b> request${openReqs.length === 1 ? '' : 's'} waiting on Novak&rsquo;s review. <a href="${BASE}projects#requests">See requests</a></p>` : ''}</section>
<section class="card"><div class="sec-hd"><div><p class="kicker">Recent Activity</p><h2>What&rsquo;s New</h2></div></div>
${feed.length ? `<div class="list">${feed.map((x) => `${x.href ? `<a class="row" href="${esc(safeUrl(x.href))}">` : '<div class="row">'}<span class="tx"><b>${esc(x.text)}</b><span class="faint">${when(x.ts)}</span></span>${x.href ? '</a>' : '</div>'}`).join('')}</div>` : empty('Nothing yet. Updates from Novak show here.')}</section></div>
<section class="card"><div class="sec-hd"><div><p class="kicker">Deliverables</p><h2>Recent Files</h2></div><a href="${BASE}deliverables">All files</a></div>
${recent.length ? `<div class="list">${recent.map((x) => delivRow(x)).join('')}</div>` : empty('No files yet. Maps, models and downloads show here once Novak publishes them.')}</section>`);
}

// ---------------------------------------------------------------------------------------------- properties
async function properties(ctx, v) {
  const props = await v.scope.properties();
  return shell(V(ctx, v, 'Properties', 'properties'), `<section><p class="kicker">Property Library</p><h1>Properties</h1>
<p class="muted" style="margin-top:6px">${props.length} propert${props.length === 1 ? 'y' : 'ies'} for ${esc(v.company.name)}.</p></section>
${props.length ? `<div class="grid three">${props.map((p) => propCard(p, `${BASE}properties/${p.id}`)).join('')}</div>`
    : empty(`No properties yet. <a href="${BASE}request">Request a project</a> on a new property to get started.`)}`);
}
async function property(ctx, v, pid) {
  const p = await v.scope.property(pid);
  if (!p) return notFound();
  const [projs, files] = await Promise.all([v.scope.projects({ property: p.id }), v.scope.deliverables({ property: p.id })]);
  const img = safeUrl(p.thumb_url), link = safeUrl(listingUrl(p.listing_url, ctx.url.hostname));
  const fact = (k, val) => (val ? `<div><dt>${k}</dt><dd>${esc(val)}</dd></div>` : '');
  return shell(V(ctx, v, p.name, 'properties'), `<p class="sm"><a href="${BASE}properties">&larr; Properties</a></p>
${img ? `<div class="hero" style="background-image:url('${esc(img)}')" role="img" aria-label="${esc(p.name)}"></div>` : ''}
<section class="card"><p class="kicker">Property</p><h1>${esc(p.name)}</h1>${p.summary ? `<p class="muted" style="margin-top:8px">${esc(p.summary)}</p>` : ''}
<dl class="facts" style="margin-top:16px">${fact('Location', place(p))}${fact('Address', p.address)}${fact('Acreage', acres(p.acres))}${fact('Projects', String(projs.length))}</dl>
<div class="inline" style="margin-top:16px">${link ? `<a class="btn" href="${esc(link)}">Open Maps &amp; Media</a>` : ''}${v.viewing ? '' : `<a class="btn ghost" href="${BASE}request?property=${p.id}">Request a project here</a>`}</div>
${link ? '<p class="faint" style="margin-top:8px">Opens this property&rsquo;s interactive maps, imagery, layers, measuring and downloads.</p>' : ''}</section>
<div class="two-col"><section class="card"><div class="sec-hd"><div><p class="kicker">History</p><h2>Projects</h2></div></div>
${projs.length ? `<div class="list">${projs.map((x) => projectRow(x, `${BASE}projects/${x.id}`)).join('')}</div>` : empty('No projects on this property yet.')}</section>
<section class="card"><div class="sec-hd"><div><p class="kicker">Deliverables</p><h2>Files</h2></div></div>
${files.length ? `<div class="list">${files.map((x) => delivRow(x)).join('')}</div>` : empty('No files for this property yet.')}</section></div>`);
}

// ---------------------------------------------------------------------------------------------- projects and requests
async function projects(ctx, v) {
  const show = ctx.url.searchParams.get('show');
  const [list, reqs] = await Promise.all([v.scope.projects({ active: show === 'done' ? false : show === 'all' ? undefined : true }), v.scope.requests()]);
  const f = (k, label) => `<a href="${BASE}projects${k ? `?show=${k}` : ''}" class="${(show || '') === k ? 'on' : ''}">${label}</a>`;
  return shell(V(ctx, v, 'Projects', 'projects'), `<section><p class="kicker">Project History</p><h1>Projects</h1></section>
<nav class="filters" aria-label="Filter projects">${f('', 'Active')}${f('done', 'Completed')}${f('all', 'All')}</nav>
<section class="card">${list.length ? `<div class="list">${list.map((p) => projectRow(p, `${BASE}projects/${p.id}`)).join('')}</div>` : empty(show === 'done' ? 'No completed projects yet.' : 'No projects to show.')}</section>
<section class="card" id="requests"><div class="sec-hd"><div><p class="kicker">Requests</p><h2>Your Requests</h2></div>${v.viewing ? '' : `<a href="${BASE}request">New request</a>`}</div>
<p class="faint" style="margin-bottom:8px">A request becomes a project once Novak reviews and accepts it.</p>
${reqs.length ? `<div class="list">${reqs.map((r) => `<a class="row" href="${BASE}requests/${r.id}"><span class="tx"><b>${esc(reqTitle(r))}</b><span class="faint">Sent ${day(r.ts)}${r.first ? ` by ${esc(r.first)}` : ''}</span></span><span class="end">${requestChip(r.status)}</span></a>`).join('')}</div>` : empty('No requests yet.')}</section>`);
}
const parseJ = (s, dflt) => { try { const x = JSON.parse(s || ''); return x == null ? dflt : x; } catch { return dflt; } };
const reqTitle = (r) => { const np = parseJ(r.new_property, null); const svc = parseJ(r.services, []); return `${r.property_name || (np && np.name) || 'New property'}${svc.length ? `: ${svc.slice(0, 2).join(', ')}${svc.length > 2 ? '…' : ''}` : ''}`; };

async function project(ctx, v, pid) {
  const p = await v.scope.project(pid);
  if (!p) return notFound();
  const [ups, files] = await Promise.all([v.scope.updates(p.id), v.scope.deliverables({ project: p.id })]);
  const fact = (k, val) => (val ? `<div><dt>${k}</dt><dd>${val}</dd></div>` : '');
  return shell(V(ctx, v, p.name, 'projects'), `<p class="sm"><a href="${BASE}projects">&larr; Projects</a></p>
<section class="card"><p class="kicker">Project</p><h1>${esc(p.name)}</h1><div class="inline" style="margin-top:10px">${stageChip(p.status)}</div>
${p.description ? `<p class="muted" style="margin-top:10px;white-space:pre-line">${esc(p.description)}</p>` : ''}
<dl class="facts" style="margin-top:16px">${fact('Property', p.property_name ? `<a href="${BASE}properties/${p.property_id}">${esc(p.property_name)}</a>` : '')}${fact('Type', esc(p.type))}
${fact('Requested', day(p.requested))}${fact('Completed', day(p.completed))}</dl></section>
<div class="two-col"><section class="card"><div class="sec-hd"><div><p class="kicker">Updates</p><h2>Project Updates</h2></div></div>
${ups.length ? `<div class="list">${ups.map((u) => `<div class="row"><span class="tx">${u.status ? `<span>${stageChip(u.status)}</span>` : ''}<b style="white-space:pre-line;font-weight:600">${esc(u.body)}</b><span class="faint">${when(u.ts)}${u.by_name ? ` · ${esc(u.by_name)}` : ''}</span></span></div>`).join('')}</div>` : empty('No updates yet.')}</section>
<section class="card"><p class="kicker">Progress</p><h2 style="margin-bottom:12px">Where It Stands</h2>${progress(p.status)}</section></div>
<section class="card"><div class="sec-hd"><div><p class="kicker">Deliverables</p><h2>Files</h2></div></div>
${files.length ? `<div class="list">${files.map((x) => delivRow(x)).join('')}</div>` : empty('Files show here once Novak publishes them.')}</section>`);
}

async function requestPage(ctx, v, rid) {
  const r = await v.scope.request(rid);
  if (!r) return notFound();
  const np = parseJ(r.new_property, null), svc = parseJ(r.services, []);
  const sent = ctx.url.searchParams.get('sent') === '1';
  return shell(V(ctx, v, 'Request', 'projects'), `<p class="sm"><a href="${BASE}projects#requests">&larr; Requests</a></p>
${sent ? '<p class="ok" role="status">Request sent. Novak will review it and follow up. It becomes a project once it&rsquo;s accepted.</p>' : ''}
<section class="card"><p class="kicker">Project Request</p><h1>${esc(reqTitle(r))}</h1><div class="inline" style="margin-top:10px">${requestChip(r.status)}<span class="faint">Sent ${when(r.ts)}</span></div>
${r.status === 'submitted' || r.status === 'reviewing' ? '<p class="note" style="margin-top:12px">This is a request, not a scheduled project yet. Novak reviews each request before it&rsquo;s accepted and scheduled.</p>' : ''}
${r.client_note ? `<p class="note" style="margin-top:12px"><b>From Novak:</b> ${esc(r.client_note)}</p>` : ''}
${r.project_id ? `<p style="margin-top:12px"><a class="btn" href="${BASE}projects/${r.project_id}">Open the project</a></p>` : ''}
<dl class="facts" style="margin-top:16px">${r.property_name ? `<div><dt>Property</dt><dd>${esc(r.property_name)}</dd></div>` : ''}
${np ? `<div><dt>New property</dt><dd>${esc(np.name || '')}</dd></div><div><dt>Location</dt><dd>${esc([np.address, np.city, np.state].filter(Boolean).join(', '))}</dd></div>${np.acres ? `<div><dt>Approx. acres</dt><dd>${esc(np.acres)}</dd></div>` : ''}` : ''}
<div><dt>Services</dt><dd>${esc(svc.join(', ') || 'Not picked')}</dd></div></dl>
${r.description ? `<h3 style="margin-top:16px">What you need</h3><p style="white-space:pre-line">${esc(r.description)}</p>` : ''}
${r.instructions ? `<h3 style="margin-top:16px">Instructions</h3><p style="white-space:pre-line">${esc(r.instructions)}</p>` : ''}
${np && np.notes ? `<h3 style="margin-top:16px">About the property</h3><p style="white-space:pre-line">${esc(np.notes)}</p>` : ''}</section>`);
}

async function requestForm(ctx, v) {
  const { request, mode, d } = ctx;
  const props = await v.scope.properties();
  const form = ({ error = '', vals = {}, status = 200 } = {}) => {
    const pick = String(vals.property || ctx.url.searchParams.get('property') || (props.length ? '' : 'new'));
    const svc = new Set(vals.services || []);
    return shell(V(ctx, v, 'Request New Project', 'request'), `<section><p class="kicker">New Request</p><h1>Request a New Project</h1>
<p class="muted" style="margin-top:6px">Tell us what you need. Novak reviews every request and follows up before anything is scheduled.</p></section>
${v.viewing ? '<p class="note">Requests can&rsquo;t be sent from the admin view.</p>' : ''}${error ? `<p class="err" role="alert">${error}</p>` : ''}
<form class="f card" method="post" action="${BASE}request">
<fieldset style="border:0;padding:0;margin:0;display:flex;flex-direction:column;gap:12px"><legend class="kicker" style="margin-bottom:8px">1. Property</legend>
${props.length ? `<label class="l">Which property?<select name="property" id="pp">${props.map((p) => `<option value="${p.id}"${pick === String(p.id) ? ' selected' : ''}>${esc(p.name)}</option>`).join('')}
<option value="new"${pick === 'new' ? ' selected' : ''}>A new property (not listed)</option></select></label>` : '<input type="hidden" name="property" value="new">'}
<div id="np" class="f" style="gap:12px"${props.length && pick !== 'new' ? ' hidden' : ''}><label class="l">Property name<input type="text" name="np_name" value="${esc(vals.np_name)}" placeholder="What you call it"></label>
<label class="l">Address or location<input type="text" name="np_address" value="${esc(vals.np_address)}" placeholder="Street address, road, or nearest crossroads"></label>
<div class="two"><label class="l">City or town<input type="text" name="np_city" value="${esc(vals.np_city)}"></label><label class="l">State<input type="text" name="np_state" value="${esc(vals.np_state || 'WI')}" maxlength="20"></label></div>
<div class="two"><label class="l">Approximate acres<input type="text" name="np_acres" inputmode="decimal" value="${esc(vals.np_acres)}"></label><label class="l">Parcel number (if known)<input type="text" name="np_parcel" value="${esc(vals.np_parcel)}"></label></div>
<label class="l">Anything else about the property<textarea name="np_notes" placeholder="Access, gates, who to call on site">${esc(vals.np_notes)}</textarea></label></div></fieldset>
<fieldset style="border:0;padding:0;margin:0"><legend class="kicker" style="margin-bottom:8px">2. Services</legend><div class="checks">
${SERVICES.map((s) => `<label class="check"><input type="checkbox" name="services" value="${esc(s)}"${svc.has(s) ? ' checked' : ''}>${esc(s)}</label>`).join('')}</div></fieldset>
<fieldset style="border:0;padding:0;margin:0;display:flex;flex-direction:column;gap:12px"><legend class="kicker" style="margin-bottom:8px">3. Details</legend>
<label class="l">What do you need, and what&rsquo;s it for?<textarea name="description" required>${esc(vals.description)}</textarea></label>
<label class="l">Timing<input type="text" name="timing" value="${esc(vals.timing)}" placeholder="For example: before listing on March 1"></label>
<label class="l">Special instructions<textarea name="instructions" placeholder="Areas to include or avoid, people to contact, deadlines">${esc(vals.instructions)}</textarea></label></fieldset>
<button class="btn big" type="submit"${v.viewing ? ' disabled' : ''}>Send Request</button>
<p class="faint">Sending this doesn&rsquo;t book or charge anything. Novak will confirm scope and pricing with you first.</p></form>
<script>(function(){var s=document.getElementById('pp'),n=document.getElementById('np');if(!s||!n)return;s.addEventListener('change',function(){n.hidden=s.value!=='new';});})();</script>`, status);
  };
  if (request.method !== 'POST') return form();
  let f;
  try { f = await request.formData(); } catch { return form({ error: 'Something went wrong. Please try again.', status: 400 }); }
  const vals = { property: clean(f, 'property', 20), services: f.getAll('services').map(String).filter((s) => SERVICES.includes(s)),
    description: cleanLong(f, 'description', 4000), instructions: cleanLong(f, 'instructions', 4000), timing: clean(f, 'timing', 200),
    np_name: clean(f, 'np_name', 120), np_address: clean(f, 'np_address', 200), np_city: clean(f, 'np_city', 80), np_state: clean(f, 'np_state', 20),
    np_acres: clean(f, 'np_acres', 20), np_parcel: clean(f, 'np_parcel', 80), np_notes: cleanLong(f, 'np_notes', 2000) };
  let propId = null, np = null;
  if (vals.property && vals.property !== 'new') {
    const p = await v.scope.property(vals.property);   // must be this company's property
    if (!p) return form({ error: 'Pick one of your properties, or choose a new property.', vals, status: 400 });
    propId = p.id;
  } else {
    if (!vals.np_name && !vals.np_address) return form({ error: 'Give the new property a name or an address.', vals, status: 400 });
    np = { name: vals.np_name || vals.np_address, address: vals.np_address, city: vals.np_city, state: vals.np_state, acres: vals.np_acres, parcel: vals.np_parcel, notes: vals.np_notes };
  }
  if (!vals.services.length) return form({ error: 'Pick at least one service.', vals, status: 400 });
  if (!vals.description) return form({ error: 'Tell us what you need.', vals, status: 400 });
  // one request a minute per person, 20 a day per company, so a stuck button can't flood Novak's list
  const now = Date.now();
  const recent = await d.prepare(`SELECT SUM(CASE WHEN user_id = ? AND ts > ? THEN 1 ELSE 0 END) AS mine, COUNT(*) AS n FROM ${mode.P}requests WHERE company_id = ? AND ts > ?`)
    .bind(v.user.id, now - 60e3, v.company.company_id, now - 86400e3).first();
  if ((recent && recent.mine) > 0 || (recent && recent.n) >= 20) return form({ error: 'A request was just sent. Please wait a minute before sending another.', vals, status: 429 });
  const instructions = [vals.timing ? `Timing: ${vals.timing}` : '', vals.instructions].filter(Boolean).join('\n\n');
  const res = await d.prepare(`INSERT INTO ${mode.P}requests (company_id, user_id, property_id, new_property, services, description, instructions, status, ts)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'submitted', ?)`).bind(v.company.company_id, v.user.id, propId, np ? JSON.stringify(np) : null,
    JSON.stringify(vals.services), vals.description, instructions, now).run();
  const rid = res.meta && res.meta.last_row_id;
  const who = `${v.user.first || ''} ${v.user.last || ''}`.trim();
  await audit(d, mode, v.company.company_id, who, `Sent request #${rid}`);
  await activity(d, mode, v.company.company_id, 'request', `${v.user.first || 'Someone'} sent a project request`, `${BASE}requests/${rid}`);
  return go(`${BASE}requests/${rid}?sent=1`);
}

// ---------------------------------------------------------------------------------------------- deliverables
async function deliverables(ctx, v) {
  const all = await v.scope.deliverables();
  const g = ctx.url.searchParams.get('type') || '';
  const groups = [...new Set(all.map((x) => (FORMATS[x.file_type] || FORMATS.other).group))];
  const list = g ? all.filter((x) => (FORMATS[x.file_type] || FORMATS.other).group === g) : all;
  return shell(V(ctx, v, 'Files', 'files'), `<section><p class="kicker">Deliverables Library</p><h1>Files</h1>
<p class="muted" style="margin-top:6px">Every file Novak has delivered to ${esc(v.company.name)}, kept as delivered.</p></section>
${groups.length > 1 ? `<nav class="filters" aria-label="Filter by kind"><a href="${BASE}deliverables" class="${g ? '' : 'on'}">All</a>${groups.map((x) => `<a href="${BASE}deliverables?type=${encodeURIComponent(x)}" class="${g === x ? 'on' : ''}">${esc(x)}</a>`).join('')}</nav>` : ''}
<section class="card">${list.length ? `<div class="list">${list.map((x) => delivRow(x)).join('')}</div>` : empty('No files yet.')}</section>`);
}
async function download(ctx, v, did) {
  const f = await v.scope.deliverableFile(did);
  if (!f || !f.r2_key || !f.r2_key.startsWith(ctx.mode.R)) return notFound();
  return streamFile(ctx, f);
}
// ---------------------------------------------------------------------------------------------- team (company owners and admins)
async function team(ctx, v) {
  const { request, mode, d } = ctx;
  if (v.role !== 'owner' && v.role !== 'admin') return go(BASE);
  const co = v.company.company_id, who = `${v.user.first || ''} ${v.user.last || ''}`.trim();
  let note = ctx.url.searchParams.get('m') || '', link = '';
  if (request.method === 'POST') {
    let f; try { f = await request.formData(); } catch { return go(`${BASE}team`); }
    const act = String(f.get('act') || '');
    if (act === 'invite') {
      // owners can invite administrators; administrators invite standard users. Owners are set by Novak only.
      const role = f.get('role') === 'admin' && v.role === 'owner' ? 'admin' : 'member';
      const days = Math.min(90, Math.max(1, Number(f.get('days')) || 14)), uses = Math.min(50, Math.max(0, Number(f.get('uses')) || 0));
      const token = await makeInvite(d, mode, co, { role, label: clean(f, 'label', 80), days, maxUses: uses, by: who });
      await audit(d, mode, co, who, `Made a ${roleName(role)} invite link (${days} days${uses ? `, ${uses} uses` : ''})`);
      link = `${ctx.url.origin}/app/#/join/${token}`;   // invites open the Novak app (Dec 18)
      note = 'Invite link made. Copy it now: for security it&rsquo;s shown only once.';
    } else if (act === 'revoke') {
      const r = await d.prepare(`UPDATE ${mode.P}invites SET revoked = 1 WHERE id = ? AND company_id = ?`).bind(id(f.get('invite')), co).run();
      if (r.meta && r.meta.changes) await audit(d, mode, co, who, `Turned off invite #${id(f.get('invite'))}`);
      return go(`${BASE}team?m=${encodeURIComponent('Invite link turned off.')}`);
    } else if (act === 'member') {
      // turn a standard user (or, for owners, an administrator) off or on, never yourself or an owner
      const m = await d.prepare(`SELECT m.*, u.first, u.last FROM ${mode.P}memberships m JOIN ${mode.P}users u ON u.id = m.user_id WHERE m.id = ? AND m.company_id = ?`).bind(id(f.get('mid')), co).first();
      const can = m && m.user_id !== v.user.id && m.role !== 'owner' && (m.role === 'member' || v.role === 'owner');
      if (!can) return go(`${BASE}team?m=${encodeURIComponent('You can&rsquo;t change that person.')}`);
      const on = f.get('status') === 'on' ? 'on' : 'off';
      await d.prepare(`UPDATE ${mode.P}memberships SET status = ? WHERE id = ? AND company_id = ?`).bind(on, m.id, co).run();
      await audit(d, mode, co, who, `Turned ${on} ${m.first} ${m.last}'s access`);
      return go(`${BASE}team?m=${encodeURIComponent(`${m.first}'s access turned ${on}.`)}`);
    }
  }
  const [members, invites] = await Promise.all([v.scope.members(), v.scope.invites()]);
  const live = invites.filter((i) => !i.revoked && !(i.expires && i.expires < Date.now()) && !(i.max_uses && i.uses >= i.max_uses));
  return shell(V(ctx, v, 'Team & Access', 'team'), `<section><p class="kicker">Team &amp; Access</p><h1>People at ${esc(v.company.name)}</h1></section>
${note ? `<p class="ok" role="status">${note}</p>` : ''}${link ? `<code class="link">${esc(link)}</code>` : ''}
<section class="card"><div class="scroll"><table class="tbl stack"><thead><tr><th>Name</th><th>Role</th><th>Last seen</th><th>Access</th></tr></thead><tbody>
${members.map((m) => `<tr><td><b>${esc(`${m.first || ''} ${m.last || ''}`)}</b><br><span class="faint">${esc(showPhone(m.phone))}${m.email ? ` · ${esc(m.email)}` : ''}</span></td><td data-l="Role">${esc(roleName(m.role))}</td><td class="sm" data-l="Last seen">${esc(ago(m.last_seen) || 'Never')}</td>
<td>${m.id !== v.user.id && m.role !== 'owner' && (m.role === 'member' || v.role === 'owner') && !v.viewing ? `<form method="post" action="${BASE}team"><input type="hidden" name="act" value="member"><input type="hidden" name="mid" value="${m.mid}"><input type="hidden" name="status" value="${m.status === 'on' ? 'off' : 'on'}"><button class="btn small ${m.status === 'on' ? 'ghost' : ''}" type="submit">${m.status === 'on' ? 'Turn off' : 'Turn on'}</button></form>` : `<span class="chip ${m.status === 'on' ? '' : 'gray'}">${m.status === 'on' ? 'On' : 'Off'}</span>`}</td></tr>`).join('')}
</tbody></table></div></section>
<section class="card"><p class="kicker">Invite Links</p><h2 style="margin-bottom:8px">Invite someone</h2>
<p class="muted sm" style="margin-bottom:12px">Anyone with a link can join ${esc(v.company.name)} after confirming their cell with a code. Links expire, can be limited to a number of uses, and can be turned off.</p>
<form class="f" method="post" action="${BASE}team"><input type="hidden" name="act" value="invite"><div class="two">
<label class="l">Role<select name="role"><option value="member">Standard User</option>${v.role === 'owner' ? '<option value="admin">Company Administrator</option>' : ''}</select></label>
<label class="l">Label (for you)<input type="text" name="label" placeholder="For example: Field team"></label>
<label class="l">Expires after<select name="days"><option value="1">1 day</option><option value="7">7 days</option><option value="14" selected>14 days</option><option value="30">30 days</option></select></label>
<label class="l">Uses<select name="uses"><option value="1">1 person</option><option value="5">5 people</option><option value="0">No limit</option></select></label></div>
<button class="btn" type="submit"${v.viewing ? ' disabled' : ''}>Make invite link</button></form>
${live.length ? `<h3 style="margin-top:18px">Open links</h3><div class="list">${live.map((i) => `<div class="row"><span class="tx"><b>${esc(i.label || roleName(i.role))}</b><span class="faint">${esc(roleName(i.role))} · ${i.uses}${i.max_uses ? ` of ${i.max_uses}` : ''} used · expires ${day(i.expires) || 'never'}</span></span>
<span class="end"><form method="post" action="${BASE}team"><input type="hidden" name="act" value="revoke"><input type="hidden" name="invite" value="${i.id}"><button class="btn small ghost" type="submit">Turn off</button></form></span></div>`).join('')}</div>` : ''}</section>`);
}

async function account(ctx, v) {
  const { request, mode, d } = ctx;
  if (!v.user) return go(BASE);
  if (request.method === 'POST') {
    let f; try { f = await request.formData(); } catch { return go(`${BASE}account`); }
    if (f.get('act') === 'everywhere') {
      await d.prepare(`UPDATE ${mode.P}users SET epoch = epoch + 1 WHERE id = ?`).bind(v.user.id).run();
      return go(BASE, [clearCookie(USER_COOKIE), clearCookie(COMPANY_COOKIE)]);
    }
  }
  const u = v.user;
  return shell(V(ctx, v, 'Your Account', ''), `<section class="card"><p class="kicker">Your Account</p><h1>${esc(`${u.first || ''} ${u.last || ''}`)}</h1>
<dl class="facts" style="margin-top:14px"><div><dt>Cell</dt><dd>${esc(showPhone(u.phone))}</dd></div><div><dt>Email</dt><dd>${esc(u.email || '')}</dd></div>
<div><dt>Company</dt><dd>${esc(v.company.name)}</dd></div><div><dt>Role</dt><dd>${esc(roleName(v.role))}</dd></div></dl>
<p class="faint" style="margin-top:12px">To change your name, email or number, call or text Novak at (608) 820-0224.</p>
<div class="inline" style="margin-top:16px"><a class="btn ghost" href="${BASE}signout">Sign out</a>
<form method="post" action="${BASE}account"><input type="hidden" name="act" value="everywhere"><button class="btn ghost" type="submit">Sign out on every device</button></form></div></section>`);
}
