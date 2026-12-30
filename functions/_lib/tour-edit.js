// Client editing of 360 tours on novakgs.com/clients/<job>/edit (360 Panorama program, Dec 24, 2026). Goes in functions/_lib/tour-edit.js.
// Two files, one writer each, so neither side can overwrite the other:
//   <job>/manifest.json      written only by the 360 Panorama program at Publish
//   <job>/_client.json       written only here: { v, rev, items: { path: { v, was, since, rev, at } }, log: [...], mail }
// Visitors get the program's version with the client's changes on top. manifest.client_rev is the last change the program has
// brought in; changes up to that number are already in the manifest (or Gregg decided against them), so only newer ones go on top.
//   <job>/_edit_access.json  the editing password's record, apart from the viewing password; <job>/_edit_pw.json is what the admin page shows
import { graphToken, graphCall } from '../api/quote.js';

const COOKIE = 'nv_edit', DAYS = 30, LOG_MAX = 500, LOG_BYTES = 1.5e6;
const NO = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', 'X-Content-Type-Options': 'nosniff' };
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', ...NO } });
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const read = async (bucket, key) => { const o = await bucket.get(key); return o ? o.json() : null; };
const empty = () => ({ v: 1, rev: 0, items: {}, log: [], mail: 0 });

// ---------------------------------------------------------------------------------------------- the tour with the client's changes
/** A change that still has to go on top. One the client put back to what it was counts only when the program brought in the
 *  version in between (since <= base); otherwise there is nothing of theirs left to show. */
const live = (i, base) => !!i && i.rev > base && !(same(i.v, i.was) && i.since > base);

/** The program's own value of one thing a client can change; undefined when it isn't in the tour. */
export function valueOf(m, path) {
  const [kind, id, field] = path.split('/'), o = m.opt || {}, by = (L) => (L || []).find((x) => x.id === id);
  if (path === 'order') return m.scenes.map((s) => s.id);
  if (kind === 'stop') { const s = by(m.scenes); return !s ? undefined : field === 'name' ? s.name : field === 'view' ? [s.yaw, s.pitch, s.hfov] : field === 'hide' ? !!s.hide : undefined; }
  if (kind === 'label') { const k = o.labels && by(m.labels); return !k ? undefined : field === 'title' ? k.title : field === 'hide' ? !!k.hide : undefined; }
  if (kind === 'spot') { const k = o.spots && by(m.scenes.flatMap((s) => s.info || [])); return !k ? undefined : field === 'hide' ? !!k.hide : ['title', 'text', 'link'].includes(field) ? k[field] || '' : undefined; }
  if (kind === 'guide') { const k = o.guided && by(m.guide); return !k ? undefined : field === 'secs' ? k.secs || 0 : ['title', 'text'].includes(field) ? k[field] || '' : undefined; }
  if (kind === 'property' && o.menu) { const p = m.property || {}; return id === 'text' ? p.text || '' : id === 'rows' ? p.rows || [] : undefined; }
  return undefined;
}

function put(m, path, v) {
  const [kind, id, field] = path.split('/'), each = (L, f) => (L || []).filter((x) => x.id === id).forEach(f);
  if (path === 'order') { const at = new Map(v.map((x, i) => [x, i])); m.scenes = m.scenes.map((s, i) => [at.has(s.id) ? at.get(s.id) : 1e3 + i, s]).sort((a, b) => a[0] - b[0]).map((x) => x[1]); return; }
  if (kind === 'stop') each(m.scenes, (s) => { if (field === 'view') { [s.yaw, s.pitch, s.hfov] = v; s.aimed = true; } else { s[field] = v; if (field === 'name') for (const d of m.downloads || []) if (d.stop === id) d.view = v; } });
  if (kind === 'label') each(m.labels, (k) => { k[field] = v; });
  if (kind === 'spot') for (const s of m.scenes) each(s.info, (k) => { if (field === 'link' && k.link !== v) delete k.snap; k[field] = v; });      // the picture was of the old website
  if (kind === 'guide') each(m.guide, (k) => { if (field === 'secs' && !v) delete k.secs; else k[field] = v; });
  if (kind === 'property') { m.property = m.property || {}; m.property[id] = v; }
}

