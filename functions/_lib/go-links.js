// Short links served by /go/<slug>.
//
// Built-in slugs live in GO_LINKS. Add one by adding a line, then deploy.
//   sign: 'https://novakgs.com/some-page/',
//   card: 'https://novakgs.com/card/',
// Private file links are rows in NOVAK_DB table go_links (slug, target_url, label,
// created_at, active). The address and the label stay in that database, not in this
// repo. migrations/0001_go_links.sql is the same CREATE TABLE this file runs on first
// use. Only https addresses are accepted. An unknown slug, an off slug, or an address
// that is not https opens the homepage and returns nothing else.
// A printed QR code should point at https://novakgs.com/go/<slug>?src=qr
// A normal link is https://novakgs.com/go/<slug> (counted as src=link).
//
// Visits are stored in the existing D1 database bound as NOVAK_DB (table go_clicks),
// the same database as client-page activity and /q/ scans. If that binding is missing,
// a built-in redirect still works and the visit is not counted. The IP address is not
// stored. Click rows store the slug only, never the address or the label.
//
// The LinkedIn address below is a server-side redirect target only. Do not copy it into
// HTML, schema, alt text, or any file outside functions/. The public site links to /go/linkedin.

export const GO_LINKS = {
  linkedin: 'https://www.linkedin.com/in/greggsosoka/',
};

const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,40}$/;
const RETAIN_MS = 180 * 86400e3;

export function safeTarget(raw) {
  if (typeof raw !== 'string') return '';
  const value = raw.trim();
  if (value.startsWith('/') && !value.startsWith('//') && !value.includes('\\')) return value;
  let url;
  try { url = new URL(value); } catch { return ''; }
  if (url.protocol !== 'https:' || !url.hostname || url.username || url.password) return '';
  return url.href;
}

const MAX_TARGET = 2000;
const MAX_LABEL = 160;

// Database targets are https only. A site path is fine for a built-in slug, not for a saved file link.
export function httpsTarget(raw) {
  const target = safeTarget(raw);
  if (!target || target.startsWith('/') || target.length > MAX_TARGET) return '';
  return target;
}

export function isGoSlug(slug) {
  return SLUG_RE.test(String(slug || '').trim().toLowerCase());
}

// Normalized config, in the order written above. Invalid slugs are kept so the admin page can show them.
export function goCatalog() {
  const out = [];
  const seen = new Set();
  for (const [key, raw] of Object.entries(GO_LINKS)) {
    const slug = String(key).toLowerCase();
    if (seen.has(slug)) continue;
    seen.add(slug);
    out.push({ slug, target: safeTarget(raw), ok: SLUG_RE.test(slug) });
  }
  return out;
}

export function lookupGo(slug) {
  const key = String(slug || '').toLowerCase();
  if (!SLUG_RE.test(key)) return null;
  const entry = goCatalog().find((item) => item.slug === key && item.ok && item.target);
  return entry ? { slug: entry.slug, target: entry.target } : null;
}

// Active database slug with an https address. Returns null for anything else, including
// an off slug or a bad address, and never includes the label. Built-in slugs win.
export async function lookupGoLink(env, slug) {
  const key = String(slug || '').trim().toLowerCase();
  if (!SLUG_RE.test(key) || lookupGo(key)) return null;
  try {
    const d = await goDb(env);
    if (!d) return null;
    const row = await d.prepare('SELECT target_url, active FROM go_links WHERE slug = ?').bind(key).first();
    if (!row || Number(row.active) !== 1) return null;
    const target = httpsTarget(row.target_url);
    if (!target) return null;
    return { slug: key, target };
  } catch {
    return null;
  }
}

export async function listGoLinks(d) {
  const r = await d.prepare(
    'SELECT slug, target_url, label, created_at, active FROM go_links ORDER BY created_at DESC, slug ASC'
  ).all();
  return (r.results || []).map((row) => ({
    slug: String(row.slug || ''),
    label: String(row.label || ''),
    target: httpsTarget(row.target_url),
    createdAt: Number(row.created_at) || 0,
    storedActive: Number(row.active) === 1,
  }));
}

