// Novak client portal: data, sign-in and company-level access (Gregg's client portal spec, Dec 17 2026).
//
// One portal for every client company at /portal/. A person signs in with their cell and a 6-digit code (the same
// way agents sign in to company portals, see _lib/agents.js); a company-specific invite link is how they join a
// company. Everything a client sees is read through a Scope (below), which is built on the server from the signed-in
// person's membership and binds company_id into every query, so one company can never read another's records by
// changing an address or a form field.
//
// Storage. Everything is new and additive: nothing here reads or changes an existing table or R2 key.
//   D1 (NOVAK_DB): tables prefixed cp_ on novakgs.com, cp_dev_ on every other address (pages.dev previews, local).
//     Cloudflare previews share the live database, so dev data stays in its own cp_dev_ tables.
//   R2 (CLIENT_DATA): deliverable files and the cookie key under _portal/ (live) or _portal_dev/ (dev). Keys that
//     start with _ are never served by the existing client pages.
// Texting: live only (novakgs.com with QUO_API_KEY and QUO_FROM set). Any other address never sends a text; the
//   code is shown on the screen, and signing in there also asks for the dev password (see devPassword below).

export const BASE = '/portal/';
export const NOVAK_TEL = '+16088200224';
const SESSION_DAYS = 30, CODE_MIN = 10, CODE_TRIES = 5, ADMIN_HOURS = 12;
export const USER_COOKIE = 'nv_portal', PENDING_COOKIE = 'nv_portal_p', ADMIN_COOKIE = 'nv_portal_admin',
  COMPANY_COOKIE = 'nv_portal_co', VIEW_COOKIE = 'nv_portal_view', DEV_COOKIE = 'nv_portal_dev';

export const ROLES = { owner: 'Company Owner', admin: 'Company Administrator', member: 'Standard User' };
// Project stages, in order: Gregg's progress monitor (Dec 17, his words: "quote reviewed, SOW agreement complete,
// flights flown, data crunching, packaging/QAQC, delivered, reviewed, company URL assigned (LIVE)"). These replace the
// spec's first list (Requested ... Delivered); "Requested" and "Under Review" live on the request instead, so an
// unapproved request is never shown as a project. key is stored; client is what the client sees.
export const STAGES = [
  { key: 'Quote Reviewed', client: 'Quote Reviewed' },
  { key: 'SOW Agreement Complete', client: 'Agreement Complete' },
  { key: 'Flights Flown', client: 'Flights Flown' },
  { key: 'Data Crunching', client: 'Processing Data' },
  { key: 'Packaging / QA-QC', client: 'Packaging & Quality Check' },
  { key: 'Delivered', client: 'Delivered' },
  { key: 'Reviewed', client: 'Reviewed' },
  { key: 'Company URL Assigned (Live)', client: 'Live' },
];
export const STATUSES = STAGES.map((s) => s.key);
export const DONE_FROM = STATUSES.indexOf('Delivered');      // Delivered and later count as completed
export const DONE = STATUSES.slice(DONE_FROM);
export const stageIndex = (s) => Math.max(0, STATUSES.indexOf(s));
export const clientStage = (s) => (STAGES.find((x) => x.key === s) || STAGES[0]).client;
const DONE_SQL = `(${DONE.map((x) => `'${x.replace(/'/g, "''")}'`).join(', ')})`;
// A client's project request. It stays a request (never shown as a project) until Novak accepts it.
export const REQUEST_STATUSES = { submitted: 'Submitted', reviewing: 'Under Review', accepted: 'Accepted', declined: 'Declined', withdrawn: 'Withdrawn' };
export const SERVICES = ['Land Intelligence Package', 'Aerial Photos', 'Aerial Video / Fly-Thru', '2D Orthomosaic Map', '3D Model',
  'Thermal / Deer Survey', 'Topography & Contours', 'Volumetrics / Stockpile Count', 'Construction Progress', 'Inspection', 'Other'];

