// Novak client portal: Novak's admin pages at /portal/admin/ (function over looks, per Gregg's spec).
// Live: signed in with ADMIN_PASSWORD. Test copies: the dev password (see checkAdminPassword in _lib/portal.js).
import {
  BASE, ADMIN_COOKIE, VIEW_COOKIE, USER_COOKIE, COMPANY_COOKIE, STAGES, STATUSES, DONE_FROM, stageIndex, clientStage, SERVICES, FORMATS, formatOf,
  ROLES, REQUEST_STATUSES, esc, id, showPhone, normPhone, clearCookie, signedCookie, adminSession, adminCookie, checkAdminPassword, devPasswordHint,
  lockedOut, noteFail, makeInvite, audit, activity, randomToken, userCookie,
} from './portal.js';
import { respond, go, day, when, ago, acres, place, safeUrl, progress, stageChip, requestChip, empty, roleName, size, icon, streamFile } from './portal-ui.js';

const WHO = 'Novak';
const notFound = () => new Response('Not found.', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
const clean = (f, k, n) => String((f && f.get(k)) || '').replace(/\s+/g, ' ').trim().slice(0, n);
const cleanLong = (f, k, n) => String((f && f.get(k)) || '').replace(/\r/g, '').trim().slice(0, n);
const num = (v) => { const x = parseFloat(String(v || '').replace(/[^\d.\-]/g, '')); return Number.isFinite(x) ? x : null; };
const dateMs = (v) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v || '')); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], 18) : null; };
const dateVal = (ms) => (ms ? new Date(ms).toISOString().slice(0, 10) : '');
const parseJ = (s, dflt) => { try { const x = JSON.parse(s || ''); return x == null ? dflt : x; } catch { return dflt; } };
const A = `${BASE}admin/`;

function shell(ctx, title, tab, inner, status = 200, cookies = []) {
  const t = (k, href, label) => `<a href="${href}" class="${tab === k ? 'on' : ''}">${label}</a>`;
  return respond(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow"><title>${esc(title)} | Portal Admin</title><link rel="icon" href="/favicon.ico">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Open+Sans:wght@400;600;700;800&display=swap"><link rel="stylesheet" href="/portal-assets/portal.css?v=20261217b"></head><body>
${ctx.mode.dev ? '<div class="banner dev"><b>Test copy</b><span>Separate cp_dev_ data. No texts are sent.</span></div>' : ''}
<header class="hd"><div class="hd-in"><a href="${A}"><picture><source srcset="/logo-light-v2.webp?v=20261203" type="image/webp"><img src="/logo-light-v2.png?v=20261203" alt="Novak Geospatial Solutions" width="571" height="262"></picture></a>
<div class="co"><b>Client Portal Admin</b><span>Novak Geospatial Solutions</span></div><div class="me"><a class="pill" href="${A}signout">Sign out</a></div></div></header>
<div class="wrap" style="padding-bottom:40px"><nav class="side anav" aria-label="Admin">${t('home', A, `${icon('admin')} Overview`)}${t('requests', `${A}requests`, `${icon('plus')} Requests`)}
${t('projects', `${A}projects`, `${icon('projects')} Projects`)}</nav><main>${inner}</main></div></body></html>`, status, cookies);
}
const back = (href, label) => `<p class="sm"><a href="${href}">&larr; ${label}</a></p>`;
const msg = (ctx) => { const m = ctx.url.searchParams.get('m'); return m ? `<p class="ok" role="status">${esc(m)}</p>` : ''; };
const done = (href, m) => go(`${href}${href.includes('?') ? '&' : '?'}m=${encodeURIComponent(m)}`);

export async function adminRoute(ctx, parts) {
  const { request, env, mode, d } = ctx;
  const [a, b, c] = parts;
  if (a === 'signout') return go(A, [clearCookie(ADMIN_COOKIE), clearCookie(VIEW_COOKIE)]);
  if (!(await adminSession(request, env, mode))) {
    if (a === 'signin' && request.method === 'POST') {
      if (await lockedOut(d, mode, ctx.ip)) return loginPage(ctx, 'Too many tries. Please wait 15 minutes.', 429);
      let given = '';
      try { given = String((await request.formData()).get('password') || ''); } catch {}
      if (!(await checkAdminPassword(env, mode, given))) { await noteFail(d, mode, ctx.ip); return loginPage(ctx, 'That password didn&rsquo;t work.', 401); }
      return go(A, [await adminCookie(env, mode)]);
    }
    return loginPage(ctx, '', a ? 401 : 200);
  }
  if (a === 'view') {
    if (b === 'end') {
      const co = Number(String(ctx.url.searchParams.get('co') || '')) || 0;
      return go(co ? `${A}companies/${co}` : A, [clearCookie(VIEW_COOKIE)]);
    }
    const co = await company(ctx, b);
    if (!co) return notFound();
    return go(BASE, [await signedCookie(env, mode, VIEW_COOKIE, String(co.id), 4 * 3600), clearCookie(COMPANY_COOKIE)]);
  }
  if (a === 'dev' && mode.dev && request.method === 'POST') return devTools(ctx, b, c);
  switch (a || '') {
    case '': return overview(ctx);
    case 'companies': return b ? companyPage(ctx, b) : createCompany(ctx);
    case 'requests': return b ? requestPage(ctx, b) : requestsList(ctx);
    case 'projects': return b ? projectPage(ctx, b) : projectsList(ctx);
    case 'properties': return propertyPage(ctx, b);
    case 'listings': return listingPage(ctx, b);
    case 'deliverables': return deliverablePage(ctx, b);
    case 'files': return fileDownload(ctx, b);
    default: return notFound();
  }
}

function loginPage(ctx, error = '', status = 200) {
  return respond(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex, nofollow">
<title>Portal Admin Sign-In</title><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Open+Sans:wght@400;600;700;800&display=swap"><link rel="stylesheet" href="/portal-assets/portal.css?v=20261217b"></head><body>
${ctx.mode.dev ? '<div class="banner dev"><b>Test copy</b></div>' : ''}<div class="solo"><main class="card"><div><p class="kicker">Novak Only</p><h1>Client Portal Admin</h1></div>
<p class="muted">${ctx.mode.live ? 'Sign in with the admin password (the same one as the client admin pages).' : `Test copy: sign in with ${devPasswordHint(ctx.env)}.`}</p>
${error ? `<p class="err" role="alert">${error}</p>` : ''}<form class="f" method="post" action="${A}signin"><label class="l">Password<input type="password" name="password" autocomplete="current-password" required autofocus></label>
<button class="btn big" type="submit">Sign in</button></form></main></div></body></html>`, status);
}

// ---------------------------------------------------------------------------------------------- lookups (Novak sees every company)
const company = (ctx, cid) => ctx.d.prepare(`SELECT * FROM ${ctx.mode.P}companies WHERE id = ?`).bind(id(cid)).first();
const rows = async (stmt) => (await stmt.all()).results || [];
const propsOf = (ctx, co) => rows(ctx.d.prepare(`SELECT * FROM ${ctx.mode.P}properties WHERE company_id = ? ORDER BY status = 'archived', name COLLATE NOCASE`).bind(co));
const projectsOf = (ctx, co) => rows(ctx.d.prepare(`SELECT p.*, pr.name AS property_name FROM ${ctx.mode.P}projects p LEFT JOIN ${ctx.mode.P}properties pr ON pr.id = p.property_id AND pr.company_id = p.company_id WHERE p.company_id = ? ORDER BY COALESCE(p.updated, p.created) DESC`).bind(co));
// an id from a form is used only if that record belongs to the same company
async function ownedId(ctx, table, rid, co) {
  const n = id(rid);
  if (!n) return null;
  const r = await ctx.d.prepare(`SELECT id FROM ${ctx.mode.P}${table} WHERE id = ? AND company_id = ?`).bind(n, co).first();
  return r ? r.id : null;
}
const opt = (v, label, sel) => `<option value="${esc(v)}"${String(sel) === String(v) ? ' selected' : ''}>${esc(label)}</option>`;
const propSelect = (props, sel, name = 'property_id', blank = 'No property') => `<select name="${name}">${opt('', blank, sel || '')}${props.filter((p) => p.status !== 'archived' || String(p.id) === String(sel)).map((p) => opt(p.id, p.name, sel)).join('')}</select>`;
const projSelect = (projs, sel, blank = 'No project') => `<select name="project_id">${opt('', blank, sel || '')}${projs.map((p) => opt(p.id, `${p.name}${p.property_name ? ` (${p.property_name})` : ''}`, sel)).join('')}</select>`;

