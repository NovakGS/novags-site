// Novak client portal: page shell and shared pieces (see _lib/portal.js for data and access).
import { BASE, esc, STAGES, STATUSES, DONE_FROM, stageIndex, clientStage, FORMATS, REQUEST_STATUSES, ROLES, NOVAK_TEL } from './portal.js';

const TZ = 'America/Chicago';
export const day = (ms) => (ms ? new Date(ms).toLocaleDateString('en-US', { timeZone: TZ, month: 'short', day: 'numeric', year: 'numeric' }) : '');
export const when = (ms) => (ms ? new Date(ms).toLocaleString('en-US', { timeZone: TZ, month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'Never');
export const ago = (ms) => {
  if (!ms) return '';
  const m = Math.round((Date.now() - ms) / 60000);
  if (m < 2) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} hr ago`;
  const dd = Math.round(h / 24);
  return dd < 30 ? `${dd} day${dd === 1 ? '' : 's'} ago` : day(ms);
};
export const size = (n) => (!n ? '' : n < 1024 ** 2 ? `${Math.max(1, Math.round(n / 1024))} KB` : n < 1024 ** 3 ? `${(n / 1024 ** 2).toFixed(1)} MB` : `${(n / 1024 ** 3).toFixed(2)} GB`);
export const acres = (a) => (a ? `${Number(a).toLocaleString('en-US', { maximumFractionDigits: 1 })} acres` : '');
export const place = (p) => [p.city, p.county ? `${p.county} County`.replace(/ County County$/, ' County') : '', p.state].filter(Boolean).join(', ');
// a picture or a link a person typed: same-site paths and https only
export const safeUrl = (u) => { u = String(u || '').trim(); return /^\/(?!\/)[^\s"'<>]*$/.test(u) || /^https:\/\/[^\s"'<>]+$/.test(u) ? u : ''; };

const I = {
  home: '<path d="M3 11.5 12 4l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  props: '<path d="M3 20 9 6l4 8 3-5 5 11z"/><circle cx="17" cy="5" r="2"/>',
  projects: '<path d="M4 5h16M4 12h16M4 19h10"/><circle cx="19" cy="19" r="2"/>',
  files: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 13h6M9 17h6"/>',
  plus: '<circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/>',
  team: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c.5-3.5 3-5.5 6-5.5s5.5 2 6 5.5"/><circle cx="17" cy="9" r="2.4"/><path d="M16 14.5c2.6.1 4.4 1.8 5 4.5"/>',
  admin: '<path d="M12 3 4 6v6c0 4.5 3.4 8 8 9 4.6-1 8-4.5 8-9V6z"/>',
};
export const icon = (k) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[k] || ''}</svg>`;

const HEAD = (title) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex, nofollow"><title>${esc(title)} | Novak Geospatial Solutions</title><link rel="icon" href="/favicon.ico" sizes="any">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Open+Sans:wght@400;500;600;700;800&display=swap">
<link rel="stylesheet" href="/portal-assets/portal.css?v=20261217b"><meta name="theme-color" content="#fafafa"></head>`;
const LOGO = `<picture><source srcset="/logo-light-v2.webp?v=20261203" type="image/webp"><img src="/logo-light-v2.png?v=20261203" alt="Novak Geospatial Solutions" width="571" height="262"></picture>`;
const FOOT = `<p class="foot">Novak Geospatial Solutions&trade;, a BUCK2NINETY LLC company &middot; <a href="tel:${NOVAK_TEL}">(608) 820-0224</a></p>`;

export function respond(html, status = 200, cookies = []) {
  const h = new Headers({ 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow',
    'X-Frame-Options': 'DENY', 'Referrer-Policy': 'same-origin' });
  cookies.forEach((c) => h.append('Set-Cookie', c));
  return new Response(html, { status, headers: h });
}
export function go(location, cookies = []) {
  const h = new Headers({ Location: location, 'Cache-Control': 'no-store' });
  cookies.forEach((c) => h.append('Set-Cookie', c));
  return new Response(null, { status: 303, headers: h });
}

// A page for someone who isn't signed in yet (sign-in, invite, code).
export function solo(title, inner, { status = 200, cookies = [], banner = '' } = {}) {
  return respond(`${HEAD(title)}<body>${banner}<div class="solo"><main class="card"><div class="logo">${LOGO}</div>${inner}${FOOT}</main></div></body></html>`, status, cookies);
}

// The signed-in shell. v: { title, tab, company, user, role, viewing (Novak "view as"), dev, multi }
export function shell(v, inner, status = 200, cookies = []) {
  const tab = (k, href, label, ic, cls = '') => `<a href="${href}" class="${v.tab === k ? 'on ' : ''}${cls}"${v.tab === k ? ' aria-current="page"' : ''}>${icon(ic)}<span>${label}</span></a>`;
  const links = [tab('home', BASE, 'Home', 'home'), tab('properties', `${BASE}properties`, 'Properties', 'props'),
    tab('projects', `${BASE}projects`, 'Projects', 'projects'), tab('files', `${BASE}deliverables`, 'Files', 'files')];
  const canTeam = v.role === 'owner' || v.role === 'admin';
  const side = [...links, canTeam ? tab('team', `${BASE}team`, 'Team &amp; Access', 'team') : '',
    v.viewing ? '' : `<a href="${BASE}request" class="req">Request New Project</a>`].join('');
  const bottom = [...links, tab('request', `${BASE}request`, 'Request', 'plus', 'req')].join('');
  const banner = v.viewing ? `<div class="banner"><b>Novak admin view</b><span>Seeing what ${esc(v.company.name)} sees. Read only.</span><a href="${BASE}admin/view/end">End view</a></div>`
    : v.dev ? `<div class="banner dev"><b>Test copy</b><span>No texts are sent here, and this data is separate from the live portal.</span></div>` : '';
  const who = v.user ? esc(v.user.first || 'Account') : 'Novak';
  return respond(`${HEAD(v.title)}<body>${banner}<header class="hd"><div class="hd-in"><a href="${BASE}" aria-label="Portal home">${LOGO}</a>
<div class="co"><b>${esc(v.company ? v.company.name : 'Client Portal')}</b><span>Client Portal</span></div>
<div class="me">${v.multi ? `<a class="pill" href="${BASE}companies">Switch</a>` : ''}${v.viewing ? '' : `<a class="pill" href="${BASE}account" aria-label="Your account">${who}</a>`}</div></div></header>
<div class="wrap"><nav class="side" aria-label="Portal">${side}</nav><main>${inner}${FOOT}</main></div>
<nav class="tabs" aria-label="Portal">${bottom}</nav></body></html>`, status, cookies);
}

// ---------------------------------------------------------------------------------------------- pieces
export const stageChip = (s) => {
  const i = stageIndex(s);
  return `<span class="chip${i >= DONE_FROM ? ' done' : ''}"><span class="dot"></span>${esc(clientStage(s))}</span>`;
};
export const requestChip = (s) => `<span class="chip ${s === 'declined' || s === 'withdrawn' ? 'gray' : s === 'accepted' ? 'done' : 'warn'}">${esc(REQUEST_STATUSES[s] || s)}</span>`;
export function progress(status, { admin = false } = {}) {
  const at = stageIndex(status);
  const pct = Math.round(((at + 1) / STAGES.length) * 100);
  return `<div class="bar" role="img" aria-label="Step ${at + 1} of ${STAGES.length}"><i style="width:${pct}%"></i></div>
<ol class="track" style="margin-top:14px">${STAGES.map((s, i) => `<li class="${i < at ? 'done' : i === at ? 'now' : 'todo'}"><i class="b">${i < at ? '&#10003;' : ''}</i><span>${esc(admin ? s.key : s.client)}</span></li>`).join('')}</ol>`;
}
export function propCard(p, href) {
  const img = safeUrl(p.thumb_url);
  return `<a class="prop" href="${href}"><div class="th"${img ? ` style="background-image:url('${esc(img)}')"` : ''}>${img ? '' : '<span class="ph">No image yet</span>'}</div>
<div class="bd"><h3>${esc(p.name)}</h3><div class="meta">${place(p) ? `<span>${esc(place(p))}</span>` : ''}${p.acres ? `<span>${acres(p.acres)}</span>` : ''}</div>
<div class="meta">${p.last_status ? stageChip(p.last_status) : '<span class="chip gray">No projects yet</span>'}${p.last_update ? `<span>Updated ${ago(p.last_update)}</span>` : ''}</div></div></a>`;
}
export const projectRow = (p, href) => `<a class="row pr" href="${href}"><span class="ic">${String(stageIndex(p.status) + 1)}/${STAGES.length}</span>
<span class="tx"><b>${esc(p.name)}</b><span class="faint">${esc([p.property_name, p.type].filter(Boolean).join(' · '))}</span></span><span class="end">${stageChip(p.status)}<span class="faint">${ago(p.updated || p.created)}</span></span></a>`;
export const fmtLabel = (t) => (FORMATS[t] || FORMATS.other).label;
export const delivRow = (dl, base = BASE) => {
  const f = FORMATS[dl.file_type] || FORMATS.other;
  const href = f.link ? esc(safeUrl(dl.viewer_url) || '#') : `${base}files/${dl.id}`;
  return `<div class="row"><span class="ic">${esc(f.label.slice(0, 4).toUpperCase())}</span><span class="tx"><b>${esc(dl.name)}${dl.version > 1 ? ` <span class="chip gray">v${dl.version}</span>` : ''}</b>
<span class="faint">${esc([dl.property_name, dl.project_name].filter(Boolean).join(' · '))}</span>
<span class="faint">${esc(f.label)}${dl.size ? ` · ${size(dl.size)}` : ''} · ${day(dl.published_ts || dl.uploaded)}</span>${dl.description ? `<span class="sm muted">${esc(dl.description)}</span>` : ''}</span>
<span class="end"><a class="btn small" href="${href}"${f.link ? ' target="_blank" rel="noopener"' : ''}>${f.link ? 'Open' : 'Download'}</a></span></div>`;
};
export async function streamFile(ctx, f) {
  const o = await ctx.env.CLIENT_DATA.get(f.r2_key);
  if (!o) return new Response('Not found.', { status: 404 });
  const name = String(f.original_name || f.name || 'download').replace(/[^\w.\- ()]+/g, '_').slice(0, 120);
  return new Response(o.body, { headers: {
    'Content-Type': f.content_type || (FORMATS[f.file_type] || FORMATS.other).mime || 'application/octet-stream',
    'Content-Disposition': `attachment; filename="${name}"; filename*=UTF-8''${encodeURIComponent(name)}`,
    'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', ...(o.size ? { 'Content-Length': String(o.size) } : {}) } });
}

export const empty = (t) => `<div class="empty">${t}</div>`;
export const roleName = (r) => ROLES[r] || r;
export { STATUSES };