// Deliverable formats. `handoff` lists where a file of that kind could later be sent or opened (Google Earth, onX
// Hunt and so on). Nothing acts on it yet: it's the place a later conversion or hand-off step reads from, so a
// deliverable's original file is always kept as uploaded and any converted copy would be a new version.
export const FORMATS = {
  kmz: { label: 'KMZ', mime: 'application/vnd.google-earth.kmz', group: 'GIS', handoff: ['google-earth', 'onx'] },
  kml: { label: 'KML', mime: 'application/vnd.google-earth.kml+xml', group: 'GIS', handoff: ['google-earth', 'onx'] },
  gpx: { label: 'GPX', mime: 'application/gpx+xml', group: 'GIS', handoff: ['onx', 'garmin'] },
  tif: { label: 'GeoTIFF', mime: 'image/tiff', group: 'Map', handoff: ['gis'] },
  ortho: { label: 'Orthomosaic', mime: 'image/tiff', group: 'Map', handoff: ['gis'] },
  pdf: { label: 'PDF', mime: 'application/pdf', group: 'Document', handoff: [] },
  jpg: { label: 'Photo', mime: 'image/jpeg', group: 'Photo', handoff: [] },
  png: { label: 'Photo', mime: 'image/png', group: 'Photo', handoff: [] },
  zip: { label: 'ZIP', mime: 'application/zip', group: 'Archive', handoff: [] },
  mp4: { label: 'Video', mime: 'video/mp4', group: 'Video', handoff: [] },
  mov: { label: 'Video', mime: 'video/quicktime', group: 'Video', handoff: [] },
  obj: { label: '3D Model', mime: 'model/obj', group: '3D', handoff: [] },
  glb: { label: '3D Model', mime: 'model/gltf-binary', group: '3D', handoff: [] },
  las: { label: 'Point Cloud', mime: 'application/octet-stream', group: '3D', handoff: ['gis'] },
  laz: { label: 'Point Cloud', mime: 'application/octet-stream', group: '3D', handoff: ['gis'] },
  map: { label: 'Interactive Map', mime: '', group: 'Map', handoff: [], link: true },
  other: { label: 'File', mime: 'application/octet-stream', group: 'Other', handoff: [] },
};
export const formatOf = (name) => {
  const ext = String(name || '').toLowerCase().split('.').pop();
  if (ext === 'tiff') return 'tif';
  if (ext === 'jpeg') return 'jpg';
  return FORMATS[ext] && ext !== 'map' && ext !== 'ortho' ? ext : 'other';
};

// ---------------------------------------------------------------------------------------------- small helpers
const enc = new TextEncoder();
export const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const unhex = (h) => new Uint8Array((String(h).match(/../g) || []).map((x) => parseInt(x, 16)));
export const sha = async (s) => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
export const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export function safeEqual(a, b) {
  const x = enc.encode(a || ''), y = enc.encode(b || '');
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] || 0) ^ (y[i] || 0);
  return diff === 0;
}
export function cookieOf(request, name) {
  for (const part of (request.headers.get('Cookie') || '').split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return v.join('=');
  }
  return '';
}
export const clearCookie = (name, path = BASE) => `${name}=; Path=${path}; Max-Age=0; HttpOnly; Secure; SameSite=Lax`;
export const randomToken = (n = 24) => hex(crypto.getRandomValues(new Uint8Array(n)));
export function normPhone(s) {
  let d = String(s || '').replace(/\D/g, '');
  if (d.length === 11 && d[0] === '1') d = d.slice(1);
  if (!/^[2-9]\d{2}[2-9]\d{6}$/.test(d)) return '';
  return '+1' + d;
}
export const showPhone = (p) => { const d = String(p || '').replace(/^\+1/, ''); return d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : p; };
export const id = (v) => (/^\d{1,12}$/.test(String(v || '')) ? Number(v) : 0);

// ---------------------------------------------------------------------------------------------- mode
export function portalMode(env, request) {
  const host = new URL(request.url).hostname;
  const live = host === 'novakgs.com' || host === 'www.novakgs.com';
  return {
    live, dev: !live,
    texting: live && !!(env.QUO_API_KEY && env.QUO_FROM),
    on: !!env.NOVAK_DB && !!env.CLIENT_DATA,
    P: live ? 'cp_' : 'cp_dev_',
    R: live ? '_portal/' : '_portal_dev/',
  };
}