// ---------------------------------------------------------------------------------------------- overview
async function overview(ctx) {
  const P = ctx.mode.P;
  const [cos, reqs, log] = await Promise.all([
    rows(ctx.d.prepare(`SELECT c.*, (SELECT COUNT(*) FROM ${P}memberships m WHERE m.company_id = c.id AND m.status = 'on') AS n_members,
      (SELECT COUNT(*) FROM ${P}properties p WHERE p.company_id = c.id AND p.status != 'archived') AS n_props,
      (SELECT COUNT(*) FROM ${P}projects p WHERE p.company_id = c.id) AS n_projects,
      (SELECT COUNT(*) FROM ${P}requests r WHERE r.company_id = c.id AND r.status IN ('submitted','reviewing')) AS n_open
      FROM ${P}companies c ORDER BY c.status != 'active', c.name COLLATE NOCASE`)),
    rows(ctx.d.prepare(`SELECT r.*, c.name AS company_name, pr.name AS property_name FROM ${P}requests r JOIN ${P}companies c ON c.id = r.company_id
      LEFT JOIN ${P}properties pr ON pr.id = r.property_id WHERE r.status IN ('submitted','reviewing') ORDER BY r.ts DESC LIMIT 20`)),
    rows(ctx.d.prepare(`SELECT l.*, c.name AS company_name FROM ${P}log l LEFT JOIN ${P}companies c ON c.id = l.company_id ORDER BY l.ts DESC LIMIT 25`)),
  ]);
  let dev = '';
  if (ctx.mode.dev) {
    const demo = await rows(ctx.d.prepare(`SELECT u.id, u.first, u.last, m.role, c.name FROM ${P}users u JOIN ${P}memberships m ON m.user_id = u.id JOIN ${P}companies c ON c.id = m.company_id WHERE u.phone LIKE '+1608555%' ORDER BY c.name, m.role`));
    dev = `<section class="card" style="border-color:#e0b450"><p class="kicker">Test Copy Only</p><h2>Demo data</h2>
<p class="muted sm" style="margin:6px 0 12px">Fictional sample companies for testing, kept in the separate cp_dev_ tables. Never on the live portal.</p>
<div class="inline"><form method="post" action="${A}dev/demo"><button class="btn small" type="submit">Load demo data</button></form>
<form method="post" action="${A}dev/clear"><button class="btn small warn" type="submit">Remove demo data</button></form></div>
${demo.length ? `<h3 style="margin-top:14px">Sign in as a demo person</h3><div class="inline" style="margin-top:8px">${demo.map((u) => `<form method="post" action="${A}dev/as/${u.id}"><button class="btn small ghost" type="submit">${esc(u.first)} ${esc(u.last)} &middot; ${esc(roleName(u.role))}, ${esc(u.name)}</button></form>`).join('')}</div>` : ''}</section>`;
  }
  return shell(ctx, 'Overview', 'home', `<section><p class="kicker">Novak Admin</p><h1>Client Portal</h1></section>${msg(ctx)}
<section class="card"><div class="sec-hd"><div><p class="kicker">Waiting On Novak</p><h2>Open Requests</h2></div><a href="${A}requests">All requests</a></div>
${reqs.length ? `<div class="list">${reqs.map((r) => reqRow(r)).join('')}</div>` : empty('No open requests.')}</section>
<section class="card"><div class="sec-hd"><div><p class="kicker">Clients</p><h2>Companies</h2></div></div>
${cos.length ? `<div class="scroll"><table class="tbl"><thead><tr><th>Company</th><th>People</th><th>Properties</th><th>Projects</th><th>Open requests</th></tr></thead><tbody>
${cos.map((c) => `<tr><td><a href="${A}companies/${c.id}"><b>${esc(c.name)}</b></a>${c.status !== 'active' ? ' <span class="chip gray">Closed</span>' : ''}</td><td>${c.n_members}</td><td>${c.n_props}</td><td>${c.n_projects}</td><td>${c.n_open ? `<span class="chip warn">${c.n_open}</span>` : '0'}</td></tr>`).join('')}
</tbody></table></div>` : empty('No companies yet.')}
<details class="box" style="margin-top:14px"><summary>Add a company</summary><div><form class="f" method="post" action="${A}companies">
<label class="l">Company name<input type="text" name="name" required></label><label class="l">Notes (Novak only)<textarea name="notes"></textarea></label>
<button class="btn" type="submit">Add company</button></form></div></details></section>${dev}
<section class="card"><p class="kicker">Change Log</p><h2 style="margin-bottom:8px">Recent changes</h2>${log.length ? `<div class="list">${log.map((l) => `<div class="row"><span class="tx"><b style="font-weight:600">${esc(l.what)}</b><span class="faint">${when(l.ts)} · ${esc(l.who)}${l.company_name ? ` · ${esc(l.company_name)}` : ''}</span></span></div>`).join('')}</div>` : empty('Nothing yet.')}</section>`);
}
const reqTitle = (r) => { const np = parseJ(r.new_property, null); return r.property_name || (np && np.name) || 'New property'; };
const reqRow = (r) => `<a class="row" href="${A}requests/${r.id}"><span class="tx"><b>${esc(r.company_name ? `${r.company_name}: ` : '')}${esc(reqTitle(r))}</b><span class="faint">#${r.id} · ${when(r.ts)} · ${esc(parseJ(r.services, []).join(', '))}</span></span><span class="end">${requestChip(r.status)}</span></a>`;

async function createCompany(ctx) {
  if (ctx.request.method !== 'POST') return go(A);
  const f = await ctx.request.formData();
  const name = clean(f, 'name', 120);
  if (!name) return done(A, 'Give the company a name.');
  const now = Date.now();
  const r = await ctx.d.prepare(`INSERT INTO ${ctx.mode.P}companies (name, status, notes, created, updated) VALUES (?, 'active', ?, ?, ?)`).bind(name, cleanLong(f, 'notes', 2000), now, now).run();
  const co = r.meta.last_row_id;
  await audit(ctx.d, ctx.mode, co, WHO, `Added company ${name}`);
  return done(`${A}companies/${co}`, 'Company added. Next: make an owner invite link below.');
}