// Visits per slug, for the admin page and the app's Links screen
export function goCounts(d) {
  return d.prepare(`SELECT slug, COUNT(*) AS n, SUM(ts > ?) AS n7, SUM(ts > ?) AS n30,
          SUM(src = 'qr') AS qr, SUM(device = 'mobile') AS mobile, SUM(device = 'desktop') AS desktop,
          MAX(ts) AS last FROM go_clicks GROUP BY slug`).bind(Date.now() - 7 * 86400e3, Date.now() - 30 * 86400e3);
}

function cleanLabel(raw) {
  return String(raw || '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, MAX_LABEL);
}

// GA4 tags for a new short link (Gregg, Dec 23 2026: pick the page and the rest fills in).
// value -> [utm_source, utm_medium, menu label]. 'none' adds no tags.
export const GO_SOURCES = {
  'facebook': ['facebook', 'social', 'Facebook'],
  'instagram': ['instagram', 'social', 'Instagram'],
  'linkedin': ['linkedin', 'social', 'LinkedIn'],
  'youtube': ['youtube', 'social', 'YouTube'],
  'tiktok': ['tiktok', 'social', 'TikTok'],
  'email': ['email', 'email', 'Email'],
  'print': ['flyer', 'print', 'Flyer or print'],
  'none': ['', '', 'No tags'],
};

// Builds the saved address from the add form: a site page (path) or a pasted https address, then the
// GA4 tags (utm_source, utm_medium, utm_campaign = the slug) when it opens a novakgs.com page.
// A pasted address that already has utm_ tags keeps its own. Returns '' when nothing usable was given.
export function buildGoTarget({ page, targetUrl, source, slug }) {
  let raw = '';
  const path = String(page || '').trim();
  if (path && path !== 'custom') {
    if (!path.startsWith('/') || path.startsWith('//') || path.includes('\\')) return '';
    raw = `https://novakgs.com${path}`;
  } else {
    // A pasted address sometimes carries extra words after it (Dec 2026: "...meta-land-intel Turn off" was saved as
    // "...meta-land-intel%20Turn%20off"). A real address has no spaces, so keep only the text before the first one.
    raw = String(targetUrl || '').trim().split(/\s+/)[0];
  }
  const target = httpsTarget(raw);
  if (!target) return '';
  const tags = GO_SOURCES[String(source || 'none')] || GO_SOURCES.none;
  const url = new URL(target);
  const ours = url.hostname === 'novakgs.com' || url.hostname === 'www.novakgs.com';
  const tagged = [...url.searchParams.keys()].some((k) => k.startsWith('utm_'));
  if (ours && tags[0] && !tagged) {
    url.searchParams.set('utm_source', tags[0]);
    url.searchParams.set('utm_medium', tags[1]);
    url.searchParams.set('utm_campaign', String(slug || '').trim().toLowerCase());
  }
  return httpsTarget(url.href);
}

export async function addGoLink(env, input) {
  const key = String(input && input.slug || '').trim().toLowerCase();
  const target = buildGoTarget({ page: input && input.page, targetUrl: input && input.targetUrl, source: input && input.source, slug: key });
  const label = cleanLabel(input && input.label);
  if (!SLUG_RE.test(key) || !target || !label) return { ok: false, error: 'bad' };
  if (lookupGo(key)) return { ok: false, error: 'taken' };
  let d;
  try { d = await goDb(env); } catch { return { ok: false, error: 'nodb' }; }
  if (!d) return { ok: false, error: 'nodb' };
  try {
    const existing = await d.prepare('SELECT slug FROM go_links WHERE slug = ?').bind(key).first();
    if (existing) return { ok: false, error: 'exists' };
    await d.prepare(
      'INSERT INTO go_links (slug, target_url, label, created_at, active) VALUES (?, ?, ?, ?, 1)'
    ).bind(key, target, label, Date.now()).run();
  } catch {
    return { ok: false, error: 'exists' };
  }
  return { ok: true, slug: key };
}

export async function setGoLinkActive(env, slug, active) {
  const key = String(slug || '').trim().toLowerCase();
  if (!SLUG_RE.test(key)) return { ok: false, error: 'bad' };
  let d;
  try { d = await goDb(env); } catch { return { ok: false, error: 'nodb' }; }
  if (!d) return { ok: false, error: 'nodb' };
  try {
    const existing = await d.prepare('SELECT active FROM go_links WHERE slug = ?').bind(key).first();
    if (!existing) return { ok: false, error: 'missing' };
    await d.prepare('UPDATE go_links SET active = ? WHERE slug = ?').bind(active ? 1 : 0, key).run();
  } catch {
    return { ok: false, error: 'nodb' };
  }
  return { ok: true, slug: key };
}

// Removes a saved link made in error (Gregg, Dec 23 2026) and its visit history, so the slug leaves the admin
// table and can be saved again. Built-in slugs are not in go_links and cannot be removed here.
export async function deleteGoLink(env, slug) {
  const key = String(slug || '').trim().toLowerCase();
  if (!SLUG_RE.test(key) || lookupGo(key)) return { ok: false, error: 'bad' };
  let d;
  try { d = await goDb(env); } catch { return { ok: false, error: 'nodb' }; }
  if (!d) return { ok: false, error: 'nodb' };
  try {
    const existing = await d.prepare('SELECT slug FROM go_links WHERE slug = ?').bind(key).first();
    if (!existing) return { ok: false, error: 'missing' };
    await d.batch([
      d.prepare('DELETE FROM go_links WHERE slug = ?').bind(key),
      d.prepare('DELETE FROM go_clicks WHERE slug = ?').bind(key),
    ]);
  } catch {
    return { ok: false, error: 'nodb' };
  }
  return { ok: true, slug: key };
}

export function isHomepageTarget(target) {
  try {
    const url = new URL(target);
    return url.protocol === 'https:' && url.hostname === 'novakgs.com' && url.pathname === '/' && !url.search && !url.hash;
  } catch { return false; }
}

// Text the admin page can print. Never returns a raw target for the LinkedIn slug,
// so that address stays in this file and out of HTML sent to the browser.
export function destinationNote(entry) {
  if (!entry) return 'No longer in the link list. Older visits are still shown.';
  if (!entry.ok || !entry.target) return 'This short link opens the homepage.';
  if (isHomepageTarget(entry.target)) return 'Placeholder. Still opens the homepage.';
  if (entry.slug === 'linkedin') return 'Opens the LinkedIn profile. The address stays in the server config.';
  return '';
}

let schemaReady = false;
export async function goDb(env) {
  const d = env.NOVAK_DB;
  if (!d) return null;
  if (!schemaReady) {
    await d.batch([
      d.prepare(`CREATE TABLE IF NOT EXISTS go_clicks (
        id INTEGER PRIMARY KEY,
        ts INTEGER NOT NULL,
        slug TEXT NOT NULL,
        src TEXT NOT NULL,
        referrer TEXT NOT NULL,
        device TEXT NOT NULL,
        country TEXT NOT NULL,
        city TEXT NOT NULL
      )`),
      d.prepare('CREATE INDEX IF NOT EXISTS go_clicks_slug_ts ON go_clicks (slug, ts)'),
      d.prepare(`CREATE TABLE IF NOT EXISTS go_links (
        slug TEXT PRIMARY KEY,
        target_url TEXT NOT NULL,
        label TEXT NOT NULL DEFAULT '',
        created_at INTEGER NOT NULL,
        active INTEGER NOT NULL DEFAULT 1
      )`),
    ]);
    schemaReady = true;
  }
  return d;
}

export async function purgeGo(d) {
  await d.prepare('DELETE FROM go_clicks WHERE ts < ?').bind(Date.now() - RETAIN_MS).run();
}