// ---------------------------------------------------------------------------------------------- database
const ready = {};
export async function db(env, mode) {
  const d = env.NOVAK_DB, P = mode.P;
  if (!d) return null;
  if (!ready[P]) {
    const t = (sql) => d.prepare(sql);
    await d.batch([
      t(`CREATE TABLE IF NOT EXISTS ${P}companies (id INTEGER PRIMARY KEY, name TEXT NOT NULL, status TEXT DEFAULT 'active',
        notes TEXT, created INTEGER, updated INTEGER)`),
      t(`CREATE TABLE IF NOT EXISTS ${P}users (id INTEGER PRIMARY KEY, phone TEXT NOT NULL UNIQUE, first TEXT, last TEXT, email TEXT,
        status TEXT DEFAULT 'on', epoch INTEGER DEFAULT 1, created INTEGER, last_seen INTEGER, visits INTEGER DEFAULT 0)`),
      t(`CREATE TABLE IF NOT EXISTS ${P}memberships (id INTEGER PRIMARY KEY, company_id INTEGER NOT NULL, user_id INTEGER NOT NULL,
        role TEXT NOT NULL DEFAULT 'member', status TEXT DEFAULT 'on', invite_id INTEGER, created INTEGER, UNIQUE (company_id, user_id))`),
      t(`CREATE INDEX IF NOT EXISTS ${P}memberships_user ON ${P}memberships (user_id)`),
      t(`CREATE TABLE IF NOT EXISTS ${P}invites (id INTEGER PRIMARY KEY, company_id INTEGER NOT NULL, token_hash TEXT NOT NULL UNIQUE,
        role TEXT NOT NULL DEFAULT 'member', label TEXT, created INTEGER, created_by TEXT, expires INTEGER, max_uses INTEGER,
        uses INTEGER DEFAULT 0, revoked INTEGER DEFAULT 0)`),
      t(`CREATE TABLE IF NOT EXISTS ${P}codes (id INTEGER PRIMARY KEY, phone TEXT, hash TEXT, exp INTEGER, tries INTEGER DEFAULT 0,
        used INTEGER DEFAULT 0, ts INTEGER, ip TEXT)`),
      t(`CREATE INDEX IF NOT EXISTS ${P}codes_phone ON ${P}codes (phone, ts)`),
      t(`CREATE INDEX IF NOT EXISTS ${P}codes_ip ON ${P}codes (ip, ts)`),
      t(`CREATE TABLE IF NOT EXISTS ${P}fails (ip TEXT, ts INTEGER)`),
      t(`CREATE TABLE IF NOT EXISTS ${P}properties (id INTEGER PRIMARY KEY, company_id INTEGER NOT NULL, name TEXT NOT NULL,
        address TEXT, city TEXT, county TEXT, state TEXT, acres REAL, lat REAL, lon REAL, thumb_url TEXT, listing_url TEXT,
        summary TEXT, status TEXT DEFAULT 'active', created INTEGER, updated INTEGER)`),
      t(`CREATE INDEX IF NOT EXISTS ${P}properties_co ON ${P}properties (company_id)`),
      t(`CREATE TABLE IF NOT EXISTS ${P}projects (id INTEGER PRIMARY KEY, company_id INTEGER NOT NULL, property_id INTEGER,
        name TEXT NOT NULL, type TEXT, status TEXT DEFAULT 'Quote Reviewed', requested INTEGER, description TEXT, internal_notes TEXT,
        completed INTEGER, request_id INTEGER, created INTEGER, updated INTEGER)`),
      t(`CREATE INDEX IF NOT EXISTS ${P}projects_co ON ${P}projects (company_id)`),
      t(`CREATE TABLE IF NOT EXISTS ${P}project_updates (id INTEGER PRIMARY KEY, company_id INTEGER NOT NULL, project_id INTEGER NOT NULL,
        ts INTEGER, body TEXT, status TEXT, by_name TEXT)`),
      t(`CREATE TABLE IF NOT EXISTS ${P}requests (id INTEGER PRIMARY KEY, company_id INTEGER NOT NULL, user_id INTEGER, property_id INTEGER,
        new_property TEXT, services TEXT, description TEXT, instructions TEXT, status TEXT DEFAULT 'submitted', ts INTEGER,
        reviewed INTEGER, project_id INTEGER, client_note TEXT, internal_notes TEXT)`),
      t(`CREATE INDEX IF NOT EXISTS ${P}requests_co ON ${P}requests (company_id)`),
      t(`CREATE TABLE IF NOT EXISTS ${P}deliverables (id INTEGER PRIMARY KEY, company_id INTEGER NOT NULL, project_id INTEGER,
        property_id INTEGER, name TEXT NOT NULL, description TEXT, file_type TEXT, r2_key TEXT, size INTEGER, original_name TEXT,
        content_type TEXT, version INTEGER DEFAULT 1, replaces_id INTEGER, viewer_url TEXT, published INTEGER DEFAULT 0,
        uploaded INTEGER, published_ts INTEGER, uploaded_by TEXT)`),
      t(`CREATE INDEX IF NOT EXISTS ${P}deliverables_co ON ${P}deliverables (company_id)`),
      t(`CREATE TABLE IF NOT EXISTS ${P}activity (id INTEGER PRIMARY KEY, company_id INTEGER NOT NULL, ts INTEGER, kind TEXT, text TEXT,
        href TEXT)`),
      t(`CREATE INDEX IF NOT EXISTS ${P}activity_co ON ${P}activity (company_id, ts)`),
      t(`CREATE TABLE IF NOT EXISTS ${P}log (id INTEGER PRIMARY KEY, ts INTEGER, company_id INTEGER, who TEXT, what TEXT)`),
      // the Novak app (Dec 18): Face ID / fingerprint sign-in, the same way as the agent portal (_lib/passkeys.js)
      t(`CREATE TABLE IF NOT EXISTS ${P}passkeys (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, cred TEXT NOT NULL UNIQUE, spki TEXT,
        alg INTEGER, count INTEGER DEFAULT 0, device TEXT, created INTEGER, last_used INTEGER)`),
      t(`CREATE INDEX IF NOT EXISTS ${P}passkeys_user ON ${P}passkeys (user_id)`),
      t(`CREATE TABLE IF NOT EXISTS ${P}pkused (sig TEXT PRIMARY KEY, exp INTEGER)`),
      // listings a company can open and share in the app (Dec 18): for realtors and companies with or without a full portal
      t(`CREATE TABLE IF NOT EXISTS ${P}listings (id INTEGER PRIMARY KEY, company_id INTEGER NOT NULL, name TEXT NOT NULL, place TEXT,
        acres TEXT, status TEXT DEFAULT 'Active', url TEXT, thumb_url TEXT, note TEXT, agent TEXT, lat REAL, lon REAL,
        hidden INTEGER DEFAULT 0, created INTEGER, updated INTEGER)`),
      t(`CREATE INDEX IF NOT EXISTS ${P}listings_co ON ${P}listings (company_id)`),
    ]);
    // the app's project request is the Step 1 Land Package form: its fields are kept whole here (added Dec 18)
    try { await d.prepare(`ALTER TABLE ${P}requests ADD COLUMN details TEXT`).run(); } catch {}
    ready[P] = true;
  }
  return d;
}
const one = async (stmt) => (await stmt.first()) || null;
const all = async (stmt) => (await stmt.all()).results || [];