// ---------------------------------------------------------------------------------------------- one company
async function companyPage(ctx, cid) {
  const { request, mode, d } = ctx;
  const c = await company(ctx, cid);
  if (!c) return notFound();
  const P = mode.P, here = `${A}companies/${c.id}`;
  let link = '', note = '';
  if (request.method === 'POST') {
    const f = await request.formData();
    const act = String(f.get('act') || '');
    if (act === 'company') {
      const name = clean(f, 'name', 120) || c.name, status = f.get('status') === 'closed' ? 'closed' : 'active';
      await d.prepare(`UPDATE ${P}companies SET name = ?, status = ?, notes = ?, updated = ? WHERE id = ?`).bind(name, status, cleanLong(f, 'notes', 2000), Date.now(), c.id).run();
      await audit(d, mode, c.id, WHO, `Updated company details (${name}, ${status})`);
      return done(here, 'Company saved.');
    }
    if (act === 'invite') {
      const role = ROLES[f.get('role')] ? String(f.get('role')) : 'member';
      const days = Math.min(90, Math.max(1, Number(f.get('days')) || 14)), uses = Math.min(100, Math.max(0, Number(f.get('uses')) || 0));
      const token = await makeInvite(d, mode, c.id, { role, label: clean(f, 'label', 80), days, maxUses: uses, by: WHO });
      await audit(d, mode, c.id, WHO, `Made a ${roleName(role)} invite link (${days} days${uses ? `, ${uses} uses` : ', no use limit'})`);
      link = `${ctx.url.origin}/app/#/join/${token}`;   // invites open the Novak app (Dec 18)
      note = 'Invite link made. Copy it now: it&rsquo;s shown only once (only a hash of it is stored).';
    } else if (act === 'revoke') {
      await d.prepare(`UPDATE ${P}invites SET revoked = 1 WHERE id = ? AND company_id = ?`).bind(id(f.get('invite')), c.id).run();
      await audit(d, mode, c.id, WHO, `Turned off invite #${id(f.get('invite'))}`);
      return done(here, 'Invite link turned off.');
    } else if (act === 'member') {
      const mid = id(f.get('mid'));
      const m = await d.prepare(`SELECT m.*, u.first, u.last FROM ${P}memberships m JOIN ${P}users u ON u.id = m.user_id WHERE m.id = ? AND m.company_id = ?`).bind(mid, c.id).first();
      if (!m) return done(here, 'No such person.');
      const role = ROLES[f.get('role')] ? String(f.get('role')) : m.role, status = f.get('status') === 'off' ? 'off' : 'on';
      await d.prepare(`UPDATE ${P}memberships SET role = ?, status = ? WHERE id = ? AND company_id = ?`).bind(role, status, m.id, c.id).run();
      await audit(d, mode, c.id, WHO, `Set ${m.first} ${m.last} to ${roleName(role)}, access ${status}`);
      return done(here, `${m.first} ${m.last} saved.`);
    } else if (act === 'property') {
      const pid = await saveProperty(ctx, c.id, null, f);
      return pid ? done(`${A}properties/${pid}`, 'Property added.') : done(here, 'Give the property a name.');
    } else if (act === 'project') {
      const pid = await newProject(ctx, c.id, f);
      return pid ? done(`${A}projects/${pid}`, 'Project added.') : done(here, 'Give the project a name.');
    } else if (act === 'upload') {
      const r = await upload(ctx, c.id, f);
      return done(here + '#files', r);
    } else if (act === 'listing') {
      const lid = await saveListing(ctx, c.id, null, f);
      return lid ? done(`${A}listings/${lid}`, 'Listing added. The company sees it in the app.') : done(here + '#listings', 'Give the listing a name and its page address.');
    }
  }
  const listings = await rows(d.prepare(`SELECT * FROM ${P}listings WHERE company_id = ? ORDER BY hidden, COALESCE(updated, created) DESC`).bind(c.id));
  const [members, invites, props, projs, reqs, files, log] = await Promise.all([
    rows(d.prepare(`SELECT m.id AS mid, m.role, m.status, m.created, u.first, u.last, u.phone, u.email, u.last_seen FROM ${P}memberships m JOIN ${P}users u ON u.id = m.user_id WHERE m.company_id = ? ORDER BY m.role = 'owner' DESC, u.first`).bind(c.id)),
    rows(d.prepare(`SELECT * FROM ${P}invites WHERE company_id = ? ORDER BY created DESC LIMIT 30`).bind(c.id)),
    propsOf(ctx, c.id), projectsOf(ctx, c.id),
    rows(d.prepare(`SELECT r.*, pr.name AS property_name FROM ${P}requests r LEFT JOIN ${P}properties pr ON pr.id = r.property_id WHERE r.company_id = ? ORDER BY r.ts DESC LIMIT 30`).bind(c.id)),
    rows(d.prepare(`SELECT dl.*, p.name AS project_name, pr.name AS property_name FROM ${P}deliverables dl LEFT JOIN ${P}projects p ON p.id = dl.project_id LEFT JOIN ${P}properties pr ON pr.id = dl.property_id WHERE dl.company_id = ? ORDER BY dl.uploaded DESC LIMIT 60`).bind(c.id)),
    rows(d.prepare(`SELECT * FROM ${P}log WHERE company_id = ? ORDER BY ts DESC LIMIT 30`).bind(c.id)),
  ]);
  const inviteState = (i) => (i.revoked ? 'Off' : i.expires && i.expires < Date.now() ? 'Expired' : i.max_uses && i.uses >= i.max_uses ? 'Used up' : 'Open');
  return shell(ctx, c.name, 'home', `${back(A, 'Overview')}<section class="card"><div class="sec-hd"><div><p class="kicker">Company</p><h1>${esc(c.name)}</h1></div>
<a class="btn ghost" href="${A}view/${c.id}">View as this company</a></div>${c.status !== 'active' ? '<p class="note">Closed: nobody at this company can sign in to it.</p>' : ''}
<details class="box"><summary>Edit company</summary><div><form class="f" method="post" action="${here}"><input type="hidden" name="act" value="company">
<label class="l">Name<input type="text" name="name" value="${esc(c.name)}" required></label><label class="l">Status<select name="status">${opt('active', 'Active', c.status)}${opt('closed', 'Closed (no sign-in)', c.status)}</select></label>
<label class="l">Notes (Novak only)<textarea name="notes">${esc(c.notes)}</textarea></label><button class="btn" type="submit">Save</button></form></div></details></section>
${msg(ctx)}${note ? `<p class="ok" role="status">${note}</p>` : ''}${link ? `<code class="link">${esc(link)}</code>` : ''}
<section class="card" id="people"><p class="kicker">Access</p><h2 style="margin-bottom:10px">People</h2>
${members.length ? `<div class="scroll"><table class="tbl"><thead><tr><th>Name</th><th>Role and access</th><th>Last seen</th></tr></thead><tbody>${members.map((m) => `<tr><td><b>${esc(`${m.first} ${m.last}`)}</b><br><span class="faint">${esc(showPhone(m.phone))}${m.email ? ` · ${esc(m.email)}` : ''}</span></td>
<td><form class="inline" method="post" action="${here}"><input type="hidden" name="act" value="member"><input type="hidden" name="mid" value="${m.mid}"><select name="role" style="width:auto">${Object.keys(ROLES).map((r) => opt(r, ROLES[r], m.role)).join('')}</select>
<select name="status" style="width:auto">${opt('on', 'On', m.status)}${opt('off', 'Off', m.status)}</select><button class="btn small" type="submit">Save</button></form></td><td class="sm">${esc(ago(m.last_seen) || 'Never')}</td></tr>`).join('')}</tbody></table></div>` : empty('Nobody has joined yet. Make an owner invite link below and send it to the company&rsquo;s main contact.')}
<details class="box" style="margin-top:14px"><summary>Make an invite link</summary><div><form class="f" method="post" action="${here}"><input type="hidden" name="act" value="invite"><div class="two">
<label class="l">Role<select name="role">${Object.keys(ROLES).map((r) => opt(r, ROLES[r], members.length ? 'member' : 'owner')).join('')}</select></label><label class="l">Label<input type="text" name="label" placeholder="Who it&rsquo;s for"></label>
<label class="l">Expires after<select name="days">${[1, 7, 14, 30, 90].map((x) => opt(x, `${x} day${x > 1 ? 's' : ''}`, 14)).join('')}</select></label>
<label class="l">Uses<select name="uses">${opt(1, '1 person', 1)}${opt(5, '5 people', 1)}${opt(25, '25 people', 1)}${opt(0, 'No limit', 1)}</select></label></div>
<button class="btn" type="submit">Make link</button></form></div></details>
${invites.length ? `<h3 style="margin-top:14px">Invite links</h3><div class="scroll"><table class="tbl"><thead><tr><th>Link</th><th>Uses</th><th>Expires</th><th></th></tr></thead><tbody>${invites.map((i) => `<tr><td>${esc(i.label || roleName(i.role))}<br><span class="faint">${esc(roleName(i.role))} · made ${day(i.created)} by ${esc(i.created_by)}</span></td><td>${i.uses}${i.max_uses ? ` / ${i.max_uses}` : ''}</td><td class="sm">${day(i.expires) || 'Never'}</td>
<td>${inviteState(i) === 'Open' ? `<form method="post" action="${here}"><input type="hidden" name="act" value="revoke"><input type="hidden" name="invite" value="${i.id}"><button class="btn small ghost" type="submit">Turn off</button></form>` : `<span class="chip gray">${inviteState(i)}</span>`}</td></tr>`).join('')}</tbody></table></div>` : ''}</section>
<section class="card"><p class="kicker">Requests</p><h2 style="margin-bottom:8px">Project requests</h2>${reqs.length ? `<div class="list">${reqs.map((r) => reqRow(r)).join('')}</div>` : empty('No requests yet.')}</section>
<section class="card"><p class="kicker">Properties</p><h2 style="margin-bottom:8px">Properties</h2>${props.length ? `<div class="list">${props.map((p) => `<a class="row" href="${A}properties/${p.id}"><span class="tx"><b>${esc(p.name)}</b><span class="faint">${esc([place(p), acres(p.acres)].filter(Boolean).join(' · '))}</span></span><span class="end">${p.status === 'archived' ? '<span class="chip gray">Archived</span>' : ''}</span></a>`).join('')}</div>` : empty('No properties yet.')}
<details class="box" style="margin-top:14px"><summary>Add a property</summary><div>${propertyForm(`${here}`, {}, 'property')}</div></details></section>
<section class="card"><p class="kicker">Projects</p><h2 style="margin-bottom:8px">Projects</h2>${projs.length ? `<div class="list">${projs.map((p) => `<a class="row" href="${A}projects/${p.id}"><span class="tx"><b>${esc(p.name)}</b><span class="faint">${esc([p.property_name, p.type].filter(Boolean).join(' · '))}</span></span><span class="end">${stageChip(p.status)}<span class="faint">${esc(p.status)}</span></span></a>`).join('')}</div>` : empty('No projects yet.')}
<details class="box" style="margin-top:14px"><summary>Add a project</summary><div><form class="f" method="post" action="${here}"><input type="hidden" name="act" value="project">
<label class="l">Project name<input type="text" name="name" required></label><div class="two"><label class="l">Property${propSelect(props, '')}</label><label class="l">Type<input type="text" name="type" placeholder="For example: Land Intelligence Package"></label>
<label class="l">Stage<select name="status">${STATUSES.map((s) => opt(s, s, STATUSES[0])).join('')}</select></label><label class="l">Requested on<input type="date" name="requested"></label></div>
<label class="l">Description (clients see this)<textarea name="description"></textarea></label><label class="l">Internal notes (Novak only, never shown to clients)<textarea name="internal_notes"></textarea></label>
<button class="btn" type="submit">Add project</button></form></div></details></section>
<section class="card" id="listings"><p class="kicker">Listings</p><h2 style="margin-bottom:4px">Listings in the app</h2>
<p class="faint" style="margin-bottom:8px">Listing pages this company can open and share with buyers from the Novak app. Works for a realtor with no full portal too.</p>
${listings.length ? `<div class="list">${listings.map((l) => `<a class="row" href="${A}listings/${l.id}"><span class="tx"><b>${esc(l.name)}</b><span class="faint">${esc([l.place, l.acres, l.url].filter(Boolean).join(' · '))}</span></span><span class="end"><span class="chip${l.hidden ? ' gray' : ''}">${l.hidden ? 'Hidden' : esc(l.status)}</span></span></a>`).join('')}</div>` : empty('No listings yet.')}
<details class="box" style="margin-top:14px"><summary>Add a listing</summary><div>${listingForm(here, {}, 'listing')}</div></details></section>
<section class="card" id="files"><p class="kicker">Deliverables</p><h2 style="margin-bottom:8px">Files</h2>${files.length ? `<div class="list">${files.map((x) => fileRow(x)).join('')}</div>` : empty('No files yet.')}
<details class="box" style="margin-top:14px"><summary>Upload a file or add a map link</summary><div>${uploadForm(here, props, projs, {})}</div></details></section>
<section class="card"><p class="kicker">Change Log</p><h2 style="margin-bottom:8px">Changes</h2>${log.length ? `<div class="list">${log.map((l) => `<div class="row"><span class="tx"><b style="font-weight:600">${esc(l.what)}</b><span class="faint">${when(l.ts)} · ${esc(l.who)}</span></span></div>`).join('')}</div>` : empty('Nothing yet.')}</section>`);
}
const fileRow = (x) => { const f = FORMATS[x.file_type] || FORMATS.other; return `<a class="row" href="${A}deliverables/${x.id}"><span class="ic">${esc(f.label.slice(0, 4).toUpperCase())}</span><span class="tx"><b>${esc(x.name)}${x.version > 1 ? ` <span class="chip gray">v${x.version}</span>` : ''}</b><span class="faint">${esc([x.property_name, x.project_name].filter(Boolean).join(' · '))}</span><span class="faint">${esc(f.label)}${x.size ? ` · ${size(x.size)}` : ''} · ${day(x.uploaded)}</span></span><span class="end">${x.published ? '<span class="chip done">Published</span>' : '<span class="chip gray">Not published</span>'}</span></a>`; };