/** What a visitor gets. With edit, hidden things stay in, marked hide, for the editor. Changes to things no longer in the tour are left out, not lost. */
export function mergeTour(m, doc, edit = false) {
  const base = m.client_rev || 0;
  for (const [path, i] of Object.entries((doc && doc.items) || {})) if (live(i, base) && valueOf(m, path) !== undefined) put(m, path, i.v);
  if (m.scenes.length && m.scenes.every((s) => s.hide)) for (const s of m.scenes) delete s.hide;      // never an empty tour
  if (edit) return m;
  const shown = new Set(m.scenes.filter((s) => !s.hide).map((s) => s.id));
  m.scenes = m.scenes.filter((s) => shown.has(s.id)).map((s) => ({ ...s, info: (s.info || []).filter((k) => !k.hide) }));
  if (m.labels) m.labels = m.labels.filter((k) => !k.hide);
  if (m.guide) m.guide = m.guide.filter((k) => shown.has(k.stop));
  if (m.downloads) m.downloads = m.downloads.filter((d) => !d.stop || shown.has(d.stop));
  if (m.scenes.length === 1 && m.kicker === '360 Panorama Tour') m.kicker = '360 Panorama';
  delete m.client_rev; delete m.client_edit; delete m.client_build;
  return m;
}

// ---------------------------------------------------------------------------------------------- saving
// The same limits as the program (pa_project.py clean_tour).
const text = (v, n) => String(v == null ? '' : v).replace(/\r\n?/g, '\n').replace(/[\x00-\x08\x0b-\x1f]/g, '').trim().slice(0, n);
const num = (v, a, b) => { if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error('That number can’t be used.'); return Math.round(Math.min(b, Math.max(a, v)) * 100) / 100; };
const need = (t) => { if (!t) throw new Error('It can’t be empty.'); return t; };
/** A value fit to keep, or an Error with the reason in plain words. m is the tour as the client sees it now. */
export function cleanValue(m, path, v) {
  const [kind, id, field] = path.split('/');
  if (path === 'order') { const ids = m.scenes.map((s) => s.id), got = [...new Set(Array.isArray(v) ? v : [])].filter((x) => ids.includes(x)); return got.concat(ids.filter((x) => !got.includes(x))); }
  if (field === 'hide') { if (kind === 'stop' && v && !m.scenes.some((s) => s.id !== id && !s.hide)) throw new Error('The tour needs at least one stop.'); return !!v; }
  if (kind === 'stop') { if (field === 'name') return need(text(v, 60)); if (!Array.isArray(v) || v.length !== 3) throw new Error('That view can’t be used.'); return [num(v[0], -180, 180), num(v[1], -85, 85), num(v[2], 12, 115)]; }
  if (kind === 'label') return need(text(v, 60));
  if (kind === 'spot') {
    if (field === 'title') return need(text(v, 80)); if (field === 'text') return text(v, 1500);
    const t = text(v, 500), k = m.scenes.flatMap((s) => s.info || []).find((x) => x.id === id);
    if (t && !/^https?:\/\/[^\s"<>]+$/.test(t)) throw new Error('A link starts with https:// and has no spaces.');
    if (!t && !k.file && ['link', 'video'].includes(k.kind)) throw new Error('This one needs a link. To take it off the tour, hide it.'); return t;
  }
  if (kind === 'guide') return field === 'title' ? text(v, 80) : field === 'text' ? text(v, 600) : v ? Math.round(num(v, 2, 600) * 10) / 10 : 0;
  if (path === 'property/text') return text(v, 3000);
  if (path === 'property/rows') { if (!Array.isArray(v)) throw new Error('Those lines can’t be used.'); return v.slice(0, 40).filter((r) => Array.isArray(r)).map((r) => [text(r[0], 40), text(r[1], 160)]).filter((r) => r[0] || r[1]); }
  throw new Error('That can’t be changed here.');
}

const WHAT = { name: 'name', view: 'opening view', hide: 'shown or hidden', title: 'wording', text: 'text', link: 'link', secs: 'seconds' };
/** What a change is about, for people: Stop "Ball Field": name */
export function nameOf(m, path) {
  const [kind, id, field] = path.split('/'); if (path === 'order') return 'Order of the stops'; if (kind === 'property') return id === 'text' ? 'Property description' : 'Property info lines';
  const L = kind === 'stop' ? m.scenes : kind === 'label' ? m.labels : kind === 'guide' ? m.guide : m.scenes.flatMap((s) => s.info || []), k = (L || []).find((x) => x.id === id) || {};
  return `${{ stop: 'Stop', label: 'Label', spot: 'Spot', guide: 'Guided view' }[kind]} "${String(k.name || k.title || '').slice(0, 60)}": ${WHAT[field]}`;
}

/** Put a list of changes into the client's file. Pure: it touches nothing but doc. */
export function applyChanges(doc, m, changes, seen, by, now) {
  const base = m.client_rev || 0, rev = Math.max(doc.rev || 0, base) + 1, out = { saved: [], stale: [], gone: [], bad: [] };
  for (const [p, i] of Object.entries(doc.items)) if (i.rev <= base) delete doc.items[p];      // these are in the program's version now; the log keeps them
  for (const { path, value } of changes) {
    const mine = valueOf(m, path); if (mine === undefined) { out.gone.push(path); continue; }
    const now$ = mergeTour(structuredClone(m), doc, true), had = valueOf(now$, path), i = own(doc.items, path) ? doc.items[path] : null; let v;
    if (i && i.rev > seen) { out.stale.push(path); continue; }                                 // someone changed it in another window
    try { v = cleanValue(now$, path, value); } catch (e) { out.bad.push({ path, why: e.message }); continue; }
    if (same(v, had)) { out.saved.push({ path, value: v }); continue; }
    const last = doc.log[doc.log.length - 1];
    if (last && last.path === path && last.by === by && last.rev > (doc.mail || 0) && now - last.at < 6e5) { last.to = v; last.rev = rev; last.at = now; if (same(last.from, v)) doc.log.pop(); }      // still typing: one line in the history
    else doc.log.push({ rev, at: now, by, path, name: nameOf(now$, path), from: had, to: v });
    doc.items[path] = { v, was: i ? i.was : mine, since: i ? i.since : rev, rev, at: now }; out.saved.push({ path, value: v }); out.changed = true;
  }
  if (out.changed) { doc.rev = rev; doc.log = doc.log.slice(-LOG_MAX); while (doc.log.length > 20 && JSON.stringify(doc.log).length > LOG_BYTES) doc.log.splice(0, 20); }
  return out;
}

/** Change the client's file. Only written when nobody else wrote it in between; otherwise it starts over from their version. */
async function change(bucket, job, f) {
  const key = `${job}/_client.json`, kind = { httpMetadata: { contentType: 'application/json' } };
  for (let t = 0; t < 8; t++) {
    const o = await bucket.get(key); if (!o) { await bucket.put(key, JSON.stringify(empty()), kind); continue; }
    const doc = await o.json(), r = await f(doc); if (!r.write) return r;      // a file that can't be read stops here, and is never written over
    if (await bucket.put(key, JSON.stringify(doc), { ...kind, onlyIf: { etagMatches: o.etag } })) return r;
    await new Promise((ok) => setTimeout(ok, 40 + Math.random() * 120 * (t + 1)));
  }
  throw new Error('busy');
}

async function save(bucket, job, body, by, tell) {
  const list = (Array.isArray(body.changes) ? body.changes : []).filter((c) => c && typeof c.path === 'string' && /^[\w/]{4,60}$/.test(c.path)).slice(0, 60), seen = Number(body.rev) || 0;
  if (!list.length) return json({ ok: false, error: 'Nothing to save.' }, 400);
  return change(bucket, job, async (doc) => {
    const m = await read(bucket, `${job}/manifest.json`); if (!m || !m.client_edit) return json({ ok: false, error: 'This tour can’t be changed right now.' }, 404);
    if (body.build !== m.client_build) return json({ ok: false, reload: true, error: 'The tour was just updated. Load the new version, then make this change again.' }, 409);
    const r = applyChanges(doc, m, list, seen, by, Date.now());
    const res = json({ ok: !r.stale.length && !r.gone.length && !r.bad.length, rev: doc.rev, saved: r.saved, stale: r.stale, gone: r.gone, bad: r.bad, log: recent(doc) }); res.write = !!r.changed; if (by === 'client' && (body.leave || doc.log.some((x) => x.rev > (doc.mail || 0) && x.by === 'client' && Date.now() - x.at > 18e5))) res.tell = true; return res;
  }).then((res) => { if (res.tell) tell(); return res;
  });
}
const recent = (doc) => doc.log.slice(-60).reverse();

// ---------------------------------------------------------------------------------------------- the email to Gregg
const show = (v, old) => old && Array.isArray(v) && v.length && !Array.isArray(v[0]) ? (typeof v[0] === 'number' ? 'the earlier view' : 'the earlier order') : v === true ? 'hidden' : v === false ? 'shown' : v === '' ? '(empty)' : Array.isArray(v) ? (v.length && Array.isArray(v[0]) ? v.map((r) => r.join(': ')).join('; ') : typeof v[0] === 'number' ? 'a new view' : 'a new order') : String(v);
/** One email for everything since the last one. The editor asks for it when the client stops or leaves. */
async function notify({ env, bucket, job, tour, origin, base = `/clients/${job}/` }) {
  const to = String(env.QUOTE_ALERT_TO || 'info@novakgs.com').trim(), from = String(env.QUOTE_ALERT_FROM || 'info@novakgs.com').trim(); if (to.toLowerCase() === 'off') return false;
  let L = [], was = 0;
  await change(bucket, job, async (doc) => { was = doc.mail || 0; L = doc.log.filter((x) => x.rev > was && x.by === 'client'); doc.mail = doc.rev; return { write: L.length > 0 }; });      // claimed first, so two windows can't send it twice
  if (!L.length) return false;
  try {
    const lines = L.slice(-40).map((x) => `${x.name}\n   Was: ${show(x.from, true).slice(0, 300)}\n   Now: ${show(x.to).slice(0, 300)}`);
    const body = [`The client changed the 360 tour "${tour.title}". ${L.length === 1 ? 'The change is' : `These ${L.length} changes are`} live now.`, '', ...(L.length > 40 ? [`The latest 40 of ${L.length}:`, ''] : []), lines.join('\n\n'), '', `Tour: ${origin}${base}`, 'To bring them into Tour Setup: 360 Panorama program, Client Changes.'].join('\n');
    const res = await graphCall(await graphToken(env), 'POST', `/users/${encodeURIComponent(from)}/sendMail`, { message: { subject: `Client changed a 360 tour: ${tour.title}`, body: { contentType: 'Text', content: body }, toRecipients: to.split(/[,;]/).map((a) => a.trim()).filter(Boolean).map((address) => ({ emailAddress: { address } })) }, saveToSentItems: false });
    if (res && res.ok === false) throw new Error('mail ' + res.status); return true;
  } catch (e) {
    console.error('tour change not emailed:', String((e && e.message) || e).slice(0, 200));
    await change(bucket, job, async (doc) => { doc.mail = Math.min(doc.mail, was); return { write: true }; }).catch(() => {}); return false;      // the next one carries these too
  }
}

// ---------------------------------------------------------------------------------------------- signing in
async function sign(access, job, exp) {
  const key = await crypto.subtle.importKey('raw', new Uint8Array(access.hash.match(/../g).map((h) => parseInt(h, 16))), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return [...new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`novak-tour-edit-v1:${job}:${exp}`)))].map((b) => b.toString(16).padStart(2, '0')).join('');
}
/** True for a visitor who gave the editing password. Being able to look at a tour never counts, since an open tour lets everyone look. */
export async function canEdit(request, bucket, job, tour, K) {
  if (!tour || !tour.edit) return false;
  const [exp, sig] = K.readCookie(request, COOKIE).split('.'); if (!/^\d{9,11}$/.test(exp || '') || !sig || Number(exp) < Date.now() / 1000) return false;
  const a = await read(bucket, `${job}/_edit_access.json`).catch(() => null); return !!(a && a.hash && K.safeEqual(sig, await sign(a, job, exp)));
}