// Novak's change log (admin only) and the client-visible activity feed are separate on purpose: the feed only ever
// gets lines written for the client.
export async function audit(d, mode, companyId, who, what) {
  await d.prepare(`INSERT INTO ${mode.P}log (ts, company_id, who, what) VALUES (?, ?, ?, ?)`).bind(Date.now(), companyId || null, who, what).run();
}
export async function activity(d, mode, companyId, kind, text, href = '') {
  await d.prepare(`INSERT INTO ${mode.P}activity (company_id, ts, kind, text, href) VALUES (?, ?, ?, ?, ?)`).bind(companyId, Date.now(), kind, text, href).run();
}

// ---------------------------------------------------------------------------------------------- the company scope
// The only way client pages read data. companyId comes from a verified membership (or, for Novak's "view as
// company", from a signed admin cookie), never from the address or a form. Client reads list their columns: a
// project's internal_notes and a request's internal_notes are never selected here.
const PROJECT_COLS = 'p.id, p.company_id, p.property_id, p.name, p.type, p.status, p.requested, p.description, p.completed, p.created, p.updated';
const DELIV_COLS = 'd.id, d.company_id, d.project_id, d.property_id, d.name, d.description, d.file_type, d.size, d.original_name, d.version, d.replaces_id, d.viewer_url, d.uploaded, d.published_ts';
const REQUEST_COLS = 'r.id, r.company_id, r.user_id, r.property_id, r.new_property, r.services, r.description, r.instructions, r.status, r.ts, r.reviewed, r.project_id, r.client_note, r.details';
export class Scope {
  constructor(d, mode, companyId) {
    if (!(companyId > 0)) throw new Error('scope without a company');
    this.d = d; this.P = mode.P; this.co = companyId;
  }
  company() { return one(this.d.prepare(`SELECT id, name, status FROM ${this.P}companies WHERE id = ?`).bind(this.co)); }
  properties() {
    return all(this.d.prepare(`SELECT pr.*, (SELECT COUNT(*) FROM ${this.P}projects p WHERE p.property_id = pr.id AND p.company_id = pr.company_id) AS n_projects,
      (SELECT p.status FROM ${this.P}projects p WHERE p.property_id = pr.id AND p.company_id = pr.company_id ORDER BY COALESCE(p.updated, p.created) DESC LIMIT 1) AS last_status,
      (SELECT MAX(COALESCE(p.updated, p.created)) FROM ${this.P}projects p WHERE p.property_id = pr.id AND p.company_id = pr.company_id) AS last_update
      FROM ${this.P}properties pr WHERE pr.company_id = ? AND pr.status != 'archived' ORDER BY pr.name COLLATE NOCASE`).bind(this.co));
  }
  property(pid) { return one(this.d.prepare(`SELECT * FROM ${this.P}properties WHERE id = ? AND company_id = ? AND status != 'archived'`).bind(id(pid), this.co)); }
  projects({ property, active } = {}) {
    let sql = `SELECT ${PROJECT_COLS}, pr.name AS property_name FROM ${this.P}projects p LEFT JOIN ${this.P}properties pr ON pr.id = p.property_id AND pr.company_id = p.company_id
      WHERE p.company_id = ?`;
    const args = [this.co];
    if (property) { sql += ' AND p.property_id = ?'; args.push(id(property)); }
    if (active === true) sql += ` AND p.status NOT IN ${DONE_SQL}`;
    if (active === false) sql += ` AND p.status IN ${DONE_SQL}`;
    return all(this.d.prepare(sql + ' ORDER BY COALESCE(p.updated, p.created) DESC').bind(...args));
  }
  project(pid) {
    return one(this.d.prepare(`SELECT ${PROJECT_COLS}, pr.name AS property_name FROM ${this.P}projects p LEFT JOIN ${this.P}properties pr
      ON pr.id = p.property_id AND pr.company_id = p.company_id WHERE p.id = ? AND p.company_id = ?`).bind(id(pid), this.co));
  }
  updates(pid) {
    return all(this.d.prepare(`SELECT id, ts, body, status, by_name FROM ${this.P}project_updates WHERE project_id = ? AND company_id = ? ORDER BY ts DESC`).bind(id(pid), this.co));
  }
  // clients only ever see published deliverables
  deliverables({ project, property, limit } = {}) {
    let sql = `SELECT ${DELIV_COLS}, p.name AS project_name, pr.name AS property_name FROM ${this.P}deliverables d
      LEFT JOIN ${this.P}projects p ON p.id = d.project_id AND p.company_id = d.company_id
      LEFT JOIN ${this.P}properties pr ON pr.id = d.property_id AND pr.company_id = d.company_id
      WHERE d.company_id = ? AND d.published = 1`;
    const args = [this.co];
    if (project) { sql += ' AND d.project_id = ?'; args.push(id(project)); }
    if (property) { sql += ' AND d.property_id = ?'; args.push(id(property)); }
    sql += ' ORDER BY COALESCE(d.published_ts, d.uploaded) DESC';
    if (limit) sql += ` LIMIT ${Number(limit) | 0}`;
    return all(this.d.prepare(sql).bind(...args));
  }
  deliverableFile(did) {
    return one(this.d.prepare(`SELECT id, name, r2_key, original_name, content_type, file_type, size FROM ${this.P}deliverables
      WHERE id = ? AND company_id = ? AND published = 1`).bind(id(did), this.co));
  }
  requests() {
    return all(this.d.prepare(`SELECT ${REQUEST_COLS}, pr.name AS property_name, u.first, u.last FROM ${this.P}requests r
      LEFT JOIN ${this.P}properties pr ON pr.id = r.property_id AND pr.company_id = r.company_id
      LEFT JOIN ${this.P}users u ON u.id = r.user_id WHERE r.company_id = ? ORDER BY r.ts DESC`).bind(this.co));
  }
  request(rid) {
    return one(this.d.prepare(`SELECT ${REQUEST_COLS}, pr.name AS property_name FROM ${this.P}requests r
      LEFT JOIN ${this.P}properties pr ON pr.id = r.property_id AND pr.company_id = r.company_id WHERE r.id = ? AND r.company_id = ?`).bind(id(rid), this.co));
  }
  // listings the company can open and share: never hidden ones
  listings() {
    return all(this.d.prepare(`SELECT id, name, place, acres, status, url, thumb_url, note, agent, lat, lon, updated, created FROM ${this.P}listings
      WHERE company_id = ? AND hidden = 0 ORDER BY status = 'Sold', COALESCE(updated, created) DESC`).bind(this.co));
  }
  listing(lid) {
    return one(this.d.prepare(`SELECT id, name, place, acres, status, url, thumb_url, note, agent, lat, lon, updated, created FROM ${this.P}listings
      WHERE id = ? AND company_id = ? AND hidden = 0`).bind(id(lid), this.co));
  }
  activity(n = 12) {
    return all(this.d.prepare(`SELECT ts, kind, text, href FROM ${this.P}activity WHERE company_id = ? ORDER BY ts DESC LIMIT ?`).bind(this.co, n));
  }
  members() {
    return all(this.d.prepare(`SELECT m.id AS mid, m.role, m.status, m.created, u.id, u.first, u.last, u.phone, u.email, u.last_seen
      FROM ${this.P}memberships m JOIN ${this.P}users u ON u.id = m.user_id WHERE m.company_id = ? ORDER BY m.role = 'owner' DESC, u.first COLLATE NOCASE`).bind(this.co));
  }
  invites() {
    return all(this.d.prepare(`SELECT id, role, label, created, created_by, expires, max_uses, uses, revoked FROM ${this.P}invites
      WHERE company_id = ? ORDER BY created DESC`).bind(this.co));
  }
  async counts() {
    const [a, c, r, dl] = await this.d.batch([
      this.d.prepare(`SELECT COUNT(*) AS n FROM ${this.P}projects WHERE company_id = ? AND status NOT IN ${DONE_SQL}`).bind(this.co),
      this.d.prepare(`SELECT COUNT(*) AS n FROM ${this.P}projects WHERE company_id = ? AND status IN ${DONE_SQL}`).bind(this.co),
      this.d.prepare(`SELECT COUNT(*) AS n FROM ${this.P}requests WHERE company_id = ? AND status IN ('submitted', 'reviewing')`).bind(this.co),
      this.d.prepare(`SELECT COUNT(*) AS n FROM ${this.P}deliverables WHERE company_id = ? AND published = 1 AND COALESCE(published_ts, uploaded) > ?`).bind(this.co, Date.now() - 30 * 86400e3),
    ]);
    const n = (x) => (x.results && x.results[0] && x.results[0].n) || 0;
    return { active: n(a), completed: n(c), open: n(r), recent: n(dl) };
  }
}

