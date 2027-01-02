// Company portals made with the New Company Portal button in Land Intelligence (Gregg, Jan 2 2027: "Build the button").
//
// A new company needs no change to this site's code and no page of its own in storage. The button saves one record per
// company in a private file (STORE), and this file does the rest:
//   - loadPortals() puts the saved companies beside the hand-written ones in company-portals.js, so the address, sign-in,
//     company code, app, admin page, quotes and Team page all know them
//   - the page and its scripts are drawn from the Sample Company Portal each time they are opened (site-portal-page.js),
//     with the company's name, logo, colors and font. So a change to the sample is on every one of these portals at once,
//     and none of them can fall behind ("I NEED TO TRUST THAT UPDATES I MAKE ARE ALSO MADE TO SAMPLES. site-wide.")
//   - listings that Land Intelligence publishes for the company show up by themselves (<job>/_portal_listings.json)
// Travis's and EXIT's portals aren't touched: they stay hand-written entries with their own pages in storage.
//
// Only something that can write to the private bucket can add or change a company (the key his other programs publish
// with). A bad record is left out, never half used: see clean(). The file is read again after a minute.
import { COMPANY_PORTALS, PORTALS, PORTAL_BY_JOB, PORTAL_ROOT } from './company-portals.js';
import { AGENT_PORTALS, PORTAL_LISTINGS } from './agents.js';
import { drawPage, drawScript, SCRIPTS, MASTER, MASTER_SCRIPTS } from './site-portal-page.js';

export const STORE = '_portals/_portals.json';
export const PREVIEWS = '_portals/previews/';
// company portals get 10% off every listing (Gregg, Dec 22 2026). Founding Partner prices are only ever given by him.
export const PORTAL_DISCOUNT = { pct: 10, label: 'Company Portal Discount' };

const HAND_WRITTEN = new Set(Object.keys(COMPANY_PORTALS));
const HAND_JOBS = new Set(Object.values(PORTALS));
const HAND_CODES = Object.values(COMPANY_PORTALS).map((p) => codeKey(p.code));
const SLUG = /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])$/;
// words that already mean something in the site's addresses, or would read as Novak's own
const TAKEN = new Set(['admin', 'sample', 'preview', 'status', 'novak', 'novakgs', 'clients', 'portal', 'portals', 'test']);
const HEX = /^#[0-9a-f]{6}$/i;