// "Edit Your" with the Novak360 logo after it, standing on the same line as NOVAK. A tour with no Novak branding (novak is
// not true in _page.json) keeps plain words, so a client's own tour never shows the logo.
const LOGO = '<span class="lg"><img src="/novak360/logo-panoramic-media-light.webp" width="900" height="322" alt="Novak360™ Panoramic Media Tour"><svg class="tm" viewBox="0 0 537 257" fill="currentColor" aria-hidden="true"><path d="M0 0H216V49H137V257H76V49H0ZM257 0H329L397 175L466 0H537V257H476V104L414 257H380L319 104V257H257Z"/></svg></span>';
function login(tour, base, status, error) {
  const logo = tour.novak === true;
  return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex, nofollow"><title>Edit ${esc(tour.title)}</title><style>
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:20px;background:#f4f6f8;color:#1d2733;font:16px/1.5 Arial,sans-serif}main{width:100%;max-width:420px;background:#fff;border:1px solid #d9dee4;border-top:3px solid #1F3444;border-radius:10px;padding:26px 24px}h1{margin:0 0 4px;font-size:23px;line-height:1.2;color:#1F3444}p{margin:0 0 16px;color:#5a6470;font-size:14.5px}label{display:block;font-weight:700;font-size:13px}input{width:100%;height:46px;margin:6px 0 14px;padding:0 12px;border:1px solid #b9c2cb;border-radius:6px;font:16px Arial}button{width:100%;height:46px;border:0;border-radius:6px;background:#1F3444;color:#fff;font:700 15px Arial;cursor:pointer}.err{color:#b3261e;font-weight:700}a{color:#1F3444}${logo ? 'main{max-width:466px}h1{margin-bottom:8px;white-space:nowrap}h1 .lg{display:inline-block;position:relative;width:300px;margin-left:6px;vertical-align:-38.5px}h1 img{display:block;width:100%;height:auto}h1 .tm{position:absolute;left:97.1%;bottom:36.7%;width:11px;height:auto}@media(max-width:500px){h1 .lg{display:block;width:100%;max-width:300px;margin:-12px 0 0;vertical-align:0}}' : ''}</style></head>
<body><main><h1>Edit Your ${logo ? LOGO : 'Tour'}</h1><p>${esc(tour.title)}</p>${error ? `<p class="err" role="alert">${error}</p>` : ''}<form method="post" action="${base}edit"><label for="pw">Editing Password</label><input id="pw" name="password" type="password" autocomplete="current-password" required autofocus><button type="submit">Sign In</button></form>
<p style="margin:16px 0 0">This is not the password for viewing the tour. If you don&rsquo;t have it, ask whoever sent you this link.</p></main></body></html>`, { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': "frame-ancestors 'none'", ...NO } });
}

// ---------------------------------------------------------------------------------------------- addresses
/** /clients/<job>/edit and /clients/<job>/_edit/<what>. Null for anything else. K holds the helpers of functions/clients/[[path]].js. */
export async function editRoute({ request, env, bucket, job, base, rest, tour, admin, editor, waitUntil, K }) {
  const page = rest.length === 1 && rest[0] === 'edit', call = rest.length === 2 && rest[0] === '_edit' ? rest[1] : ''; if (!page && !call) return null;
  if (!tour || !tour.edit) return K.plain(404, 'Not found.');
  const url = new URL(request.url), post = request.method === 'POST', sent = request.headers.get('Origin');
  if (post && sent !== url.origin) return K.plain(403, 'Not allowed.');
  if (page && url.pathname.endsWith('/')) return K.redirect(`${base}edit`);
  if (page && post) {
    const ip = request.headers.get('CF-Connecting-IP') || ''; if (await K.lockedOut(env, ip)) return login(tour, base, 429, 'Too many tries. Please wait 15 minutes and try again.');
    let given = ''; try { given = String((await request.formData()).get('password') || '').trim(); } catch { /* treated as wrong */ }
    const a = await read(bucket, `${job}/_edit_access.json`).catch(() => null);
    if (!a || !a.hash || !given || given.length > 200 || !K.safeEqual(await K.pbkdf2(given, a.salt, a.iter || 100000), a.hash)) { waitUntil(K.noteFail(env, ip)); return login(tour, base, 401, 'That password didn&rsquo;t work. Please try again.'); }
    const exp = Math.floor(Date.now() / 1000) + DAYS * 86400; waitUntil(K.log([['login', 'Tour editing']]));
    return K.redirect(`${base}edit`, [`${COOKIE}=${exp}.${await sign(a, job, exp)}; Path=${base}; Max-Age=${DAYS * 86400}; HttpOnly; Secure; SameSite=Lax`]);
  }
  if (!admin && !editor) return page ? login(tour, base, 401, '') : json({ ok: false, signin: true, error: 'Your sign-in ended. Sign in again to keep editing.' }, 401);
  if (page) {
    if (request.method !== 'GET') return K.plain(405, 'Not allowed.');
    const o = await bucket.get(`${job}/index.html`); let t = o ? await o.text() : ''; if (!t.includes('<!--pano-->') || !(await bucket.head(`${job}/client-edit.js`))) return K.plain(404, 'This tour can’t be changed online yet.');
    t = t.split(`/clients/${job}/`).join(base).replace('<!--pano-->', `<script>window.PANO=${JSON.stringify({ edit: 'client', manifest: '_edit/tour', admin: !!admin })};</script>`).replace('</body>', '<script src="client-edit.js?r=' + Date.now().toString(36) + '"></script></body>');
    return new Response(t, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': "frame-ancestors 'none'", ...NO } });
  }
  if (call === 'tour' && request.method === 'GET') {
    const m = await read(bucket, `${job}/manifest.json`), doc = (await read(bucket, `${job}/_client.json`)) || empty(); if (!m || !m.client_edit) return json({ ok: false }, 404);
    const build = m.client_build; return json({ ...mergeTour(m, doc, true), editing: { rev: doc.rev, build, log: recent(doc) } });
  }
  if (!post) return K.plain(405, 'Not allowed.');
  if (call === 'out') return K.redirect(`${base}edit`, [`${COOKIE}=; Path=${base}; Max-Age=0; HttpOnly; Secure; SameSite=Lax`]);
  if (call === 'done') { if (!admin) waitUntil(notify({ env, bucket, job, tour, origin: url.origin, base })); return new Response(null, { status: 204 }); }
  if (call !== 'save') return K.plain(404, 'Not found.');
  const raw = await request.text(); if (raw.length > 2e5) return json({ ok: false, error: 'That is too much at once.' }, 413);
  let body; try { body = JSON.parse(raw); } catch { return json({ ok: false }, 400); }
  try { return await save(bucket, job, body || {}, admin ? 'novak' : 'client', () => waitUntil(notify({ env, bucket, job, tour, origin: url.origin, base }))); } catch (e) { console.error('tour change not saved:', String((e && e.message) || e).slice(0, 200)); return json({ ok: false, error: 'It could not be saved. Please try again.' }, 503); }
}

/** oldBase and base: the page's own addresses, when it is shown somewhere other than /clients/<job>/. */
/** manifest.json with the client's changes on top, or null when there are none (the file is then served as it is). */
export async function tourManifest(request, bucket, job, oldBase = '', base = '') {
  const doc = await read(bucket, `${job}/_client.json`); if (!doc || !Object.keys(doc.items || {}).length) return null;
  const m = await read(bucket, `${job}/manifest.json`); if (!m) return null;
  return new Response(request.method === 'HEAD' ? null : base === oldBase ? JSON.stringify(mergeTour(m, doc)) : JSON.stringify(mergeTour(m, doc)).split(oldBase).join(base), { headers: { 'Content-Type': 'application/json; charset=utf-8', ...NO, 'Cache-Control': 'private, no-cache' } });
}

// ---------------------------------------------------------------------------------------------- the admin page
/** Set the editing password from the admin page. Returns what the page says about it: 'editok', 'short' or 'editsame'. */
export async function setEditPassword(bucket, job, form, K) {
  let pw = String(form.get('password') || '').trim(); if (form.get('generate') || !pw) pw = K.generatePassword(); if (pw.length < 8) return 'short';
  const view = await read(bucket, `${job}/_access.json`).catch(() => null); if (view && view.hash && view.salt && K.safeEqual(await K.pbkdf2(pw, view.salt, view.iter || 100000), view.hash)) return 'editsame';      // everyone who can look could then edit
  const salt = K.hex(crypto.getRandomValues(new Uint8Array(16))), updated = new Date().toISOString().slice(0, 19), kind = { httpMetadata: { contentType: 'application/json' } };
  await bucket.put(`${job}/_edit_access.json`, JSON.stringify({ salt, iter: 100000, hash: await K.pbkdf2(pw, salt, 100000), updated }), kind); await bucket.put(`${job}/_edit_pw.json`, JSON.stringify({ pw, updated }), kind);
  if (!(await bucket.head(`${job}/_client.json`))) await bucket.put(`${job}/_client.json`, JSON.stringify(empty()), kind); return 'editok';
}

export async function editBlock(bucket, job, when, base = `/clients/${job}/`) {
  const tour = await read(bucket, `${job}/_page.json`).catch(() => null); if (!tour || tour.kind !== '360' || !tour.edit) return '';
  const pw = await read(bucket, `${job}/_edit_pw.json`).catch(() => null), doc = (await read(bucket, `${job}/_client.json`).catch(() => null)) || empty(), link = `https://novakgs.com${base}edit`;
  return `<h2 id="editing">Tour Editing</h2><p class="sub">The client changes the tour at <a href="/clients/${job}/edit">${link}</a> with a password of its own. Changes go live right away and are emailed to you.</p>
  <div class="card"><div class="pw"><span class="muted">Editing password</span>${pw && pw.pw ? `<code id="epv" data-p="${esc(pw.pw)}">••••••••••</code>
    <button class="pill" type="button" onclick="const c=document.getElementById('epv');const s=c.textContent.startsWith('•');c.textContent=s?c.dataset.p:'••••••••••';this.textContent=s?'Hide':'Show'">Show</button>
    <button class="pill" type="button" onclick="navigator.clipboard.writeText(document.getElementById('epv').dataset.p);this.textContent='Copied'">Copy</button>` : '<span class="muted">Not set yet, so the client can’t edit.</span>'}</div>
  <form class="reset" method="post" action="/clients/admin/${job}/editpassword"><input name="password" type="text" minlength="8" placeholder="New editing password (8+ characters)" autocomplete="off" spellcheck="false">
    <button class="pill o" type="submit">Set Password</button><button class="pill" type="submit" name="generate" value="1" formnovalidate>Generate One</button><span class="muted">Signs out anyone who is editing with the old one.</span></form></div>
  <div class="card" style="margin-top:10px"><table><thead><tr><th>Change</th><th>Was</th><th>Now</th><th style="text-align:right">When</th></tr></thead><tbody>${doc.log.slice(-30).reverse().map((x) => `<tr><td>${esc(x.name)}${x.by === 'novak' ? ' <span class="muted">(you)</span>' : ''}</td><td>${esc(show(x.from, true).slice(0, 140))}</td><td>${esc(show(x.to).slice(0, 140))}</td><td class="n">${when(x.at)}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">No changes yet.</td></tr>'}</tbody></table></div>`;
}