// ---------------------------------------------------------------------------------------------- signing
const keys = {};
async function secret(env, mode) {
  const k = `${mode.R}_key.json`;
  if (keys[k]) return keys[k];
  const o = await env.CLIENT_DATA.get(k);
  if (o) { try { const j = await o.json(); if (/^[0-9a-f]{64}$/.test(j.k)) return (keys[k] = j.k); } catch {} }
  const fresh = randomToken(32);
  await env.CLIENT_DATA.put(k, JSON.stringify({ k: fresh, made: new Date().toISOString() }), { httpMetadata: { contentType: 'application/json' } });
  return (keys[k] = fresh);
}
export async function sign(env, mode, msg) {
  const key = await crypto.subtle.importKey('raw', enc.encode(await secret(env, mode)), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, enc.encode(`portal|${mode.P}|${msg}`)));
}
// path: /portal/ for the web pages, /app/ for the Novak app (functions/app/api), so each sends its cookies only to itself
const cookie = (name, value, maxAge, path = BASE) => `${name}=${value}; Path=${path}; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Lax`;
export async function signedCookie(env, mode, name, payload, maxAge, path = BASE) {
  return cookie(name, `${payload}.${await sign(env, mode, name + ':' + payload)}`, maxAge, path);
}
export async function readSigned(request, env, mode, name) {
  const raw = cookieOf(request, name);
  const i = raw.lastIndexOf('.');
  if (i < 1) return '';
  const payload = raw.slice(0, i), sig = raw.slice(i + 1);
  return safeEqual(sig, await sign(env, mode, name + ':' + payload)) ? payload : '';
}