// ---------------------------------------------------------------------------------------------- properties
function propertyForm(action, p, act) {
  const t = (k, label, extra = '') => `<label class="l">${label}<input type="text" name="${k}" value="${esc(p[k] == null ? '' : p[k])}" ${extra}></label>`;
  return `<form class="f" method="post" action="${action}"><input type="hidden" name="act" value="${act}">${t('name', 'Property name', 'required')}${t('address', 'Address or location')}
<div class="two">${t('city', 'City or town')}${t('county', 'County')}${t('state', 'State')}${t('acres', 'Acres', 'inputmode="decimal"')}${t('lat', 'Latitude', 'inputmode="decimal"')}${t('lon', 'Longitude', 'inputmode="decimal"')}</div>
${t('thumb_url', 'Thumbnail picture (site path like /img/... or an https address)')}${t('listing_url', 'Maps &amp; Media page (the existing listing or client page, like /listings/UCHP/peaceful-waters/)')}
<label class="l">Summary (clients see this)<textarea name="summary">${esc(p.summary || '')}</textarea></label><button class="btn" type="submit">Save property</button></form>`;
}
async function saveProperty(ctx, co, pid, f) {
  const name = clean(f, 'name', 120);
  if (!name) return null;
  const v = [name, clean(f, 'address', 200), clean(f, 'city', 80), clean(f, 'county', 80).replace(/\s+county$/i, ''), clean(f, 'state', 20), num(f.get('acres')),
    num(f.get('lat')), num(f.get('lon')), safeUrl(clean(f, 'thumb_url', 500)), safeUrl(clean(f, 'listing_url', 500)), cleanLong(f, 'summary', 2000), Date.now()];
  if (pid) {
    await ctx.d.prepare(`UPDATE ${ctx.mode.P}properties SET name=?, address=?, city=?, county=?, state=?, acres=?, lat=?, lon=?, thumb_url=?, listing_url=?, summary=?, updated=? WHERE id = ? AND company_id = ?`).bind(...v, pid, co).run();
    await audit(ctx.d, ctx.mode, co, WHO, `Updated property ${name}`);
    return pid;
  }
  const r = await ctx.d.prepare(`INSERT INTO ${ctx.mode.P}properties (name, address, city, county, state, acres, lat, lon, thumb_url, listing_url, summary, updated, company_id, status, created)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)`).bind(...v, co, Date.now()).run();
  await audit(ctx.d, ctx.mode, co, WHO, `Added property ${name}`);
  await activity(ctx.d, ctx.mode, co, 'property', `New property: ${name}`, `${BASE}properties/${r.meta.last_row_id}`);
  return r.meta.last_row_id;
}
async function propertyPage(ctx, pid) {
  const { request, mode, d } = ctx;
  const p = await d.prepare(`SELECT pr.*, c.name AS company_name FROM ${mode.P}properties pr JOIN ${mode.P}companies c ON c.id = pr.company_id WHERE pr.id = ?`).bind(id(pid)).first();
  if (!p) return notFound();
  const here = `${A}properties/${p.id}`;
  if (request.method === 'POST') {
    const f = await request.formData();
    if (f.get('act') === 'archive') {
      const st = p.status === 'archived' ? 'active' : 'archived';
      await d.prepare(`UPDATE ${mode.P}properties SET status = ?, updated = ? WHERE id = ? AND company_id = ?`).bind(st, Date.now(), p.id, p.company_id).run();
      await audit(d, mode, p.company_id, WHO, `${st === 'archived' ? 'Archived' : 'Restored'} property ${p.name}`);
      return done(here, st === 'archived' ? 'Archived: clients no longer see it. Nothing was deleted.' : 'Restored.');
    }
    await saveProperty(ctx, p.company_id, p.id, f);
    return done(here, 'Property saved.');
  }
  const projs = await rows(d.prepare(`SELECT * FROM ${mode.P}projects WHERE property_id = ? AND company_id = ? ORDER BY created DESC`).bind(p.id, p.company_id));
  return shell(ctx, p.name, 'home', `${back(`${A}companies/${p.company_id}`, p.company_name)}<section class="card"><p class="kicker">Property · ${esc(p.company_name)}</p><h1>${esc(p.name)}</h1>
${p.status === 'archived' ? '<p class="note" style="margin-top:8px">Archived: hidden from the client.</p>' : ''}</section>${msg(ctx)}
<section class="card">${propertyForm(here, p, 'save')}</section>
<section class="card"><h2 style="margin-bottom:8px">Projects here</h2>${projs.length ? `<div class="list">${projs.map((x) => `<a class="row" href="${A}projects/${x.id}"><span class="tx"><b>${esc(x.name)}</b></span><span class="end">${stageChip(x.status)}</span></a>`).join('')}</div>` : empty('None yet.')}</section>
<form method="post" action="${here}"><input type="hidden" name="act" value="archive"><button class="btn ghost" type="submit">${p.status === 'archived' ? 'Restore property' : 'Archive property (hide from client, keeps everything)'}</button></form>`);
}

