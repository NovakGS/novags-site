// Short links served by /go/<slug>.
//
// Add a slug by adding one line to GO_LINKS, then deploy. Nothing else has to change.
//   sign: 'https://novakgs.com/some-page/',
//   card: 'https://novakgs.com/card/',
// A printed QR code should point at https://novakgs.com/go/<slug>?src=qr
// A normal link is https://novakgs.com/go/<slug> (counted as src=link).
//
// Visits are stored in the existing D1 database bound as NOVAK_DB (table go_clicks),
// the same database as client-page activity and /q/ scans. If that binding is missing,
// the redirect still works and the visit is not counted. The IP address is not stored.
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
    ]);
    schemaReady = true;
  }
  return d;
}

export async function purgeGo(d) {
  await d.prepare('DELETE FROM go_clicks WHERE ts < ?').bind(Date.now() - RETAIN_MS).run();
}