// A signed-in person. Re-read on every page load, so a person or membership that was turned off is out at once,
// and signing out everywhere (epoch) ends old cookies.
export async function userSession(request, env, mode, d) {
  const v = await readSigned(request, env, mode, USER_COOKIE);
  const [uid, epoch, exp] = v.split('.');
  if (!uid || !(Number(exp) > Date.now() / 1000)) return null;
  const u = await one(d.prepare(`SELECT * FROM ${mode.P}users WHERE id = ?`).bind(id(uid)));
  if (!u || u.status !== 'on' || String(u.epoch) !== epoch) return null;
  const memberships = await all(d.prepare(`SELECT m.company_id, m.role, c.name FROM ${mode.P}memberships m JOIN ${mode.P}companies c ON c.id = m.company_id
    WHERE m.user_id = ? AND m.status = 'on' AND c.status = 'active' ORDER BY c.name COLLATE NOCASE`).bind(u.id));
  return { ...u, memberships };
}
export async function userCookie(env, mode, u, path = BASE) {
  const exp = Math.floor(Date.now() / 1000) + SESSION_DAYS * 86400;
  return signedCookie(env, mode, USER_COOKIE, `${u.id}.${u.epoch}.${exp}`, SESSION_DAYS * 86400, path);
}
// which company a person with more than one is looking at: a signed choice, checked again against their memberships
export async function chosenCompany(request, env, mode, user) {
  const ms = user.memberships || [];
  if (!ms.length) return null;
  const pick = Number(await readSigned(request, env, mode, COMPANY_COOKIE)) || 0;
  return ms.find((m) => m.company_id === pick) || (ms.length === 1 ? ms[0] : null);
}