// ---------------------------------------------------------------------------------------------- listings (shared from the app)
const LISTING_STATUSES = ['Coming Soon', 'Active', 'Under Contract', 'Sold'];
function listingForm(action, l, act) {
  const t = (k, label, extra = '') => `<label class="l">${label}<input type="text" name="${k}" value="${esc(l[k] == null ? '' : l[k])}" ${extra}></label>`;
  return `<form class="f" method="post" action="${action}"><input type="hidden" name="act" value="${act}">${t('name', 'Listing name', 'required')}
${t('url', 'Listing page (a site path like /listings/UCHP/peaceful-waters/ or an https address)', 'required')}
<div class="two">${t('place', 'Where (for example: Town of Caledonia, Columbia County)')}${t('acres', 'Size (for example: About 376 acres)')}
<label class="l">Status<select name="status">${LISTING_STATUSES.map((x) => opt(x, x, l.status || 'Active')).join('')}</select></label>${t('agent', 'Listing agent')}
${t('lat', 'Latitude (for the on-site map)', 'inputmode="decimal"')}${t('lon', 'Longitude', 'inputmode="decimal"')}</div>
${t('thumb_url', 'Picture (site path like /img/... or an https address)')}<label class="l">Note (the company sees this)<textarea name="note">${esc(l.note || '')}</textarea></label>
<button class="btn" type="submit">Save listing</button></form>`;
}
async function saveListing(ctx, co, lid, f) {
  const name = clean(f, 'name', 120), url = safeUrl(clean(f, 'url', 500));
  if (!name || !url) return null;
  const status = LISTING_STATUSES.includes(String(f.get('status'))) ? String(f.get('status')) : 'Active';
  const v = [name, url, clean(f, 'place', 160), clean(f, 'acres', 80), status, clean(f, 'agent', 80), num(f.get('lat')), num(f.get('lon')),
    safeUrl(clean(f, 'thumb_url', 500)), cleanLong(f, 'note', 1000), Date.now()];
  if (lid) {
    await ctx.d.prepare(`UPDATE ${ctx.mode.P}listings SET name=?, url=?, place=?, acres=?, status=?, agent=?, lat=?, lon=?, thumb_url=?, note=?, updated=? WHERE id = ? AND company_id = ?`).bind(...v, lid, co).run();
    await audit(ctx.d, ctx.mode, co, WHO, `Updated listing ${name}`);
    return lid;
  }
  const r = await ctx.d.prepare(`INSERT INTO ${ctx.mode.P}listings (name, url, place, acres, status, agent, lat, lon, thumb_url, note, updated, company_id, hidden, created)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`).bind(...v, co, Date.now()).run();
  await audit(ctx.d, ctx.mode, co, WHO, `Added listing ${name}`);
  await activity(ctx.d, ctx.mode, co, 'listing', `New listing: ${name}`);
  return r.meta.last_row_id;
}
async function listingPage(ctx, lid) {
  const { request, mode, d } = ctx;
  const l = await d.prepare(`SELECT l.*, c.name AS company_name FROM ${mode.P}listings l JOIN ${mode.P}companies c ON c.id = l.company_id WHERE l.id = ?`).bind(id(lid)).first();
  if (!l) return notFound();
  const here = `${A}listings/${l.id}`;
  if (request.method === 'POST') {
    const f = await request.formData();
    if (f.get('act') === 'hide') {
      const h = l.hidden ? 0 : 1;
      await d.prepare(`UPDATE ${mode.P}listings SET hidden = ?, updated = ? WHERE id = ? AND company_id = ?`).bind(h, Date.now(), l.id, l.company_id).run();
      await audit(d, mode, l.company_id, WHO, `${h ? 'Hid' : 'Showed'} listing ${l.name}`);
      return done(here, h ? 'Hidden: the company no longer sees it in the app. Nothing was deleted.' : 'Shown again.');
    }
    await saveListing(ctx, l.company_id, l.id, f);
    return done(here, 'Listing saved.');
  }
  return shell(ctx, l.name, 'home', `${back(`${A}companies/${l.company_id}#listings`, l.company_name)}<section class="card"><p class="kicker">Listing · ${esc(l.company_name)}</p><h1>${esc(l.name)}</h1>
${l.hidden ? '<p class="note" style="margin-top:8px">Hidden from the company.</p>' : ''}<p style="margin-top:8px"><a href="${esc(l.url)}" target="_blank" rel="noopener">Open the listing page</a></p></section>${msg(ctx)}
<section class="card">${listingForm(here, l, 'save')}</section>
<form method="post" action="${here}"><input type="hidden" name="act" value="hide"><button class="btn ghost" type="submit">${l.hidden ? 'Show in the app again' : 'Hide from the company (keeps it)'}</button></form>`);
}

// ---------------------------------------------------------------------------------------------- projects
async function newProject(ctx, co, f, extra = {}) {
  const name = clean(f, 'name', 160);
  if (!name) return null;
  const status = STATUSES.includes(String(f.get('status'))) ? String(f.get('status')) : STATUSES[0];
  const prop = extra.property_id || (await ownedId(ctx, 'properties', f.get('property_id'), co));
  const now = Date.now();
  const r = await ctx.d.prepare(`INSERT INTO ${ctx.mode.P}projects (company_id, property_id, name, type, status, requested, description, internal_notes, request_id, created, updated, completed)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(co, prop, name, clean(f, 'type', 120), status, extra.requested || dateMs(f.get('requested')) || now,
    cleanLong(f, 'description', 4000), cleanLong(f, 'internal_notes', 8000), extra.request_id || null, now, now, stageIndex(status) >= DONE_FROM ? now : null).run();
  const pid = r.meta.last_row_id;
  await audit(ctx.d, ctx.mode, co, WHO, `Added project ${name} (${status})`);
  await activity(ctx.d, ctx.mode, co, 'project', `Project started: ${name}`, `${BASE}projects/${pid}`);
  return pid;
}
async function projectsList(ctx) {
  const P = ctx.mode.P;
  const stage = ctx.url.searchParams.get('stage') || '';
  const list = await rows(ctx.d.prepare(`SELECT p.id, p.name, p.status, p.updated, p.created, c.name AS company_name, pr.name AS property_name FROM ${P}projects p JOIN ${P}companies c ON c.id = p.company_id
    LEFT JOIN ${P}properties pr ON pr.id = p.property_id ${stage ? 'WHERE p.status = ?' : ''} ORDER BY COALESCE(p.updated, p.created) DESC LIMIT 200`).bind(...(stage ? [stage] : [])));
  const counts = {};
  (await rows(ctx.d.prepare(`SELECT status, COUNT(*) AS n FROM ${P}projects GROUP BY status`))).forEach((r) => { counts[r.status] = r.n; });
  return shell(ctx, 'Projects', 'projects', `<section><p class="kicker">Progress Monitor</p><h1>All Projects</h1></section>
<nav class="filters" aria-label="Filter by stage"><a href="${A}projects" class="${stage ? '' : 'on'}">All</a>${STATUSES.map((s, i) => `<a href="${A}projects?stage=${encodeURIComponent(s)}" class="${stage === s ? 'on' : ''}">${i + 1}. ${esc(s)} (${counts[s] || 0})</a>`).join('')}</nav>
<section class="card">${list.length ? `<div class="list">${list.map((p) => `<a class="row" href="${A}projects/${p.id}"><span class="ic">${stageIndex(p.status) + 1}/${STAGES.length}</span><span class="tx"><b>${esc(p.name)}</b><span class="faint">${esc([p.company_name, p.property_name].filter(Boolean).join(' · '))}</span></span><span class="end"><span class="chip">${esc(p.status)}</span><span class="faint">${ago(p.updated || p.created)}</span></span></a>`).join('')}</div>` : empty('No projects.')}</section>`);
}
async function projectPage(ctx, pid) {
  const { request, mode, d } = ctx;
  const P = mode.P;
  const p = await d.prepare(`SELECT p.*, c.name AS company_name FROM ${P}projects p JOIN ${P}companies c ON c.id = p.company_id WHERE p.id = ?`).bind(id(pid)).first();
  if (!p) return notFound();
  const here = `${A}projects/${p.id}`, co = p.company_id;
  if (request.method === 'POST') {
    const f = await request.formData();
    const act = String(f.get('act') || ''), now = Date.now();
    if (act === 'stage') {
      // the progress monitor: move to any stage, or one step either way; the client sees the change and the note
      let to = String(f.get('status') || '');
      if (f.get('step') === 'next') to = STATUSES[Math.min(STATUSES.length - 1, stageIndex(p.status) + 1)];
      if (f.get('step') === 'back') to = STATUSES[Math.max(0, stageIndex(p.status) - 1)];
      if (!STATUSES.includes(to)) return done(here, 'Pick a stage.');
      if (to === p.status) return done(here, 'Already at that stage.');
      const completed = stageIndex(to) >= DONE_FROM ? (p.completed || now) : null;
      const body = cleanLong(f, 'note', 2000);
      await d.batch([
        d.prepare(`UPDATE ${P}projects SET status = ?, completed = ?, updated = ? WHERE id = ? AND company_id = ?`).bind(to, completed, now, p.id, co),
        d.prepare(`INSERT INTO ${P}project_updates (company_id, project_id, ts, body, status, by_name) VALUES (?, ?, ?, ?, ?, ?)`).bind(co, p.id, now, body || `Moved to ${clientStage(to)}.`, to, 'Novak Geospatial Solutions'),
      ]);
      await audit(d, mode, co, WHO, `${p.name}: ${p.status} → ${to}`);
      await activity(d, mode, co, 'stage', `${p.name}: ${clientStage(to)}`, `${BASE}projects/${p.id}`);
      return done(here, `Moved to ${to}.`);
    }
    if (act === 'update') {
      const body = cleanLong(f, 'body', 4000);
      if (!body) return done(here, 'Write the update first.');
      await d.prepare(`INSERT INTO ${P}project_updates (company_id, project_id, ts, body, status, by_name) VALUES (?, ?, ?, ?, NULL, ?)`).bind(co, p.id, now, body, 'Novak Geospatial Solutions').run();
      await d.prepare(`UPDATE ${P}projects SET updated = ? WHERE id = ? AND company_id = ?`).bind(now, p.id, co).run();
      await audit(d, mode, co, WHO, `Posted an update on ${p.name}`);
      await activity(d, mode, co, 'update', `Update on ${p.name}`, `${BASE}projects/${p.id}`);
      return done(here, 'Update posted. The client can see it.');
    }
    if (act === 'save') {
      const prop = f.get('property_id') ? await ownedId(ctx, 'properties', f.get('property_id'), co) : null;
      await d.prepare(`UPDATE ${P}projects SET name = ?, type = ?, property_id = ?, requested = ?, completed = ?, description = ?, internal_notes = ?, updated = ? WHERE id = ? AND company_id = ?`)
        .bind(clean(f, 'name', 160) || p.name, clean(f, 'type', 120), prop, dateMs(f.get('requested')) || p.requested, dateMs(f.get('completed')),
          cleanLong(f, 'description', 4000), cleanLong(f, 'internal_notes', 8000), now, p.id, co).run();
      await audit(d, mode, co, WHO, `Edited project ${p.name}`);
      return done(here, 'Project saved.');
    }
    if (act === 'upload') return done(here + '#files', await upload(ctx, co, f, { project_id: p.id, property_id: p.property_id }));
  }
  const [props, ups, files] = await Promise.all([propsOf(ctx, co),
    rows(d.prepare(`SELECT * FROM ${P}project_updates WHERE project_id = ? AND company_id = ? ORDER BY ts DESC`).bind(p.id, co)),
    rows(d.prepare(`SELECT dl.*, pr.name AS property_name FROM ${P}deliverables dl LEFT JOIN ${P}properties pr ON pr.id = dl.property_id WHERE dl.project_id = ? AND dl.company_id = ? ORDER BY dl.uploaded DESC`).bind(p.id, co))]);
  const at = stageIndex(p.status);
  return shell(ctx, p.name, 'projects', `${back(`${A}companies/${co}`, p.company_name)}<section class="card"><p class="kicker">Project · ${esc(p.company_name)}</p><h1>${esc(p.name)}</h1>
<p class="faint" style="margin-top:6px">Client sees: ${esc(clientStage(p.status))}</p></section>${msg(ctx)}
<div class="two-col"><section class="card"><p class="kicker">Progress Monitor</p><h2 style="margin-bottom:12px">Stage ${at + 1} of ${STAGES.length}: ${esc(p.status)}</h2>
<div class="inline" style="margin-bottom:14px"><form method="post" action="${here}"><input type="hidden" name="act" value="stage"><input type="hidden" name="step" value="back"><button class="btn small ghost" type="submit"${at === 0 ? ' disabled' : ''}>&larr; Back a step</button></form>
<form method="post" action="${here}"><input type="hidden" name="act" value="stage"><input type="hidden" name="step" value="next"><button class="btn small" type="submit"${at === STAGES.length - 1 ? ' disabled' : ''}>Next: ${esc(STATUSES[Math.min(at + 1, STATUSES.length - 1)])} &rarr;</button></form></div>
${progress(p.status, { admin: true })}
<form class="f" method="post" action="${here}" style="margin-top:8px"><input type="hidden" name="act" value="stage"><label class="l">Jump to stage<select name="status">${STATUSES.map((s) => opt(s, s, p.status)).join('')}</select></label>
<label class="l">Note for the client (optional)<textarea name="note" placeholder="Shown on the project with the stage change"></textarea></label><button class="btn" type="submit">Set stage</button></form></section>
<section class="card"><p class="kicker">Client Updates</p><h2 style="margin-bottom:10px">Post an update</h2><form class="f" method="post" action="${here}"><input type="hidden" name="act" value="update">
<label class="l">Update (the client sees this)<textarea name="body" required></textarea></label><button class="btn" type="submit">Post update</button></form>
${ups.length ? `<div class="list" style="margin-top:12px">${ups.map((u) => `<div class="row"><span class="tx">${u.status ? `<span class="chip">${esc(u.status)}</span>` : ''}<b style="font-weight:600;white-space:pre-line">${esc(u.body)}</b><span class="faint">${when(u.ts)}</span></span></div>`).join('')}</div>` : ''}</section></div>
<section class="card"><p class="kicker">Details</p><h2 style="margin-bottom:10px">Project details</h2><form class="f" method="post" action="${here}"><input type="hidden" name="act" value="save">
<label class="l">Name<input type="text" name="name" value="${esc(p.name)}" required></label><div class="two"><label class="l">Property${propSelect(props, p.property_id)}</label><label class="l">Type<input type="text" name="type" value="${esc(p.type)}"></label>
<label class="l">Requested on<input type="date" name="requested" value="${dateVal(p.requested)}"></label><label class="l">Completed on<input type="date" name="completed" value="${dateVal(p.completed)}"></label></div>
<label class="l">Description (clients see this)<textarea name="description">${esc(p.description)}</textarea></label>
<label class="l" style="color:#9a4a0f">Internal notes (Novak only, never shown to clients)<textarea name="internal_notes" style="background:#fcf5ed">${esc(p.internal_notes)}</textarea></label>
<button class="btn" type="submit">Save details</button></form>${p.request_id ? `<p class="faint" style="margin-top:10px">From <a href="${A}requests/${p.request_id}">request #${p.request_id}</a>.</p>` : ''}</section>
<section class="card" id="files"><p class="kicker">Deliverables</p><h2 style="margin-bottom:8px">Files on this project</h2>${files.length ? `<div class="list">${files.map((x) => fileRow(x)).join('')}</div>` : empty('No files yet.')}
<details class="box" style="margin-top:14px"><summary>Upload a file or add a map link</summary><div>${uploadForm(here, props, [], { project_id: p.id, property_id: p.property_id, fixedProject: true })}</div></details></section>`);
}

// ---------------------------------------------------------------------------------------------- deliverables
function uploadForm(action, props, projs, v) {
  return `<form class="f" method="post" action="${action}" enctype="multipart/form-data"><input type="hidden" name="act" value="upload">
<label class="l">File<input type="file" name="file"></label><p class="faint">Or, for an interactive map or other page, leave the file empty and give its address:</p>
<label class="l">Map or page address<input type="text" name="viewer_url" placeholder="/listings/... or https://..."></label>
<label class="l">Name<input type="text" name="name" placeholder="Defaults to the file name"></label><label class="l">Description<textarea name="description"></textarea></label>
<div class="two">${v.fixedProject ? '' : `<label class="l">Project${projSelect(projs, v.project_id)}</label>`}<label class="l">Property${propSelect(props, v.property_id)}</label>
<label class="l">Kind<select name="file_type">${opt('', 'From the file name', '')}${Object.keys(FORMATS).map((k) => opt(k, `${FORMATS[k].label} (${k})`, '')).join('')}</select></label>
<label class="l">Publish<select name="publish">${opt('0', 'Not yet (Novak only)', '0')}${opt('1', 'Publish to the client now', '0')}</select></label></div>
<p class="faint">The file is stored exactly as uploaded. Large files: Cloudflare caps one upload at about 100 MB on this plan.</p><button class="btn" type="submit">Add</button></form>`;
}
async function upload(ctx, co, f, fixed = {}) {
  const { d, mode, env } = ctx;
  const file = f.get('file');
  const hasFile = file && typeof file === 'object' && file.size > 0;
  const viewer = safeUrl(clean(f, 'viewer_url', 500));
  if (!hasFile && !viewer) return 'Pick a file, or give a map address.';
  const project = fixed.project_id || (await ownedId(ctx, 'projects', f.get('project_id'), co));
  let property = f.get('property_id') ? await ownedId(ctx, 'properties', f.get('property_id'), co) : (fixed.property_id || null);
  if (!property && project) { const pr = await d.prepare(`SELECT property_id FROM ${mode.P}projects WHERE id = ? AND company_id = ?`).bind(project, co).first(); property = pr && pr.property_id; }
  const orig = hasFile ? String(file.name || 'file').slice(0, 160) : '';
  let type = String(f.get('file_type') || '');
  if (!FORMATS[type]) type = hasFile ? formatOf(orig) : 'map';
  const name = clean(f, 'name', 160) || orig || 'Interactive map';
  let key = null;
  if (hasFile) {
    const safe = orig.replace(/[^\w.\- ()]+/g, '_');
    key = `${mode.R}c${co}/${Date.now()}-${randomToken(6)}/${safe}`;
    await env.CLIENT_DATA.put(key, file.stream(), { httpMetadata: { contentType: file.type || (FORMATS[type] || FORMATS.other).mime || 'application/octet-stream' },
      customMetadata: { company: String(co), original: orig } });
  }
  const pub = f.get('publish') === '1', now = Date.now();
  const r = await d.prepare(`INSERT INTO ${mode.P}deliverables (company_id, project_id, property_id, name, description, file_type, r2_key, size, original_name, content_type, version, viewer_url, published, uploaded, published_ts, uploaded_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?)`).bind(co, project || null, property || null, name, cleanLong(f, 'description', 2000), type, key,
    hasFile ? file.size : null, orig || null, hasFile ? (file.type || null) : null, hasFile ? null : viewer, pub ? 1 : 0, now, pub ? now : null, WHO).run();
  await audit(d, mode, co, WHO, `Added file ${name}${pub ? ' (published)' : ''}`);
  if (pub) await activity(d, mode, co, 'file', `New file: ${name}`, `${BASE}deliverables`);
  return `${name} added${pub ? ' and published' : '. It isn&rsquo;t published yet'}. (#${r.meta.last_row_id})`;
}
async function deliverablePage(ctx, did) {
  const { request, mode, d, env } = ctx;
  const P = mode.P;
  const x = await d.prepare(`SELECT dl.*, c.name AS company_name FROM ${P}deliverables dl JOIN ${P}companies c ON c.id = dl.company_id WHERE dl.id = ?`).bind(id(did)).first();
  if (!x) return notFound();
  const here = `${A}deliverables/${x.id}`, co = x.company_id;
  if (request.method === 'POST') {
    const f = await request.formData();
    const act = String(f.get('act') || ''), now = Date.now();
    if (act === 'publish') {
      const pub = x.published ? 0 : 1;
      await d.prepare(`UPDATE ${P}deliverables SET published = ?, published_ts = COALESCE(published_ts, ?) WHERE id = ? AND company_id = ?`).bind(pub, pub ? now : null, x.id, co).run();
      await audit(d, mode, co, WHO, `${pub ? 'Published' : 'Unpublished'} ${x.name}`);
      if (pub && !x.published_ts) await activity(d, mode, co, 'file', `New file: ${x.name}`, `${BASE}deliverables`);
      return done(here, pub ? 'Published: the client can see and download it.' : 'Unpublished: hidden from the client. The file is kept.');
    }
    if (act === 'save') {
      const project = f.get('project_id') ? await ownedId(ctx, 'projects', f.get('project_id'), co) : null;
      const property = f.get('property_id') ? await ownedId(ctx, 'properties', f.get('property_id'), co) : null;
      await d.prepare(`UPDATE ${P}deliverables SET name = ?, description = ?, project_id = ?, property_id = ?, file_type = ?, viewer_url = ? WHERE id = ? AND company_id = ?`)
        .bind(clean(f, 'name', 160) || x.name, cleanLong(f, 'description', 2000), project, property, FORMATS[f.get('file_type')] ? String(f.get('file_type')) : x.file_type,
          x.r2_key ? null : safeUrl(clean(f, 'viewer_url', 500)), x.id, co).run();
      await audit(d, mode, co, WHO, `Edited file ${x.name}`);
      return done(here, 'Saved.');
    }
    if (act === 'version') {
      // a new version is a new record and a new stored file; the earlier version and its file are kept as they were
      const file = f.get('file');
      if (!(file && typeof file === 'object' && file.size > 0)) return done(here, 'Pick the new file.');
      const orig = String(file.name || 'file').slice(0, 160), key = `${mode.R}c${co}/${now}-${randomToken(6)}/${orig.replace(/[^\w.\- ()]+/g, '_')}`;
      await env.CLIENT_DATA.put(key, file.stream(), { httpMetadata: { contentType: file.type || 'application/octet-stream' }, customMetadata: { company: String(co), original: orig } });
      const pub = f.get('publish') === '1';
      const r = await d.prepare(`INSERT INTO ${P}deliverables (company_id, project_id, property_id, name, description, file_type, r2_key, size, original_name, content_type, version, replaces_id, published, uploaded, published_ts, uploaded_by)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(co, x.project_id, x.property_id, x.name, x.description, formatOf(orig) === 'other' ? x.file_type : formatOf(orig), key, file.size, orig,
        file.type || null, (x.version || 1) + 1, x.id, pub ? 1 : 0, now, pub ? now : null, WHO).run();
      if (pub && f.get('hide_old') === '1') await d.prepare(`UPDATE ${P}deliverables SET published = 0 WHERE id = ? AND company_id = ?`).bind(x.id, co).run();
      await audit(d, mode, co, WHO, `Added version ${(x.version || 1) + 1} of ${x.name}`);
      if (pub) await activity(d, mode, co, 'file', `Updated file: ${x.name} (version ${(x.version || 1) + 1})`, `${BASE}deliverables`);
      return done(`${A}deliverables/${r.meta.last_row_id}`, 'New version added. The earlier version is kept.');
    }
  }
  const [props, projs] = await Promise.all([propsOf(ctx, co), projectsOf(ctx, co)]);
  const fm = FORMATS[x.file_type] || FORMATS.other;
  return shell(ctx, x.name, 'home', `${back(`${A}companies/${co}#files`, x.company_name)}<section class="card"><p class="kicker">File · ${esc(x.company_name)}</p><h1>${esc(x.name)}</h1>
<div class="inline" style="margin-top:10px">${x.published ? '<span class="chip done">Published</span>' : '<span class="chip gray">Not published</span>'}<span class="chip gray">v${x.version || 1}</span><span class="faint">${esc(fm.label)}${x.size ? ` · ${size(x.size)}` : ''} · uploaded ${when(x.uploaded)}</span></div>
${x.original_name ? `<p class="faint" style="margin-top:8px">Original file: ${esc(x.original_name)}</p>` : ''}
${fm.handoff.length ? `<p class="faint">Later hand-off targets for this kind (not built yet): ${esc(fm.handoff.join(', '))}</p>` : ''}
<div class="inline" style="margin-top:12px"><form method="post" action="${here}"><input type="hidden" name="act" value="publish"><button class="btn" type="submit">${x.published ? 'Unpublish' : 'Publish to client'}</button></form>
${x.r2_key ? `<a class="btn ghost" href="${A}files/${x.id}">Download</a>` : x.viewer_url ? `<a class="btn ghost" href="${esc(safeUrl(x.viewer_url))}" target="_blank" rel="noopener">Open</a>` : ''}</div></section>${msg(ctx)}
<section class="card"><form class="f" method="post" action="${here}"><input type="hidden" name="act" value="save"><label class="l">Name<input type="text" name="name" value="${esc(x.name)}"></label>
<label class="l">Description<textarea name="description">${esc(x.description)}</textarea></label><div class="two"><label class="l">Project${projSelect(projs, x.project_id)}</label><label class="l">Property${propSelect(props, x.property_id)}</label>
<label class="l">Kind<select name="file_type">${Object.keys(FORMATS).map((k) => opt(k, `${FORMATS[k].label} (${k})`, x.file_type)).join('')}</select></label>
${x.r2_key ? '' : `<label class="l">Map or page address<input type="text" name="viewer_url" value="${esc(x.viewer_url)}"></label>`}</div><button class="btn" type="submit">Save</button></form></section>
${x.r2_key ? `<section class="card"><h2 style="margin-bottom:8px">Upload a new version</h2><form class="f" method="post" action="${here}" enctype="multipart/form-data"><input type="hidden" name="act" value="version">
<label class="l">File<input type="file" name="file" required></label><div class="two"><label class="l">Publish<select name="publish">${opt('0', 'Not yet', '0')}${opt('1', 'Publish now', '0')}</select></label>
<label class="l">This version<select name="hide_old">${opt('0', 'Keep showing it too', '0')}${opt('1', 'Hide it from the client (kept)', '0')}</select></label></div><button class="btn" type="submit">Add version</button></form></section>` : ''}`);
}
async function fileDownload(ctx, did) {
  const x = await ctx.d.prepare(`SELECT * FROM ${ctx.mode.P}deliverables WHERE id = ?`).bind(id(did)).first();
  if (!x || !x.r2_key || !x.r2_key.startsWith(ctx.mode.R)) return notFound();
  return streamFile(ctx, x);
}

// ---------------------------------------------------------------------------------------------- requests
async function requestsList(ctx) {
  const P = ctx.mode.P;
  const show = ctx.url.searchParams.get('show') || 'open';
  const list = await rows(ctx.d.prepare(`SELECT r.*, c.name AS company_name, pr.name AS property_name FROM ${P}requests r JOIN ${P}companies c ON c.id = r.company_id
    LEFT JOIN ${P}properties pr ON pr.id = r.property_id ${show === 'open' ? "WHERE r.status IN ('submitted','reviewing')" : ''} ORDER BY r.ts DESC LIMIT 200`));
  return shell(ctx, 'Requests', 'requests', `<section><p class="kicker">Project Requests</p><h1>Requests</h1></section>
<nav class="filters"><a href="${A}requests" class="${show === 'open' ? 'on' : ''}">Open</a><a href="${A}requests?show=all" class="${show === 'all' ? 'on' : ''}">All</a></nav>
<section class="card">${list.length ? `<div class="list">${list.map((r) => reqRow(r)).join('')}</div>` : empty('No requests.')}</section>`);
}
async function requestPage(ctx, rid) {
  const { request, mode, d } = ctx;
  const P = mode.P;
  const r = await d.prepare(`SELECT r.*, c.name AS company_name, pr.name AS property_name, u.first, u.last, u.phone, u.email FROM ${P}requests r JOIN ${P}companies c ON c.id = r.company_id
    LEFT JOIN ${P}properties pr ON pr.id = r.property_id LEFT JOIN ${P}users u ON u.id = r.user_id WHERE r.id = ?`).bind(id(rid)).first();
  if (!r) return notFound();
  const here = `${A}requests/${r.id}`, co = r.company_id, np = parseJ(r.new_property, null), svc = parseJ(r.services, []);
  if (request.method === 'POST') {
    const f = await request.formData();
    const act = String(f.get('act') || ''), now = Date.now();
    const open = r.status === 'submitted' || r.status === 'reviewing';
    if (act === 'notes') {
      await d.prepare(`UPDATE ${P}requests SET internal_notes = ? WHERE id = ? AND company_id = ?`).bind(cleanLong(f, 'internal_notes', 8000), r.id, co).run();
      return done(here, 'Notes saved.');
    }
    if (!open) return done(here, 'This request is already closed.');
    if (act === 'reviewing') {
      await d.prepare(`UPDATE ${P}requests SET status = 'reviewing', reviewed = ?, client_note = ? WHERE id = ? AND company_id = ?`).bind(now, cleanLong(f, 'client_note', 2000) || r.client_note, r.id, co).run();
      await audit(d, mode, co, WHO, `Request #${r.id} under review`);
      await activity(d, mode, co, 'request', 'Novak is reviewing your project request', `${BASE}requests/${r.id}`);
      return done(here, 'Marked under review. The client sees that.');
    }
    if (act === 'decline') {
      await d.prepare(`UPDATE ${P}requests SET status = 'declined', reviewed = ?, client_note = ? WHERE id = ? AND company_id = ?`).bind(now, cleanLong(f, 'client_note', 2000), r.id, co).run();
      await audit(d, mode, co, WHO, `Declined request #${r.id}`);
      await activity(d, mode, co, 'request', 'A project request was closed', `${BASE}requests/${r.id}`);
      return done(here, 'Request declined.');
    }
    if (act === 'accept') {
      // accepting makes the project (and, for a new property, the property record) at the first stage
      let prop = r.property_id;
      if (!prop && f.get('property_id') && f.get('property_id') !== 'new') prop = await ownedId(ctx, 'properties', f.get('property_id'), co);
      if (!prop && np) {
        const pf = new FormData();
        pf.set('name', np.name || 'New property'); pf.set('address', np.address || ''); pf.set('city', np.city || ''); pf.set('state', np.state || ''); pf.set('acres', np.acres || '');
        pf.set('summary', '');
        prop = await saveProperty(ctx, co, null, pf);
      }
      const pf = new FormData();
      pf.set('name', clean(f, 'name', 160) || `${reqTitle(r)}: ${svc.slice(0, 2).join(', ')}`); pf.set('type', clean(f, 'type', 120) || svc.join(', ').slice(0, 120));
      pf.set('status', STATUSES[0]); pf.set('description', r.description || ''); pf.set('internal_notes', r.internal_notes || '');
      const pid = await newProject(ctx, co, pf, { property_id: prop, requested: r.ts, request_id: r.id });
      await d.prepare(`UPDATE ${P}requests SET status = 'accepted', reviewed = ?, project_id = ?, property_id = COALESCE(property_id, ?), client_note = ? WHERE id = ? AND company_id = ?`)
        .bind(now, pid, prop, cleanLong(f, 'client_note', 2000) || null, r.id, co).run();
      await audit(d, mode, co, WHO, `Accepted request #${r.id} as project #${pid}`);
      return done(`${A}projects/${pid}`, 'Request accepted and project made at stage 1.');
    }
  }
  const props = await propsOf(ctx, co);
  const open = r.status === 'submitted' || r.status === 'reviewing';
  return shell(ctx, `Request #${r.id}`, 'requests', `${back(`${A}requests`, 'Requests')}<section class="card"><p class="kicker">Request #${r.id} · <a href="${A}companies/${co}">${esc(r.company_name)}</a></p>
<h1>${esc(reqTitle(r))}</h1><div class="inline" style="margin-top:10px">${requestChip(r.status)}<span class="faint">Sent ${when(r.ts)} by ${esc(`${r.first || ''} ${r.last || ''}`)} · ${esc(showPhone(r.phone))}${r.email ? ` · ${esc(r.email)}` : ''}</span></div>
<dl class="facts" style="margin-top:14px">${r.property_name ? `<div><dt>Property</dt><dd>${esc(r.property_name)}</dd></div>` : ''}${np ? `<div><dt>New property</dt><dd>${esc(np.name)}</dd></div><div><dt>Location</dt><dd>${esc([np.address, np.city, np.state].filter(Boolean).join(', '))}</dd></div><div><dt>Acres / parcel</dt><dd>${esc([np.acres, np.parcel].filter(Boolean).join(' · '))}</dd></div>` : ''}
<div><dt>Services</dt><dd>${esc(svc.join(', '))}</dd></div></dl>
<h3 style="margin-top:14px">What they need</h3><p style="white-space:pre-line">${esc(r.description)}</p>${r.instructions ? `<h3 style="margin-top:14px">Instructions</h3><p style="white-space:pre-line">${esc(r.instructions)}</p>` : ''}
${np && np.notes ? `<h3 style="margin-top:14px">About the property</h3><p style="white-space:pre-line">${esc(np.notes)}</p>` : ''}
${r.project_id ? `<p style="margin-top:12px"><a class="btn" href="${A}projects/${r.project_id}">Open project #${r.project_id}</a></p>` : ''}</section>${msg(ctx)}
${open ? `<section class="card"><h2 style="margin-bottom:10px">Accept as a project</h2><form class="f" method="post" action="${here}"><input type="hidden" name="act" value="accept">
<label class="l">Project name<input type="text" name="name" value="${esc(`${reqTitle(r)}: ${svc.slice(0, 2).join(', ')}`)}"></label><label class="l">Type<input type="text" name="type" value="${esc(svc.join(', ').slice(0, 120))}"></label>
${r.property_id ? '' : `<label class="l">Property${np ? `<select name="property_id">${opt('new', `Make a new property: ${np.name || 'New property'}`, 'new')}${props.map((p) => opt(p.id, p.name, '')).join('')}</select>` : propSelect(props, '')}</label>`}
<label class="l">Note to the client (optional)<textarea name="client_note"></textarea></label><button class="btn" type="submit">Accept and start project</button></form></section>
<section class="card"><h2 style="margin-bottom:10px">Or</h2><form class="f" method="post" action="${here}"><label class="l">Note to the client (optional)<textarea name="client_note"></textarea></label>
<div class="inline"><button class="btn ghost" name="act" value="reviewing" type="submit">Mark under review</button><button class="btn warn" name="act" value="decline" type="submit">Decline</button></div></form></section>` : ''}
<section class="card"><form class="f" method="post" action="${here}"><input type="hidden" name="act" value="notes"><label class="l" style="color:#9a4a0f">Internal notes (Novak only)<textarea name="internal_notes" style="background:#fcf5ed">${esc(r.internal_notes)}</textarea></label><button class="btn" type="submit">Save notes</button></form></section>`);
}

// ---------------------------------------------------------------------------------------------- test copy tools (never on novakgs.com)
async function devTools(ctx, what, arg) {
  const { d, mode, env } = ctx;
  if (!mode.dev || mode.P !== 'cp_dev_') return notFound();
  const P = mode.P;
  if (what === 'as') {
    const u = await d.prepare(`SELECT * FROM ${P}users WHERE id = ? AND phone LIKE '+1608555%'`).bind(id(arg)).first();
    if (!u) return notFound();
    return go(BASE, [await userCookie(env, mode, u), clearCookie(COMPANY_COOKIE), clearCookie(VIEW_COOKIE)]);
  }
  if (what === 'clear') { await clearDemo(ctx); return done(A, 'Demo data removed.'); }
  await clearDemo(ctx);
  await loadDemo(ctx);
  return done(A, 'Demo data loaded: fictional sample companies. Use "Sign in as a demo person" to try the client side.');
}
// test copies only: removes the fictional sample companies and people, then (resetDemo) loads them fresh
export async function resetDemo(ctx) {
  if (!ctx.mode.dev || ctx.mode.P !== 'cp_dev_') throw new Error('demo data is for test copies only');
  await clearDemo(ctx);
  return loadDemo(ctx);
}
async function clearDemo(ctx) {
  const { d, mode, env } = ctx;
  if (!mode.dev || mode.P !== 'cp_dev_') throw new Error('demo data is for test copies only');
  const P = mode.P;
  const demoCos = await rows(d.prepare(`SELECT id FROM ${P}companies WHERE name LIKE '%(sample)'`));
  {
    for (const { id: co } of demoCos) {
      let cursor;
      do {
        const l = await env.CLIENT_DATA.list({ prefix: `${mode.R}c${co}/`, cursor });
        if (l.objects.length) await env.CLIENT_DATA.delete(l.objects.map((o) => o.key));
        cursor = l.truncated ? l.cursor : undefined;
      } while (cursor);
      await d.batch(['memberships', 'invites', 'properties', 'projects', 'project_updates', 'requests', 'deliverables', 'activity', 'log', 'listings']
        .map((t) => d.prepare(`DELETE FROM ${P}${t} WHERE company_id = ?`).bind(co)).concat([d.prepare(`DELETE FROM ${P}companies WHERE id = ?`).bind(co)]));
    }
    await d.prepare(`DELETE FROM ${P}passkeys WHERE user_id IN (SELECT id FROM ${P}users WHERE phone LIKE '+1608555%')`).run();
    await d.prepare(`DELETE FROM ${P}users WHERE phone LIKE '+1608555%'`).run();
  }
}
async function loadDemo(ctx) {
  const { d, mode, env } = ctx;
  const P = mode.P, now = Date.now(), DAY = 86400e3;
  const ins = async (sql, ...args) => (await d.prepare(sql).bind(...args).run()).meta.last_row_id;
  const co = await ins(`INSERT INTO ${P}companies (name, status, notes, created, updated) VALUES (?, 'active', ?, ?, ?)`, 'Driftless Land Partners (sample)', 'Fictional demo company for testing.', now, now);
  const co2 = await ins(`INSERT INTO ${P}companies (name, status, notes, created, updated) VALUES (?, 'active', ?, ?, ?)`, 'Prairie Ridge Builders (sample)', 'Second fictional company, for isolation tests.', now, now);
  const user = (phone, first, last, email) => ins(`INSERT INTO ${P}users (phone, first, last, email, status, epoch, created, last_seen, visits) VALUES (?, ?, ?, ?, 'on', 1, ?, ?, 1)`, phone, first, last, email, now, now - 2 * DAY);
  const mem = (c, u, role) => ins(`INSERT INTO ${P}memberships (company_id, user_id, role, status, created) VALUES (?, ?, ?, 'on', ?)`, c, u, role, now);
  const u1 = await user('+16085550101', 'Dana', 'Sample', 'dana@example.com'), u2 = await user('+16085550102', 'Riley', 'Sample', 'riley@example.com');
  const u3 = await user('+16085550103', 'Casey', 'Sample', 'casey@example.com'), u4 = await user('+16085550104', 'Jordan', 'Example', 'jordan@example.com');
  await mem(co, u1, 'owner'); await mem(co, u2, 'admin'); await mem(co, u3, 'member'); await mem(co2, u4, 'owner');
  const prop = (c, name, city, county, acresN, thumb, summary) => ins(`INSERT INTO ${P}properties (company_id, name, address, city, county, state, acres, thumb_url, listing_url, summary, status, created, updated)
    VALUES (?, ?, ?, ?, ?, 'WI', ?, ?, ?, ?, 'active', ?, ?)`, c, name, 'Sample Road (fictional)', city, county, acresN, thumb, '/samples/land-intelligence/complete/', summary, now - 60 * DAY, now);
  const p1 = await prop(co, 'Ridgeview Hunting Tract (sample)', 'Sample Town', 'Sauk', 212.5, '/img/home/map-li-intel-720.webp', 'Rolling hardwoods and crop fields. Sample data for testing.');
  const p2 = await prop(co, 'Creekside 80 (sample)', 'Sample Town', 'Iowa', 80, '/img/home/map-contours-720.webp', 'Creek-bottom ground with a pond. Sample data.');
  const p3 = await prop(co, 'North Pasture (sample)', 'Sample Town', 'Richland', 40, '', '');
  const q1 = await prop(co2, 'Lot 12 Build Site (sample)', 'Sample City', 'Dane', 3.2, '/img/home/map-progress-720.webp', 'Second company: must never show for the first company.');
  const proj = (c, p, name, type, status, ago, notes) => ins(`INSERT INTO ${P}projects (company_id, property_id, name, type, status, requested, description, internal_notes, created, updated, completed)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, c, p, name, type, status, now - ago * DAY, `Sample ${type.toLowerCase()} for testing the portal.`, notes, now - ago * DAY, now - Math.floor(ago / 3) * DAY,
    stageIndex(status) >= DONE_FROM ? now - DAY : null);
  const j1 = await proj(co, p1, 'Ridgeview Land Intelligence Package', 'Land Intelligence Package', 'Data Crunching', 9, 'INTERNAL: client asked for rush; check thermal again.');
  const j2 = await proj(co, p2, 'Creekside Spring Flight', 'Aerial Photos', 'Company URL Assigned (Live)', 40, 'INTERNAL: invoice paid.');
  const j3 = await proj(co, p1, 'Ridgeview Thermal Deer Survey', 'Thermal / Deer Survey', 'SOW Agreement Complete', 3, 'INTERNAL: waiting on cold night.');
  const k1 = await proj(co2, q1, 'Lot 12 Progress Photos', 'Construction Progress', 'Flights Flown', 5, 'INTERNAL: other company secret.');
  const upd = (c, j, body, status, ago) => ins(`INSERT INTO ${P}project_updates (company_id, project_id, ts, body, status, by_name) VALUES (?, ?, ?, ?, ?, 'Novak Geospatial Solutions')`, c, j, now - ago * DAY, body, status);
  await upd(co, j1, 'Flights done. Processing the orthomosaic and 3D model now.', 'Data Crunching', 1);
  await upd(co, j1, 'Flown on a clear morning; all 212 acres covered.', 'Flights Flown', 3);
  await upd(co, j2, 'Listing page is live.', 'Company URL Assigned (Live)', 2);
  await upd(co2, k1, 'Other company update.', 'Flights Flown', 1);
  const kml = `<?xml version="1.0" encoding="UTF-8"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>Sample boundary</name><Placemark><name>Sample boundary (fictional)</name><Polygon><outerBoundaryIs><LinearRing><coordinates>-89.9,43.3,0 -89.89,43.3,0 -89.89,43.31,0 -89.9,43.31,0 -89.9,43.3,0</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark></Document></kml>`;
  const file = async (c, j, p, name, type, body, pub, ago, viewer) => {
    let key = null;
    if (body) { key = `${mode.R}c${c}/${now}-${randomToken(6)}/${name.replace(/[^\w.\- ()]+/g, '_')}.${type}`; await env.CLIENT_DATA.put(key, body, { httpMetadata: { contentType: FORMATS[type].mime } }); }
    return ins(`INSERT INTO ${P}deliverables (company_id, project_id, property_id, name, description, file_type, r2_key, size, original_name, content_type, version, viewer_url, published, uploaded, published_ts, uploaded_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, 'Novak')`, c, j, p, name, 'Sample file for testing.', type, key, body ? body.length : null, body ? `${name}.${type}` : null, body ? FORMATS[type].mime : null,
      viewer || null, pub, now - ago * DAY, pub ? now - ago * DAY : null);
  };
  await file(co, j2, p2, 'Creekside Boundary', 'kml', kml, 1, 2);
  await file(co, j2, p2, 'Creekside Interactive Map', 'map', null, 1, 2, '/samples/land-intelligence/complete/');
  await file(co, j1, p1, 'Ridgeview Draft Ortho (not published)', 'kml', kml, 0, 1);
  await file(co2, k1, q1, 'Lot 12 Other Company File', 'kml', kml, 1, 1);
  await ins(`INSERT INTO ${P}requests (company_id, user_id, property_id, new_property, services, description, instructions, status, ts) VALUES (?, ?, NULL, ?, ?, ?, ?, 'submitted', ?)`,
    co, u3, JSON.stringify({ name: 'Maple Hollow 120 (sample)', address: 'Sample Lane (fictional)', city: 'Sample Town', state: 'WI', acres: '120', notes: 'Gate code from the owner.' }),
    JSON.stringify(['Land Intelligence Package', 'Aerial Video / Fly-Thru']), 'Sample request: new listing coming this spring.', 'Timing: before April 1', now - DAY);
  const act = (c, text, href, ago) => ins(`INSERT INTO ${P}activity (company_id, ts, kind, text, href) VALUES (?, ?, 'demo', ?, ?)`, c, now - ago * DAY, text, href);
  await act(co, 'Ridgeview Land Intelligence Package: Processing Data', `${BASE}projects/${j1}`, 1);
  await act(co, 'New file: Creekside Boundary', `${BASE}deliverables`, 2);
  await act(co, 'Casey sent a project request', `${BASE}projects#requests`, 1);
  await act(co2, 'Other company activity', `${BASE}projects/${k1}`, 1);
  // listings: one on the first company, and a realtor with listings only (no full portal)
  const co3 = await ins(`INSERT INTO ${P}companies (name, status, notes, created, updated) VALUES (?, 'active', ?, ?, ?)`, 'Bluestem Realty (sample)', 'Fictional realtor with listings only.', now, now);
  const u5 = await user('+16085550105', 'Morgan', 'Sample', 'morgan@example.com');
  await mem(co3, u5, 'owner');
  const listing = (c, name, place, ac, status, img, lat, lon, ago) => ins(`INSERT INTO ${P}listings (company_id, name, place, acres, status, url, thumb_url, note, agent, lat, lon, hidden, created, updated)
    VALUES (?, ?, ?, ?, ?, '/samples/land-intelligence/complete/', ?, 'Sample listing for testing.', 'Sample Agent', ?, ?, 0, ?, ?)`, c, name, place, ac, status, img, lat, lon, now - ago * DAY, now - ago * DAY);
  await listing(co3, 'Hidden Valley 60 (sample)', 'Town of Sample, Iowa County', 'About 60 acres', 'Active', '/img/home/map-li-intel-720.webp', 43.0, -90.1, 2);
  await listing(co3, 'Oak Ridge 35 (sample)', 'Town of Sample, Sauk County', 'About 35 acres', 'Coming Soon', '', 43.4, -89.9, 5);
  await listing(co, 'Ridgeview Hunting Tract (sample)', 'Sample Town, Sauk County', '212.5 acres', 'Active', '/img/home/map-li-intel-720.webp', 43.3, -89.8, 1);
  await audit(d, mode, co, WHO, 'Loaded demo data (test copy)');
  return { co, co2, co3, p3, j3 };
}