/** A company code as it is compared: letters and numbers, any case (agents.js portalByCode does the same). */
export function codeKey(c) { return String(c || '').toLowerCase().replace(/[^a-z0-9]/g, ''); }
// plain words only. Straight quotes become curly ones, so a name can stand inside the page's scripts
const text = (v, n) => String(v == null ? '' : v).replace(/[<>\\`{}\u0000-\u001f\u007f\u2028\u2029]/g, ' ').replace(/"([^"]*)"/g, '“$1”').replace(/"/g, '”')
  .replace(/(^|[\s(])'/g, '$1‘').replace(/'/g, '’').replace(/\s+/g, ' ').trim().slice(0, n);
const hex = (v) => (HEX.test(String(v || '')) ? String(v).toLowerCase() : '');

/** One saved company, checked. -> { slug, job, ... } or { problem } in words the program can show. */
export function clean(slug, r) {
  if (!r || typeof r !== 'object') return { problem: 'The record is empty.' };
  if (!SLUG.test(String(slug || '')) || TAKEN.has(slug)) return { problem: 'The portal address can only have small letters, numbers, and dashes, and can’t be a word the website uses.' };
  if (HAND_WRITTEN.has(slug) || HAND_JOBS.has(`${slug}-portal`)) return { problem: 'That portal address is already used.' };
  const code = String(r.code || '').trim();
  if (!/^[a-z0-9]{3,20}$/i.test(code)) return { problem: 'The company code needs 3 to 20 letters and numbers, with no spaces.' };
  if (HAND_CODES.includes(codeKey(code))) return { problem: 'That company code is already used.' };
  const company = text(r.company, 90), contact = text(r.contact, 60);
  if (!company) return { problem: 'The company name is missing.' };
  if (!contact) return { problem: 'The contact’s name is missing.' };
  const t = r.theme && typeof r.theme === 'object' ? r.theme : {}, l = t.light || {}, d = t.dark || {};
  const theme = { light: { accent: hex(l.accent), second: hex(l.second) || hex(l.accent) }, dark: { accent: hex(d.accent), second: hex(d.second) || hex(d.accent) },
    tint: hex(t.tint), tint2: hex(t.tint2) };
  if (!theme.light.accent || !theme.dark.accent || !theme.tint || !theme.tint2) return { problem: 'The company’s colors are missing.' };
  const font = /^[A-Za-z0-9][A-Za-z0-9 ]{0,40}$/.test(String(r.font || '')) ? String(r.font).trim() : 'Roboto';
  // the font's own weights at Google Fonts, such as "Lora:wght@400;500;600;700"
  const fontCss = /^[A-Za-z0-9+]{1,50}:(?:ital,)?wght@[\d;,.]{3,60}$/.test(String(r.font_css || '')) ? String(r.font_css) : '';
  const logo = r.logo && typeof r.logo === 'object' ? r.logo : {}, w = Math.round(Number(logo.width)), h = Math.round(Number(logo.height));
  if (!(w >= 20 && w <= 6000 && h >= 20 && h <= 6000)) return { problem: 'The logo is missing.' };
  const key = String(r.key || '');
  if (!/^[0-9a-f]{32}$/.test(key)) return { problem: 'The record has no check key.' };
  const short = text(r.short, 24);
  return { slug, job: `${slug}-portal`, code, company, short, contact, admin: text(r.admin, 30) || contact.split(' ')[0], role: text(r.role, 60), office: text(r.office, 90),
    tab: `${short || 'Your'} Listing Pages`, title: `${company} Portal`, theme, font, fontCss, logo: { width: w, height: h }, key,
    made: /^\d{4}-\d\d-\d\d$/.test(String(r.made || '')) ? r.made : '', off: r.off === true };
}

/** Every saved company that can be used, and why any other can't. An address, or a company code, is only ever one company's. */
export function cleanAll(data) {
  const out = {}, problems = {}, codes = new Set();
  const list = data && typeof data === 'object' && data.portals && typeof data.portals === 'object' ? data.portals : {};
  for (const [slug, r] of Object.entries(list)) {
    const p = clean(slug, r);
    if (!p.problem && codes.has(codeKey(p.code))) p.problem = 'That company code is already used.';
    if (p.problem) { problems[slug] = p.problem; continue; }
    codes.add(codeKey(p.code));
    if (!p.off) out[slug] = p;
  }
  return { portals: out, problems };
}

// a listing card, as Land Intelligence writes it (li_portal.py card())
function listingCard(x, base) {
  if (!x || typeof x !== 'object' || !/^[\w-]{1,80}$/.test(String(x.id || ''))) return null;
  const href = String(x.href || ''), img = String(x.img || '');
  if (!/^(https:\/\/(www\.)?novakgs\.com)?\/(listings|clients)\/[\w./-]+$/.test(href)) return null;
  const c = { id: x.id, name: text(x.name, 90), href: href.replace(/^https:\/\/(www\.)?novakgs\.com/, ''), status: text(x.status, 20) || 'Live' };
  for (const k of ['agent', 'where', 'ac', 'pkg', 'flown', 'note']) { const v = text(x[k], 200); if (v) c[k] = v; }
  if (/^img\/portal\/[\w.-]+\.(jpg|webp|png)$/.test(img)) c.img = base + img;
  return c.name && c.img ? c : null;
}

const made = {};          // job -> the saved company now in use
const LATER = [];         // other files' own lists, kept in step (onPortals)
/** Calls fn(job, portal) for each company added or changed, and fn(job, null) for one taken away. */
export function onPortals(fn) { LATER.push(fn); Object.entries(made).forEach(([job, p]) => fn(job, p)); }

const wipe = (o, k) => { delete o[k]; };
function use(portals, listings) {
  for (const [job, p] of Object.entries(made)) {
    if (portals[p.slug]) continue;
    wipe(COMPANY_PORTALS, p.slug); wipe(PORTALS, p.slug); wipe(PORTAL_BY_JOB, job); wipe(AGENT_PORTALS, job); wipe(PORTAL_LISTINGS, job); wipe(made, job);
    LATER.forEach((fn) => fn(job, null));
  }
  for (const p of Object.values(portals)) {
    const entry = { job: p.job, code: p.code, company: p.company, title: p.title, admin: p.admin, contact: p.contact, color: p.theme.light.accent, made: true };
    COMPANY_PORTALS[p.slug] = entry; PORTALS[p.slug] = p.job; PORTAL_BY_JOB[p.job] = { slug: p.slug, ...entry };
    AGENT_PORTALS[p.job] = { company: p.company, admin: p.admin, code: p.code, color: p.theme.light.accent };
    PORTAL_LISTINGS[p.job] = listings[p.job] || [];
    made[p.job] = p;
    LATER.forEach((fn) => fn(p.job, p));
  }
}

let readAt = 0, failedAt = 0;
const FRESH = 60000, RETRY = 5000;
/** Reads the saved companies, at most once a minute. If a read fails, the last good copy stays in use.
 *  Each request does its own read: one waiting on another request's read would wait forever if that visitor left. */
export async function loadPortals(env) {
  const now = Date.now();
  if (now - readAt < FRESH) return true;
  if (now - failedAt < RETRY) return readAt > 0;
  try {
    const o = env.CLIENT_DATA && await env.CLIENT_DATA.get(STORE);
    const { portals, problems } = cleanAll(o ? JSON.parse(await o.text()) : {});
    Object.entries(problems).forEach(([s, why]) => console.error('company portal left out:', s, why));
    const listings = {};
    await Promise.all(Object.values(portals).map(async (p) => {
      const f = await env.CLIENT_DATA.get(`${p.job}/_portal_listings.json`);
      if (!f) return;
      try { listings[p.job] = ((await f.json()).listings || []).map((x) => listingCard(x, `${PORTAL_ROOT}${p.slug}/`)).filter(Boolean); } catch { /* unreadable: no cards, the portal still opens */ }
    }));
    use(portals, listings);
    readAt = Date.now();
    return true;
  } catch (e) {
    console.error('company portals not read', e && e.message);
    failedAt = Date.now();
    return readAt > 0;
  }
}

/** The saved company whose storage folder this is, or null. */
export const portalMade = (job) => (Object.hasOwn(made, job) ? made[job] : null);

// ------------------------------------------------------------------------------------------------ the portal's files
const MIME = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', json: 'application/json; charset=utf-8' };
async function asset(env, path) {
  const r = await env.ASSETS.fetch(new Request(`https://novakgs.com${path}`));
  if (r.status !== 200) return null;
  return { bytes: new Uint8Array(await r.arrayBuffer()), type: r.headers.get('Content-Type') || 'application/octet-stream' };
}

/** One of a portal's files, drawn from the Sample Company Portal. rest: the part after the portal's address.
 *  -> { bytes, type, problems } or null when the sample has no such file. */
export async function drawFile(env, p, base, rest, opts = {}) {
  const enc = (t) => new TextEncoder().encode(t);
  if (rest === 'index.html') {
    const a = await asset(env, MASTER);
    if (!a) return null;
    const d = drawPage(new TextDecoder().decode(a.bytes), p, base, opts);
    return { bytes: enc(d.text), type: MIME.html, problems: d.problems };
  }
  if (rest === 'manifest.json') return { bytes: enc(JSON.stringify({ site: p.title, client: p.contact, ...(p.made ? { published: p.made } : {}) })), type: MIME.json, problems: [] };
  const s = /^hub\/([\w-]+\.js)$/.exec(rest);
  if (s) {
    if (!SCRIPTS.includes(s[1])) return null;
    const a = await asset(env, MASTER_SCRIPTS + s[1]);
    if (!a) return null;
    const d = drawScript(s[1], new TextDecoder().decode(a.bytes), p, base, opts);
    return { bytes: enc(d.text), type: MIME.js, problems: d.problems };
  }
  // the sample's own pictures and PDFs. Never its logo: that is the company's (brand/)
  if (!/^(img|files)\/[\w./-]+$/.test(rest) || rest.includes('..')) return null;
  const a = await asset(env, MASTER + rest);
  return a && { ...a, problems: [] };
}

/** A file made here, answering like one read from the bucket. */
function fileLike({ bytes, type }, key, range) {
  const part = range ? bytes.subarray(range.offset, range.offset + range.length) : bytes;
  const tag = `"${bytes.length.toString(16)}-${bytes.reduce((a, b) => ((a << 5) - a + b) | 0, 7) >>> 0}"`;
  return { key, size: bytes.length, httpEtag: tag, uploaded: new Date(), httpMetadata: { contentType: type }, body: new Response(part).body,
    writeHttpMetadata(h) { h.set('Content-Type', type); }, arrayBuffer: async () => part.slice().buffer, text: async () => new TextDecoder().decode(part), json: async () => JSON.parse(new TextDecoder().decode(part)) };
}

/** The private bucket, with the saved companies' pages in it. A file that is really stored there always comes first. */
export function withPortals(env) {
  const b = env.CLIENT_DATA;
  if (!b) return b;
  const find = async (key, range, real) => {
    const i = String(key).indexOf('/'), p = i > 0 && portalMade(key.slice(0, i));
    if (!p) return real();
    const rest = key.slice(i + 1);
    const stored = await real();
    if (stored || rest.startsWith('_') || rest.includes('/_')) return stored;
    const f = await drawFile(env, p, `${PORTAL_ROOT}${p.slug}/`, rest);
    return f ? fileLike(f, key, range) : null;
  };
  return {
    get: (key, o) => find(key, o && o.range, () => b.get(key, o)),
    head: (key) => find(key, null, () => b.head(key)),
    put: (...a) => b.put(...a), delete: (...a) => b.delete(...a), list: (...a) => b.list(...a),
  };
}