// Novak admin. Live: ADMIN_PASSWORD (the same password as the client admin pages), with the existing lockout rule
// (10 wrong tries in 15 minutes per connection). Dev: the dev password (below). The cookie lasts 12 hours.
export async function adminSession(request, env, mode) {
  const v = await readSigned(request, env, mode, ADMIN_COOKIE);
  return !!v && Number(v) > Date.now() / 1000;
}
export async function adminCookie(env, mode) {
  const exp = Math.floor(Date.now() / 1000) + ADMIN_HOURS * 3600;
  return signedCookie(env, mode, ADMIN_COOKIE, String(exp), ADMIN_HOURS * 3600);
}
export async function lockedOut(d, mode, ip) {
  const r = await d.prepare(`SELECT COUNT(*) AS n FROM ${mode.P}fails WHERE ip = ? AND ts > ?`).bind(ip, Date.now() - 15 * 60e3).first();
  return ((r && r.n) || 0) >= 10;
}
export async function noteFail(d, mode, ip) {
  await d.batch([d.prepare(`INSERT INTO ${mode.P}fails (ip, ts) VALUES (?, ?)`).bind(ip, Date.now()),
    d.prepare(`DELETE FROM ${mode.P}fails WHERE ts < ?`).bind(Date.now() - 86400e3)]);
}
async function pbkdf2(password, saltHex, iterations) {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: unhex(saltHex), iterations }, key, 256));
}
// Live: the admin password. Dev (previews and local): PORTAL_DEV_PASSWORD if it's set, else ADMIN_PASSWORD if the
// preview has it, else the shared password of Travis Hamele's company portal (the same fallback the agent sign-in
// test copy uses), read from its existing password record without changing it.
export async function checkAdminPassword(env, mode, given) {
  given = String(given || '');
  if (!given) return false;
  if (mode.live) return !!env.ADMIN_PASSWORD && safeEqual(given, env.ADMIN_PASSWORD);
  return checkDevPassword(env, given);
}
export async function checkDevPassword(env, given) {
  if (env.PORTAL_DEV_PASSWORD) return safeEqual(given, env.PORTAL_DEV_PASSWORD);
  if (env.ADMIN_PASSWORD) return safeEqual(given, env.ADMIN_PASSWORD);
  try {
    const o = await env.CLIENT_DATA.get('hamele-26-244/_access.json');
    const a = o ? await o.json() : null;
    return !!(a && a.hash && a.salt) && safeEqual(await pbkdf2(given, a.salt, a.iter || 100000), a.hash);
  } catch { return false; }
}
export const devPasswordHint = (env) => (env.PORTAL_DEV_PASSWORD ? 'the portal dev password' : env.ADMIN_PASSWORD ? 'the admin password'
  : 'the password of Travis Hamele&rsquo;s company portal');

// ---------------------------------------------------------------------------------------------- codes
const QUO_LINES = { '+16088200224': 'PN9xantPKv' };
const quoFrom = (env) => {
  const v = String(env.QUO_FROM || '').trim();
  if (v.startsWith('PN')) return v;
  const dg = v.replace(/\D/g, '');
  return QUO_LINES['+' + (dg.length === 10 ? '1' + dg : dg)] || v;
};
async function sendText(env, phone, code) {
  const r = await fetch('https://api.quo.com/messages', {
    method: 'POST',
    headers: { Authorization: env.QUO_API_KEY, 'Quo-Api-Version': '2026-03-30', 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: quoFrom(env), to: [phone],
      content: `Novak Geospatial Solutions: your client portal code is ${code}. It expires in ${CODE_MIN} minutes. If you didn't ask for it, ignore this text.` }),
  });
  if (!r.ok) throw new Error(`Quo ${r.status}: ${(await r.text()).slice(0, 200)}`);
}
// Makes and (live only) texts a code. Same limits as agent sign-in: 3 per number per 15 minutes, 10 a day, 10 per
// connection an hour. Returns { ok, code (dev only), error }.
export async function issueCode(env, mode, d, phone, ip) {
  const now = Date.now();
  const [byPhone, byDay, byIp] = (await d.batch([
    d.prepare(`SELECT COUNT(*) AS n FROM ${mode.P}codes WHERE phone = ? AND ts > ?`).bind(phone, now - 15 * 60e3),
    d.prepare(`SELECT COUNT(*) AS n FROM ${mode.P}codes WHERE phone = ? AND ts > ?`).bind(phone, now - 86400e3),
    d.prepare(`SELECT COUNT(*) AS n FROM ${mode.P}codes WHERE ip = ? AND ts > ?`).bind(ip, now - 3600e3),
  ])).map((r) => (r.results && r.results[0] && r.results[0].n) || 0);
  if (byPhone >= 3 || byDay >= 10 || byIp >= 10) return { error: 'Too many codes were sent. Please wait 15 minutes and try again.', status: 429 };
  if (mode.live && !mode.texting) return { error: 'Texted sign-in codes aren&rsquo;t turned on yet. Please call (608) 820-0224.', status: 503 };
  const code = String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000));
  await d.prepare(`INSERT INTO ${mode.P}codes (phone, hash, exp, ts, ip) VALUES (?, ?, ?, ?, ?)`)
    .bind(phone, await sha(`portal|${phone}|${code}`), now + CODE_MIN * 60e3, now, ip).run();
  if (mode.texting) {
    try { await sendText(env, phone, code); } catch (e) {
      console.error('portal code text failed:', String(e && e.message || e));
      return { error: 'We couldn&rsquo;t send the text just now. Please try again in a minute, or call (608) 820-0224.', status: 502 };
    }
    return { ok: true };
  }
  return { ok: true, code };   // dev: shown on screen, never texted
}
export async function checkCode(mode, d, phone, given) {
  const now = Date.now();
  const row = await one(d.prepare(`SELECT * FROM ${mode.P}codes WHERE phone = ? AND used = 0 AND exp > ? ORDER BY ts DESC LIMIT 1`).bind(phone, now));
  if (!row) return { error: 'That code expired. Send a new one below.', status: 401 };
  if (row.tries >= CODE_TRIES) return { error: 'Too many tries. Send a new code below.', status: 429 };
  if (!given || !safeEqual(await sha(`portal|${phone}|${given}`), row.hash)) {
    await d.prepare(`UPDATE ${mode.P}codes SET tries = tries + 1 WHERE id = ?`).bind(row.id).run();
    return { error: `That code didn&rsquo;t match. ${Math.max(0, CODE_TRIES - row.tries - 1)} tries left.`, status: 401 };
  }
  await d.prepare(`UPDATE ${mode.P}codes SET used = 1 WHERE phone = ?`).bind(phone).run();
  return { ok: true };
}

// ---------------------------------------------------------------------------------------------- invites
// The link holds a random token; only its hash is stored. The company and role come from the stored invite, so
// changing anything in the link can only make it not match. Links can expire, have a use limit and be revoked.
export async function findInvite(d, mode, token) {
  if (!/^[0-9a-f]{40,64}$/.test(String(token || ''))) return null;
  const inv = await one(d.prepare(`SELECT i.*, c.name AS company_name, c.status AS company_status FROM ${mode.P}invites i
    JOIN ${mode.P}companies c ON c.id = i.company_id WHERE i.token_hash = ?`).bind(await sha('invite|' + token)));
  if (!inv) return null;
  const why = inv.revoked ? 'revoked' : inv.company_status !== 'active' ? 'closed'
    : inv.expires && inv.expires < Date.now() ? 'expired' : inv.max_uses && inv.uses >= inv.max_uses ? 'used' : '';
  return { ...inv, usable: !why, why };
}
export async function makeInvite(d, mode, companyId, { role = 'member', label = '', days = 14, maxUses = 0, by = '' }) {
  const token = randomToken(24);
  await d.prepare(`INSERT INTO ${mode.P}invites (company_id, token_hash, role, label, created, created_by, expires, max_uses)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).bind(companyId, await sha('invite|' + token), ROLES[role] ? role : 'member', label.slice(0, 80),
    Date.now(), by, days > 0 ? Date.now() + days * 86400e3 : null, maxUses > 0 ? maxUses : null).run();
  return token;
}
// Uses one seat of an invite, only if it's still usable (checked again in the same statement).
export async function useInvite(d, mode, inviteId) {
  const r = await d.prepare(`UPDATE ${mode.P}invites SET uses = uses + 1 WHERE id = ? AND revoked = 0
    AND (expires IS NULL OR expires > ?) AND (max_uses IS NULL OR uses < max_uses)`).bind(inviteId, Date.now()).run();
  return !!(r.meta && r.meta.changes);
}
