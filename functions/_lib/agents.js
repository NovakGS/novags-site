// Agent sign-in for company portals (Gregg, Dec 16 2026).
// Each agent at a partner company (first: Travis Hamele's agency, portal /client-portals/uchp-ucmlp/) gets their own
// login. They sign up and sign in with their cell phone and a 6-digit code texted from the Novak Quo line; no password.
// Gregg's choices: open link (anyone with the portal link who verifies a cell gets in, no approval step); a new agent
// sees all of the company's listings until someone unticks them; agency admins (like Travis) pick their own agents'
// listings and turn agents off or on; only Gregg makes someone an agency admin. The portal's shared password keeps
// working as before, and an agent stays signed in for 30 days.
//
// Texting: Quo's API (POST https://api.quo.com/messages, Authorization: <key>, Quo-Api-Version: 2026-03-30), using
// two Cloudflare secrets: QUO_API_KEY and QUO_FROM (the Quo line's id, PN..., or its number, mapped below in QUO_LINES).
// Until both are set on the live site, phone sign-in stays off there and the portal shows only the password box.
//
// Test copy (any address other than novakgs.com, such as a pages.dev preview): no text is ever sent. The code shows on
// the screen instead, the sign-up form also asks for the portal's shared password (so a stranger who finds the
// preview address can't get in), agents are kept in separate test tables (pa_test_*), their visits are not added to
// the live activity log, orders go to R2 only, and the sign-up form can make you an agency admin so the Team page
// can be tried without the admin password (the preview has none).
//
// Data (D1, the NOVAK_DB database): pa_agents (one row per agent per portal: name, cell, role, on/off, listings),
// pa_codes (hashed sign-in codes, 10 minutes, 5 tries), pa_log (who changed what). The cookie is signed with a
// random key kept in R2 at <job>/_agents_key.json (never served: paths starting with _ are blocked).
// Test addresses (Cloudflare previews) share the same NOVAK_DB database (Gregg linked it for Preview, Dec 16), so the
// test copy keeps its agents in separate pa_test_ tables and writes nothing to R2.
//
// Face ID / fingerprint (Gregg, Dec 17 2026): after a texted code, an agent can set up a passkey and use it instead of a
// code from then on. The code always stays as the way in for a new or lost phone. Tables: pa_passkeys (public keys, one
// row per agent per device) and pa_pkused (challenges already used, so a sign-in can't be replayed). Turning an agent
// off also deletes their passkeys. The checks are in functions/_lib/passkeys.js.
import { b64u, unb64u, readClientData, checkNewKey, checkSignature, deviceName } from './passkeys.js';
import { COMPANY_PORTALS } from './company-portals.js';
import { STAGES, stageOf, kindOf, readStage } from './stages.js';
import { PIN_TRIES, PIN_MAX, newPin, devOf, hashPin, pinProblem, pinCookie, clearPinCookie, readPinCookie, pinLoginBox, pinSection, sameText } from './pins.js';

// Listing cards each portal shows under UC Listing Pages, by job. Moved here from client-order/order-hub.js so that
// a listing an agent can't see is never sent to their browser.
export const PORTAL_LISTINGS = {
  'hamele-26-244': [
    { id: 'peaceful-waters', name: 'Peaceful Waters', agent: 'Travis Hamele', where: 'Town of Caledonia, Columbia County',
      pkg: '‘Experience’ the Land Package', ac: 'About 376 acres, 11 tax parcels',
      flown: 'Mapped December 3, 2026; thermal and deer count December 7, 2026', status: 'Live',
      note: 'Aerial photos and video added once they&rsquo;re shot', href: '/listings/UCHP/peaceful-waters/',
      img: '/client-order/listing-thermal.webp' },
  ],
  // EXIT Professional Real Estate (Gregg, Dec 21: "it should show the york listing, not peaceful waters")
  'exit-portal': [
    { id: 'town-of-york', name: 'Town of York', agent: 'Lexie Benson', where: 'Town of York, Green County',
      ac: 'About 22.7 acres, 1 tax parcel', status: 'Live', href: '/listings/EXIT/town-of-york-23ac/',
      img: '/client-portals/exit/img/listing-york.jpg' },
  ],
};
// In-progress quotes and projects, shown in the left pane of the portal's listings tab while the live listings stay on
// the right (Gregg, Dec 20). Since Dec 21 a quote gets its card by itself when its SOW is made (sowCards below), so these
// hand-written entries are only for a card that has no made SOW. To add one, add an entry here; when its Land Package is delivered, take it out and add the
// listing to PORTAL_LISTINGS above.
//   kind/status: the two labels on the card (kind: 'Quote' or 'Project')
//   order: words to find the quote request sent from this portal's Step 1 form (R2 _orders/<job>/, newest match wins);
//          the card then shows that request's package, acres and estimate
//   quote: optional, set by Gregg: { lines: [[label, value]], total, totalLabel, note } replaces what the request shows
//   discountPct + discountLabel: optional, applied to the request's estimate to show the client's price
//   shape: the property's outline as [lon, lat] rings, drawn as a small map on the card
// Only Gregg, the portal's shared password and agency admins see these; other agents see only the made-SOW cards of
// quotes they sent themselves (portalProjects below, Gregg, Dec 22).
export const PORTAL_PROJECTS = {
  // Tamarack 305's hand-written card came out Dec 22 (Gregg: "update this to the new quote"): its made SOW now shows
  // instead, with the SOW's price and its PDF.
  'hamele-26-244': [],
  // Gregg, Dec 22: "put a sample 'in progress & quotes' entry up... clearly mark it 'sample' and re-label it. include the
  // SOW/Quote download". Made-up property and contact only (no client's data); shaped like a card Make SOW saves, priced
  // from portal_pricing.json for 120 acres with EXIT's 15% Founding Partner discount. Its PDF was made with
  // client-order/sow/sow-pdf.js from the same made-up data and is stamped SAMPLE on every page. Take it out when he says.
  'exit-portal': [
    { id: 'sample-quote', name: 'Sample Property', kind: 'Quote', status: 'Awaiting Your Review', stage: 'Quote Received - Pending Signature', stageAt: '2026-12-22T18:00:00Z', sample: true,
      where: 'Town of Sample, Sample County', ac: 'About 120 acres, 2 tax parcels',
      pdf: '/client-order/sample-quote/Sample-Land-Access-Consent-and-SOW-Quote.pdf',
      shape: [[[-90.2, 43.6], [-90.1875, 43.6], [-90.1875, 43.6091], [-90.19438, 43.6091], [-90.2, 43.60637], [-90.2, 43.6]],
        [[-90.1875, 43.6], [-90.17625, 43.6], [-90.17625, 43.6091], [-90.1875, 43.6091], [-90.1875, 43.6]]],
      quote: { lines: [['Package', '‘Experience’ the Land Package: Recreation & Complete Land'], ['Total acres', '120'],
        ['Address / location', '1234 Sample Road'], ['Parcel numbers', 'SAMPLE-0001, SAMPLE-0002'], ['Mileage', 'Included']],
        estimate: '$1,819', estimateLabel: 'Total Before Discounts', discount: { label: 'Founding Partner (15%)', amount: '−$273' },
        total: '$1,546', totalLabel: 'Quoted Price', note: 'Quote Q-SAMPLE.' } },
  ],
};
// the quote and project cards this visitor may see: Gregg (no agent), the shared password (no agent), agency admins
export const seesProjects = (agent) => !(agent && !agent.quick && agent.role !== 'admin');
export function projectsFor(job, agent) {
  return seesProjects(agent) ? PORTAL_PROJECTS[job] || [] : [];
}
const ORDER_SHOW = ['Package', 'Add-on', 'Options', 'Total acres', 'Address / location', 'Parcel number', 'Listing status', 'Target listing date'];
const money = (n) => '$' + n.toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
const atTime = (at) => new Date(at).toLocaleString('en-US', { timeZone: 'America/Chicago', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const readJson = async (bucket, key) => { const o = await bucket.get(key); return o ? o.json().catch(() => null) : null; };
async function keysUnder(bucket, prefix) {
  const out = []; let cursor;
  do { const l = await bucket.list({ prefix, limit: 1000, cursor }); (l.objects || []).forEach((o) => out.push(o.key)); cursor = l.truncated ? l.cursor : undefined; } while (cursor);
  return out;
}
const refOf = (key) => String(key).split('/').pop().replace(/\.json$/, '');
// the request a hand-written card above reads its quote from: the newest of this portal's requests whose details mention
// the card's words (records: newest first, each { ref, rec }). The requester's name is never shown on the card; it is only
// one more place the words can appear. functions/_lib/sow.js uses the same rule to mark these requests on the admin pages.
export function cardRequest(p, records) {
  if (!p.order || p.quote) return null;
  const words = String(p.order).toLowerCase();
  return records.find(({ rec: r }) => [r.order.address, r.order.parcel, r.order.notes, r.order.company, r.order.landowner, r.order.accessNotes, r.order.name]
    .map((x) => String(x || '').toLowerCase()).join(' ').includes(words)) || null;
}
// what a quote request says, as a card's quote: its package, acres and so on, and the estimate the client saw
function requestQuote(hit) {
  const lines = (Array.isArray(hit.lines) ? hit.lines : []).filter((x) => Array.isArray(x) && ORDER_SHOW.includes(x[0]))
    .map(([k, v]) => {   // "Experience (Recreation & Complete Land)" reads as ‘Experience’ the Land Package: Recreation & Complete Land
      const m = k === 'Package' && /^([^()]+?)\s*\(([^)]+)\)(.*)$/.exec(String(v));
      return [k, m ? `‘${m[1]}’ the Land Package: ${m[2]}${m[3]}` : v];
    });
  const est = Number(String((hit.order || {}).estimate || '').replace(/[^0-9.]/g, ''));
  return { from: 'request', at: hit.at, lines, estimate: est > 0 ? money(est) : '' };
}
// Fills each hand-written card's quote from its request (R2 _orders/<job>/). isAdmin: Gregg's view also gets a line saying
// which request was used, or that none was found. used: the refs of the requests used, so a made SOW isn't shown twice.
function handCards(list, records, isAdmin, used) {
  return list.map((p) => {
    const card = { id: p.id, name: p.name, kind: p.kind, status: p.status, where: p.where, ac: p.ac, shape: p.shape || null };
    if (STAGES.includes(p.stage)) { card.stage = p.stage; card.stageAt = p.stageAt || ''; }   // the stage badge (functions/_lib/stages.js)
    if (p.sample) card.sample = true;   // marked Sample on the card
    if (p.pdf) card.pdf = p.pdf;        // a public PDF (only for a sample; a real quote's PDF goes through _quote/)
    if (p.sample && isAdmin) card.adminNote = 'Sample card with a made-up property, set in functions/_lib/agents.js. It isn’t from a quote request.';
    if (p.quote) { card.quote = { ...p.quote, from: 'gregg' }; return card; }
    if (!p.order) return card;
    const found = cardRequest(p, records);
    if (!found) { if (isAdmin) card.adminNote = `No quote request from this portal mentions “${p.order}” yet.`; return card; }
    used.add(found.ref);
    const hit = found.rec, o = hit.order;
    const q = requestQuote(hit), est = Number(String(o.estimate || '').replace(/[^0-9.]/g, ''));
    if (est > 0 && p.discountPct > 0) {
      const off = Math.round(est * p.discountPct) / 100;
      q.discount = { label: p.discountLabel || `Discount (${p.discountPct}%)`, amount: '−' + money(off) };
      q.total = money(Math.round((est - off) * 100) / 100);
      q.totalLabel = 'Quoted Price';   // Gregg, Dec 20: "update to say 'quoted price'"; Dec 22: "Live, with Quoted Price"
    }
    card.quote = q;
    if (isAdmin) card.adminNote = `From your quote request sent ${atTime(hit.at)}${hit.admin ? ' as admin' : ''}.`;
    return card;
  });
}
// Quotes whose SOW was made (Gregg, Dec 21: "can we build it in that it then goes directly into the 'in progress' listings
// (left pane) on it's company portal?"). Make SOW on the admin review page (functions/_lib/sow.js) saves the card with the
// review, in R2 _sow/<job>/<request>.json as `card`, worked out in the browser from the same prices as the PDF. Every
// company portal then shows one card for each of its requests with a made SOW, newest first, after the hand-written ones.
// Save Without Making doesn't add a card or change one. Making the SOW again replaces the card. Deleting the request
// (which removes its review too) takes the card off. A request that already fills a hand-written card is left to that card.
export const isSowCard = (s) => !!(s && s.made && s.card && typeof s.card === 'object' && s.card.name);
// The SOW's PDF (Gregg, Dec 22: "when it creates the SOW, just have a link to it populate on the quotes panel"). Make SOW
// keeps it here, next to its review; making the SOW again replaces it. Paths starting with _ are never served as portal
// files: the card's View the Quote PDF link opens it through <portal>/_quote/<request> (functions/clients/[[path]].js),
// only for a visitor who may see the card.
export const sowPdfKey = (job, ref) => `_sowpdf/${job}/${ref}.pdf`;
async function sowCards(bucket, job, records, isAdmin, used, base, sign = null) {
  const recOf = new Map(records.map((x) => [x.ref, x.rec]));
  const have = new Set(records.map((x) => x.ref));
  const reviews = (await Promise.all((await keysUnder(bucket, `_sow/${job}/`)).map(async (k) => ({ ref: refOf(k), s: await readJson(bucket, k) }))))
    .filter((x) => have.has(x.ref) && !used.has(x.ref) && isSowCard(x.s)).sort((a, b) => String(b.s.made).localeCompare(String(a.s.made)));
  return Promise.all(reviews.map(async ({ ref, s }) => {
    const c = s.card;
    const card = { id: 'sow-' + ref.slice(-12).replace(/[^\w-]/g, ''), name: c.name, kind: 'Quote', status: 'Awaiting Your Review',
      where: c.where || '', ac: c.ac || '', shape: Array.isArray(c.shape) && c.shape.length ? c.shape : null, quote: { ...(c.quote || {}), from: 'sow' } };
    if (card.quote.totalLabel === 'Your Price') card.quote.totalLabel = 'Quoted Price';   // cards saved before Dec 22
    if (s.pdf) card.pdf = `${base || ''}_quote/${ref}`;
    // SignWell signing on the card (functions/_lib/signwell.js), once its key is set: the requesting agent signs; for a
    // request sent with the portal's shared password, anyone who sees the card; Gregg's admin view to check it
    if (sign && sign.on && s.pdf) {
      const rec = recOf.get(ref);
      if (isAdmin || sentBy(rec, sign.agent) || !(rec && rec.agent)) card.sign = { url: `${base || ''}_sign/${ref}`, made: s.made };
    }
    const [st, set] = await Promise.all([readJson(bucket, `_sign/${job}/${ref}.json`).catch(() => null), readStage(bucket, job, ref)]);
    if (sign && sign.on && st && st.status === 'completed') {   // signed: the card says so, and its PDF link opens the signed copy
      card.status = 'Signed'; card.signed = true; delete card.sign;
    }
    // the stage badge (functions/_lib/stages.js): Quote Received - Pending Signature once the SOW is made, Quote Accepted -
    // Awaiting Flight(s) once signed, or the stage Gregg set on his admin page
    const g = stageOf(s, st, set, (recOf.get(ref) || {}).at);
    card.stage = g.stage; card.stageAt = g.at; card.kind = kindOf(g.i);
    if (isAdmin) card.adminNote = `From the SOW you made ${atTime(s.made)}.${s.pdf ? '' : ' Its PDF wasn’t saved, so make the SOW again to add the link.'} Deleting its quote request takes this card off.`;
    return card;
  }));
}
// Requests from this portal whose SOW isn't made yet (Gregg, Dec 22: the first stage is Quote Requested), each as a card with
// what the request says and the stage badge. Requests sent before this went in (QUOTE_REQUESTED_FROM) only get a card once
// Gregg sets a stage for them, so old ones don't turn up all at once; ones sent from his admin view are his tests and show
// only in his own admin view. records: { ref, rec }, newest first. skip: refs already on a card.
const QUOTE_REQUESTED_FROM = '2026-12-23';
async function requestCards(bucket, job, records, isAdmin, skip) {
  const made = new Set((await keysUnder(bucket, `_sow/${job}/`)).map(refOf));
  const out = await Promise.all(records.filter((x) => !skip.has(x.ref) && (!x.rec.admin || isAdmin)).map(async ({ ref, rec }) => {
    const [s, set] = await Promise.all([made.has(ref) ? readJson(bucket, `_sow/${job}/${ref}.json`).catch(() => null) : null, readStage(bucket, job, ref)]);
    if (isSowCard(s)) return null;   // sowCards shows it
    if (!set && String(rec.at || '') < QUOTE_REQUESTED_FROM) return null;
    const o = rec.order || {}, g = stageOf(s, null, set, rec.at);
    const card = { id: 'req-' + ref.slice(-12).replace(/[^\w-]/g, ''), name: o.landowner || o.address || 'Quote Request', kind: kindOf(g.i), stage: g.stage, stageAt: g.at,
      where: [o.address, o.county].filter(Boolean).join(', ').slice(0, 200), ac: o.acres ? `About ${o.acres} acres` : '', shape: null, quote: requestQuote(rec) };
    if (isAdmin) card.adminNote = `From your quote request sent ${atTime(rec.at)}${rec.admin ? ' from your admin view; only you see this card until its SOW is made' : ''}. Its price shows once you make the SOW.`;
    return card;
  }));
  return out.filter(Boolean);
}
// The agent who sent a quote request also sees that request's made-SOW card and its PDF, and no other quotes (Gregg, Dec 22:
// the "quote is ready" email, functions/_lib/sow-email.js, tells them where to find it). Matched by the cell they signed in
// with when they sent the request.
const sentBy = (rec, agent) => !!(agent && agent.phone && rec && rec.agent && rec.agent.phone && String(rec.agent.phone) === String(agent.phone));
export const seesOwnQuote = (rec, agent) => seesProjects(agent) || sentBy(rec, agent);
// every In Progress card on a company portal's listings tab, for this visitor
// sign: { on } when SignWell signing is set up (functions/_lib/signwell.js)
export async function portalProjects(bucket, job, agent, isAdmin, base, sign = null) {
  const sg = sign && sign.on ? { on: true, agent } : null;
  if (!seesProjects(agent)) {   // an agent who isn't an agency admin: only the quotes they asked for, once their SOW is made
    if (!agent || !agent.phone) return [];
    let mine = [];
    try {
      mine = (await Promise.all((await keysUnder(bucket, `_orders/${job}/`)).map(async (k) => ({ ref: refOf(k), rec: await readJson(bucket, k) }))))
        .filter((x) => x.rec && x.rec.order && sentBy(x.rec, agent));
    } catch {}
    if (!mine.length) return [];
    mine.sort((x, y) => String(y.rec.at).localeCompare(String(x.rec.at)));
    let a = [], b = [];
    try { a = await sowCards(bucket, job, mine, false, new Set(), base, sg); } catch {}
    try { b = await requestCards(bucket, job, mine, false, new Set()); } catch {}
    return [...b, ...a];
  }
  let records = [];
  try {
    records = (await Promise.all((await keysUnder(bucket, `_orders/${job}/`)).map(async (k) => ({ ref: refOf(k), rec: await readJson(bucket, k) }))))
      .filter((x) => x.rec && x.rec.order).sort((x, y) => String(y.rec.at).localeCompare(String(x.rec.at)));
  } catch {}
  const used = new Set(), hand = handCards(PORTAL_PROJECTS[job] || [], records, isAdmin, used);
  let made = [], asked = [];
  try { made = await sowCards(bucket, job, records, isAdmin, used, base, sg); } catch {}
  try { asked = await requestCards(bucket, job, records, isAdmin, used); } catch {}
  return [...hand, ...asked, ...made];
}
export const projectsScript = (list) => `<script>window.NV_PROJECTS=${JSON.stringify(list).replace(/</g, '\\u003c')};</script>`;

// Portals where agents can sign in with their cell. Company names are shown on the sign-in and Team pages.
// code: the company code a new agent types when signing up in the Novak app (novakgs.com/app) to join this portal
// (Gregg, Dec 20: "that code is what registers that user to the specific portal they should see... 'uchp'").
// Each code must be unique; letters and numbers, any case. A new company portal gets its entry, code included, in
// functions/_lib/company-portals.js (Gregg, Dec 20: EXIT's portal, code "exit"); this table is made from it.
export const AGENT_PORTALS = Object.fromEntries(Object.values(COMPANY_PORTALS).map((p) => [p.job, { company: p.company, admin: p.admin, code: p.code, color: p.color }]));
export const portalByCode = (c) => {
  // letters and numbers only, any case: a space, period, quote mark or bold marks copied with the code don't count
  const norm = (x) => String(x || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const k = norm(c);
  return k ? Object.keys(AGENT_PORTALS).find((j) => norm(AGENT_PORTALS[j].code) === k) || '' : '';
};

export const AGENT_COOKIE = 'nv_agent';
const PENDING_COOKIE = 'nv_agent_p';
const SESSION_DAYS = 30;
const CODE_MIN = 10, CODE_TRIES = 5;
const PK_COOKIE = 'nv_pk';         // this browser: the passkey's id once used here, 1 = has one, 0 = chose Not Now
const PIN_COOKIE = 'nv_pin';       // this browser's PIN secret for this portal (functions/_lib/pins.js, Dec 22 2026)
const PORTAL_GREEN = '#556d3d';   // the UCHP portal's green
// each portal's own main color (company-portals.js), for the Manage Team button and the Face ID pop-up
const portalColor = (job) => (AGENT_PORTALS[job] && AGENT_PORTALS[job].color) || PORTAL_GREEN;
const PK_MIN = 5, PK_MAX = 10;     // minutes to answer a prompt; passkeys per agent
const NOVAK_TEL = '+16088200224';

const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function safeEqual(a, b) {
  const x = enc.encode(a || ''), y = enc.encode(b || '');
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] || 0) ^ (y[i] || 0);
  return diff === 0;
}
function cookieOf(request, name) {
  for (const part of (request.headers.get('Cookie') || '').split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return v.join('=');
  }
  return '';
}
const sha = async (s) => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));

// ---------------------------------------------------------------------------------------------- mode
export function agentMode(env, request) {
  const host = new URL(request.url).hostname;
  const live = host === 'novakgs.com' || host === 'www.novakgs.com';
  // live sign-in turns on once QUO_API_KEY and QUO_FROM are Production secrets (added Dec 16, 2026); secrets take effect on the next deploy
  const texting = live && !!(env.QUO_API_KEY && env.QUO_FROM);
  return { live, texting, test: !live, on: !!env.NOVAK_DB && (!live || texting), P: live ? 'pa_' : 'pa_test_' };
}

// ---------------------------------------------------------------------------------------------- phone numbers
// US and Canada numbers only: 10 digits (or 11 starting with 1), area code and exchange not starting with 0 or 1.
export function normPhone(s) {
  let d = String(s || '').replace(/\D/g, '');
  if (d.length === 11 && d[0] === '1') d = d.slice(1);
  if (!/^[2-9]\d{2}[2-9]\d{6}$/.test(d)) return '';
  return '+1' + d;
}
export const showPhone = (p) => { const d = String(p || '').replace(/^\+1/, ''); return d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : p; };

// ---------------------------------------------------------------------------------------------- database
const ready = {};
async function db(env, P) {
  const d = env.NOVAK_DB;
  if (!d) return null;
  if (!ready[P]) {
    await d.batch([
      d.prepare(`CREATE TABLE IF NOT EXISTS ${P}agents (id INTEGER PRIMARY KEY, portal TEXT, phone TEXT, name TEXT, role TEXT DEFAULT 'agent',
        status TEXT DEFAULT 'on', all_listings INTEGER DEFAULT 1, listings TEXT DEFAULT '[]', epoch INTEGER DEFAULT 1,
        created INTEGER, last_seen INTEGER, visits INTEGER DEFAULT 0, UNIQUE (portal, phone))`),
      d.prepare(`CREATE TABLE IF NOT EXISTS ${P}codes (id INTEGER PRIMARY KEY, portal TEXT, phone TEXT, hash TEXT, exp INTEGER,
        tries INTEGER DEFAULT 0, used INTEGER DEFAULT 0, ts INTEGER, ip TEXT)`),
      d.prepare(`CREATE INDEX IF NOT EXISTS ${P}codes_phone ON ${P}codes (portal, phone, ts)`),
      d.prepare(`CREATE INDEX IF NOT EXISTS ${P}codes_ip ON ${P}codes (ip, ts)`),
      d.prepare(`CREATE TABLE IF NOT EXISTS ${P}passkeys (id INTEGER PRIMARY KEY, portal TEXT, agent INTEGER, cred TEXT, spki TEXT,
        alg INTEGER, count INTEGER DEFAULT 0, device TEXT, created INTEGER, last_used INTEGER, UNIQUE (portal, cred))`),
      d.prepare(`CREATE INDEX IF NOT EXISTS ${P}passkeys_agent ON ${P}passkeys (portal, agent)`),
      d.prepare(`CREATE TABLE IF NOT EXISTS ${P}pkused (sig TEXT PRIMARY KEY, exp INTEGER)`),
      d.prepare(`CREATE TABLE IF NOT EXISTS ${P}log (id INTEGER PRIMARY KEY, ts INTEGER, portal TEXT, who TEXT, what TEXT)`),
      // 6-digit PINs (Dec 22 2026): one row per agent per browser; dev is the hash of the browser's cookie secret
      d.prepare(`CREATE TABLE IF NOT EXISTS ${P}pins (id INTEGER PRIMARY KEY, portal TEXT, agent INTEGER, dev TEXT UNIQUE, salt TEXT, hash TEXT,
        iter INTEGER, fails INTEGER DEFAULT 0, device TEXT, created INTEGER, last_used INTEGER)`),
      d.prepare(`CREATE INDEX IF NOT EXISTS ${P}pins_agent ON ${P}pins (portal, agent)`),
    ]);
    // first name, used to greet the agent (Gregg, Dec 16); tables made before it get the column added
    try { await d.prepare(`ALTER TABLE ${P}agents ADD COLUMN first TEXT`).run(); } catch {}
    // email, asked when a new number signs up (Gregg, Dec 17); sign-in stays by texted code or passkey, never email
    try { await d.prepare(`ALTER TABLE ${P}agents ADD COLUMN email TEXT`).run(); } catch {}
    ready[P] = true;
  }
  return d;
}
export const firstName = (a) => String((a && (a.first || String(a.name || '').split(' ')[0])) || '').trim();
const parseL = (s) => { try { const a = JSON.parse(s || '[]'); return Array.isArray(a) ? a.map(String) : []; } catch { return []; } };
export async function listAgents(env, mode, job) {
  const d = await db(env, mode.P);
  if (!d) return [];
  const r = await d.prepare(`SELECT * FROM ${mode.P}agents WHERE portal = ? ORDER BY role = 'admin' DESC, status = 'on' DESC, created`).bind(job).all();
  return (r.results || []).map((a) => ({ ...a, listings: parseL(a.listings) }));
}
async function getAgent(env, mode, job, id) {
  const d = await db(env, mode.P);
  if (!d) return null;
  const a = await d.prepare(`SELECT * FROM ${mode.P}agents WHERE portal = ? AND id = ?`).bind(job, Number(id) || 0).first();
  return a ? { ...a, listings: parseL(a.listings) } : null;
}
async function logChange(d, mode, job, who, what) {
  try { await d.prepare(`INSERT INTO ${mode.P}log (ts, portal, who, what) VALUES (?, ?, ?, ?)`).bind(Date.now(), job, who, what.slice(0, 300)).run(); } catch {}
}
export async function changeLog(env, mode, job, n = 40) {
  const d = await db(env, mode.P);
  if (!d) return [];
  return (await d.prepare(`SELECT ts, who, what FROM ${mode.P}log WHERE portal = ? ORDER BY ts DESC LIMIT ?`).bind(job, n).all()).results || [];
}

// ---------------------------------------------------------------------------------------------- signing
const keys = {};   // kept in memory per worker, so map tiles don't read R2 twice
async function portalKey(bucket, job, mode) {
  const k = `${job}/_agents_key${mode.test ? '_test' : ''}.json`;
  if (keys[k]) return keys[k];
  if (mode.test) {
    // test copy: nothing is written to storage; the key comes from the portal's password record
    const a = await bucket.get(`${job}/_access.json`);
    let h = '';
    try { h = a ? String((await a.json()).hash || '') : ''; } catch {}
    if (!h) throw new Error('portal has no password record');
    return (keys[k] = await sha(`agents-test|${job}|${h}`));
  }
  const o = await bucket.get(k);
  if (o) { try { const j = await o.json(); if (/^[0-9a-f]{64}$/.test(j.k)) return (keys[k] = j.k); } catch {} }
  const fresh = hex(crypto.getRandomValues(new Uint8Array(32)));
  await bucket.put(k, JSON.stringify({ k: fresh, made: new Date().toISOString() }), { httpMetadata: { contentType: 'application/json' } });
  return (keys[k] = fresh);
}
async function sign(bucket, job, mode, msg) {
  const key = await crypto.subtle.importKey('raw', enc.encode(await portalKey(bucket, job, mode)), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, enc.encode(`${job}|${msg}`)));
}
async function sessionCookie(bucket, job, mode, base, agent) {
  const exp = Math.floor(Date.now() / 1000) + SESSION_DAYS * 86400;
  const v = `${agent.id}.${agent.epoch}.${exp}`;
  return `${AGENT_COOKIE}=${v}.${await sign(bucket, job, mode, 'agent:' + v)}; Path=${base}; Max-Age=${SESSION_DAYS * 86400}; HttpOnly; Secure; SameSite=Lax`;
}
const clearCookie = (name, base) => `${name}=; Path=${base}; Max-Age=0; HttpOnly; Secure; SameSite=Lax`;

// Is this browser signed in as an agent of this portal? quick: the cookie's signature only (map tiles, files);
// otherwise the agent's row is read too, so an agent who was turned off is out at their next page load.
export async function agentSession(request, env, bucket, job, quick) {
  if (!AGENT_PORTALS[job]) return null;
  const mode = agentMode(env, request);
  if (!mode.on) return null;
  const parts = cookieOf(request, AGENT_COOKIE).split('.');
  if (parts.length !== 4) return null;
  const [id, epoch, exp, sig] = parts;
  if (!/^\d+$/.test(id) || !/^\d+$/.test(epoch) || !(Number(exp) > Date.now() / 1000)) return null;
  if (!safeEqual(sig, await sign(bucket, job, mode, `agent:${id}.${epoch}.${exp}`))) return null;
  if (quick) return { id: Number(id), quick: true, mode };
  const a = await getAgent(env, mode, job, id);
  if (!a || a.status !== 'on' || String(a.epoch) !== epoch) return null;
  return { ...a, mode };
}
// a page load by a signed-in agent: last seen, and one visit per browser session
export async function noteAgentVisit(env, agent, newVisit) {
  try {
    const d = await db(env, agent.mode.P);
    if (d) await d.prepare(`UPDATE ${agent.mode.P}agents SET last_seen = ?, visits = visits + ? WHERE id = ?`).bind(Date.now(), newVisit ? 1 : 0, agent.id).run();
  } catch {}
}
// the listing cards this visitor may see (agents: theirs; everyone else: all)
export function listingsFor(job, agent) {
  const all = PORTAL_LISTINGS[job] || [];
  if (!agent || agent.quick || agent.all_listings) return all;
  return all.filter((l) => agent.listings.includes(l.id));
}
// the pop-up offering Face ID / fingerprint or a PIN: not once this browser has either, or chose Not Now
export const offerPasskey = (request) => !cookieOf(request, PK_COOKIE) && !readPinCookie(request, PIN_COOKIE);
const knownPk = (request) => { const v = cookieOf(request, PK_COOKIE); return /^[A-Za-z0-9_-]+$/.test(v) && v !== '0' ? v : ''; };
// total: how many listings the portal has in all, so a new company's empty tab says its first listing is coming
export const listingsScript = (list, total) => `<script>window.NV_LISTINGS=${JSON.stringify(list).replace(/</g, '\\u003c')};window.NV_LISTINGS_TOTAL=${Number(total) || 0};</script>`;

// the slim bar across the top of the portal for a signed-in agent
export const AGENT_BAR = (agent, base, offer) => `<style>body:has(#app){display:flex;flex-direction:column}body:has(#app) #app{flex:1;min-height:0;height:auto!important}
.nv-agent{flex:none;display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:6px 14px;background:#0a0d12;color:#e6eaee;font:13px Roboto,Arial,sans-serif;border-bottom:2px solid #e8711a}
.nv-agent span{flex:1;min-width:0}.nv-agent b{font-weight:600}
.nv-agent a{color:#e6eaee;text-decoration:none;border:1px solid rgba(255,255,255,.25);border-radius:999px;padding:4px 12px;white-space:nowrap}.nv-agent a:hover{color:#e8711a;border-color:#e8711a}
.nv-agent em{font-style:normal;color:#e8711a;font-weight:600;letter-spacing:.12em;text-transform:uppercase;font-size:11px}
.nv-agent i{font-style:normal;display:inline-block;margin-left:8px;padding:3px 9px;border-radius:999px;background:rgba(232,113,26,.16);border:1px solid #e8711a;color:#ffb27a;font:600 10px/1.2 Roboto,Arial,sans-serif;letter-spacing:.12em;text-transform:uppercase;vertical-align:1px}
.nv-agent a.nv-team{background:${portalColor(agent.portal)};border-color:${portalColor(agent.portal)};color:#fff;font-weight:600}.nv-agent a.nv-team:hover{${portalColor(agent.portal) === PORTAL_GREEN ? 'background:#667f4b;border-color:#667f4b' : 'filter:brightness(1.12)'};color:#fff}
.nv-agent small{font-size:inherit}@media (max-width:640px){.nv-agent{gap:8px}.nv-agent span{flex:1 0 100%}.nv-agent small{display:none}}@media (max-width:370px){.nv-agent a{font-size:12px;padding:4px 10px}}</style>
<script>window.NV_AGENT=${JSON.stringify({ first: firstName(agent) }).replace(/</g, '\\u003c')};</script>
<div class="nv-agent"><span>Welcome, <b>${esc(firstName(agent))}</b>${agent.role === 'admin' ? '<i>Agency Admin</i>' : ''}${agent.mode.test ? ' <em>Test copy</em>' : ''}</span>
${agent.role === 'admin' ? `<a class="nv-team" href="${base}_team">Manage Team<small> &amp; Listings</small></a>` : ''}<a href="${base}_passkey">Face ID<small> &amp; PIN</small></a><a href="${base}_signout">Sign Out</a></div>${offer ? PK_OFFER(base, portalWords(agent.portal), true) : ''}`;

// ---------------------------------------------------------------------------------------------- texting
// Quo's API wants the line's id (PN...), not its number. The Production secret QUO_FROM holds the number
// (+16088200224), so that number maps to the line's id, which Quo lists for it (PN9xantPKv, checked Dec 17, 2026).
const QUO_LINES = { '+16088200224': 'PN9xantPKv' };
const quoFrom = (env) => {
  const v = String(env.QUO_FROM || '').trim();
  if (v.startsWith('PN')) return v;
  const d = v.replace(/\D/g, '');
  return QUO_LINES['+' + (d.length === 10 ? '1' + d : d)] || v;
};

async function sendCode(env, phone, code) {
  const r = await fetch('https://api.quo.com/messages', {
    method: 'POST',
    headers: { Authorization: env.QUO_API_KEY, 'Quo-Api-Version': '2026-03-30', 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: quoFrom(env), to: [phone],
      content: `Novak Geospatial Solutions: your portal sign-in code is ${code}. It expires in ${CODE_MIN} minutes. If you didn't ask for it, ignore this text.` }),
  });
  if (!r.ok) throw new Error(`Quo ${r.status}: ${(await r.text()).slice(0, 200)}`);
}

// ---------------------------------------------------------------------------------------------- pages
const PAGE_CSS = `:root{color-scheme:light}*{box-sizing:border-box}
body>[data-topo-fine]{position:fixed!important;inset:0;z-index:0;pointer-events:none}
body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px 16px;background:#f4f6f8;color:#12161c;font-family:Roboto,"Segoe UI",system-ui,Arial,sans-serif;-webkit-font-smoothing:antialiased}
.card{position:relative;z-index:1;width:100%;max-width:440px;background:#fff;border:1px solid #dde2e7;border-top:3px solid #e8711a;border-radius:14px;padding:28px 24px;display:flex;flex-direction:column;gap:16px;box-shadow:0 10px 30px rgba(18,22,28,.08)}
picture{align-self:flex-start;line-height:0}img{height:72px;width:auto;align-self:flex-start}.kicker{margin:0;font-size:12px;font-weight:600;letter-spacing:.24em;text-transform:uppercase;color:#c25a0c}
h1{margin:0;font-size:24px;line-height:1.2}p{margin:0;color:#3d4650;font-size:15px;line-height:1.55}
label{font-family:"Roboto Mono",Consolas,monospace;font-size:11px;letter-spacing:.14em;text-transform:uppercase;color:#4a535d}
input[type=text],input[type=tel],input[type=email],input[type=password]{width:100%;min-height:48px;padding:0 14px;border-radius:10px;border:1px solid #c3cad1;background:#fff;color:#12161c;font:16px Roboto,system-ui,sans-serif;margin-top:6px}
input.code{font:600 24px "Roboto Mono",Consolas,monospace;letter-spacing:.35em;text-align:center}
input:focus-visible,button:focus-visible,a:focus-visible{outline:2px solid #e8711a;outline-offset:2px}
button{min-height:48px;border:0;border-radius:999px;background:#e8711a;color:#12161c;font:600 15px Roboto,system-ui,sans-serif;cursor:pointer}
form{display:flex;flex-direction:column;gap:14px}.err{color:#b3261e;font-size:14px}.help{font-size:13px;color:#5b6570}.help a{color:#12161c}
.alt{display:flex;flex-direction:column;gap:12px}.alt[hidden]{display:none}.or{display:flex;align-items:center;gap:12px;color:#5b6570;font-size:13px}.or:before,.or:after{content:"";flex:1;height:1px;background:#dde2e7}
button.line{background:#fff;border:1px solid #c3cad1}button.line:hover{border-color:#e8711a}button[disabled]{opacity:.6;cursor:default}
.keys{list-style:none;margin:0;padding:0;border:1px solid #dde2e7;border-radius:10px}.keys li{display:flex;align-items:center;gap:12px;padding:10px 14px;border-top:1px solid #dde2e7}.keys li:first-child{border-top:0}
.keys span{flex:1;font-size:15px}.keys small{display:block;color:#5b6570;font-size:13px}.keys form{margin:0}.keys button{min-height:44px;padding:0 14px;font-size:14px}
.test{background:#fff6e0;border:1px solid #e0b450;border-radius:10px;padding:10px 12px;color:#6b4a00;font-size:14px}
.test b{font:600 20px "Roboto Mono",Consolas,monospace;letter-spacing:.2em;color:#12161c}
.two{display:grid;grid-template-columns:1fr 1fr;gap:12px}@media (max-width:420px){.two{grid-template-columns:1fr}}
.chk{display:flex;gap:10px;align-items:flex-start;font:14px Roboto,system-ui,sans-serif;letter-spacing:0;text-transform:none;color:#3d4650}.chk input{margin-top:3px}`;
function page(title, inner, status = 200, cookies = []) {
  const h = new Headers({ 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' });
  cookies.forEach((c) => h.append('Set-Cookie', c));
  return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow"><title>${esc(title)} | Novak Geospatial Solutions</title><link rel="icon" href="/favicon.ico" sizes="any">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Roboto:wght@400;500;600;700&family=Roboto+Mono:wght@400;500;600&display=swap">
<script src="/topo-fine.js?v=20261217" defer></script>
<style>${PAGE_CSS}</style><script>try{if(/^#(in-progress|ip-[\\w-]+)$/.test(location.hash))sessionStorage.setItem('nvIp',location.hash)}catch(e){}</script></head><body><div data-topo-fine="light" aria-hidden="true"></div><main class="card"><picture><source srcset="/logo-light-v2.webp?v=20261203" type="image/webp"><img src="/logo-light-v2.png?v=20261203" alt="Novak Geospatial Solutions" width="571" height="262"></picture>${inner}</main></body></html>`, { status, headers: h });
}
function go(location, cookies = []) {
  const h = new Headers({ Location: location, 'Cache-Control': 'no-store' });
  cookies.forEach((c) => h.append('Set-Cookie', c));
  return new Response(null, { status: 303, headers: h });
}
// a line for the portal's password screen: where agents sign in instead
// the portal's front door for agent portals: the agent sign-in form, no shared password
export const agentFront = (base, env, request, job) => {
  const mode = agentMode(env, request);
  return mode.on && AGENT_PORTALS[job] ? phonePage({ base, mode, job, request }, { status: 401 }) : null;
};
export const loginLink = (base, env, request) => (agentMode(env, request).on
  ? `<p class="help agents"><b>Agents:</b> <a href="${base}_join">Sign in with your cell phone &rarr;</a></p>` : '');

// Step 1 asks only for the cell number. A number already signed up gets its code; a new number gets regPage.
function phonePage(ctx, { error = '', phone = '', status = 200, pinError = '' } = {}) {
  const { base, mode, job } = ctx;
  const co = AGENT_PORTALS[job].company;
  // a browser that has used Face ID / fingerprint here gets that button first; others see only the code form.
  // A browser with a PIN (Dec 22) gets the PIN box above both.
  const pin = !ctx.noPin && !!ctx.request && !!readPinCookie(ctx.request, PIN_COOKIE);
  const known = !!ctx.request && !!knownPk(ctx.request);
  return page('Agent Sign-In', `<p class="kicker">Agent Sign-In</p><h1>${esc(co)}</h1>
  <p>${pin ? 'Sign in with your PIN, or enter your cell number and we&rsquo;ll text you a 6-digit code.' : 'Enter your cell number, and we&rsquo;ll text you a 6-digit code to sign in.'} You&rsquo;ll stay signed in on this device for ${SESSION_DAYS} days.</p>
  ${pin ? pinLoginBox(`${base}_pin`, pinError) + (known ? '' : '<div class="or">or get a texted code</div>') : pinError ? `<p class="err" role="alert">${pinError}</p>` : ''}
  ${known ? `<div class="alt" data-pk hidden><button type="button" data-pk-in${pin ? ' class="line"' : ''}>Sign In with Face ID or Fingerprint</button>
    <p class="err" data-pk-err role="alert" hidden></p><div class="or">or get a texted code</div></div>` : ''}
  <form method="post" action="${base}_join">
    <div><label for="ph">Cell Phone</label><input id="ph" name="phone" type="tel" inputmode="tel" autocomplete="tel" required value="${esc(phone)}" ${known || pin ? '' : 'autofocus'} placeholder="(608) 555-0123"></div>
    ${mode.test ? `<div class="test">Test copy only: no text is sent, and the code shows on the next screen. Because of that, the test copy also asks for the portal&rsquo;s shared password. The live page won&rsquo;t.
      <div style="margin-top:8px"><label for="pw">Portal Password</label><input id="pw" name="password" type="password" required></div></div>` : ''}
    ${error ? `<p class="err" role="alert">${error}</p>` : ''}
    <button type="submit"${known || pin ? ' class="line"' : ''}>Continue</button>
  </form>
  <p class="help">By entering your cell, you agree to get a one-time sign-in text from Novak Geospatial Solutions&trade;. Message and data rates may apply.</p>
  <p class="help"><a href="/privacy/">Privacy</a></p>${PK_JS(base)}`, status);
}
// Step 2, only for a number that isn't signed up yet: name and email, then the code is texted.
function regPage(ctx, phone, { error = '', first = '', last = '', email = '', status = 200 } = {}) {
  const { base, mode, job } = ctx;
  const co = AGENT_PORTALS[job].company;
  return page('Agent Sign-Up', `<p class="kicker">New Agent Sign-Up</p><h1>${esc(co)}</h1>
  <p>We don&rsquo;t have <b>${esc(showPhone(phone))}</b> yet. Add your name and email, and we&rsquo;ll text that number a 6-digit code to finish signing up. You&rsquo;ll sign in with a texted code, or your face or fingerprint once you set that up, never a password.</p>
  <form method="post" action="${base}_join">
    <input type="hidden" name="phone" value="${esc(phone)}"><input type="hidden" name="reg" value="1">
    <div class="two"><div><label for="fn">First Name</label><input id="fn" name="first" type="text" autocomplete="given-name" maxlength="30" required autofocus value="${esc(first)}"></div>
      <div><label for="ln">Last Name</label><input id="ln" name="last" type="text" autocomplete="family-name" maxlength="40" required value="${esc(last)}"></div></div>
    <div><label for="em">Email</label><input id="em" name="email" type="email" inputmode="email" autocomplete="email" maxlength="120" required value="${esc(email)}"></div>
    ${mode.test ? `<div class="test">Test copy only: enter the portal&rsquo;s shared password again.
      <div style="margin-top:8px"><label for="pw">Portal Password</label><input id="pw" name="password" type="password" required></div>
      <label class="chk" style="margin-top:10px"><input type="checkbox" name="testadmin" value="1"> Make me an agency admin (test copy only)</label></div>` : ''}
    ${error ? `<p class="err" role="alert">${error}</p>` : ''}
    <button type="submit">Text Me a Code</button>
  </form>
  <p class="help"><a href="${base}_join">Use a different number</a></p>
  <p class="help">By signing up, you agree to get one-time sign-in texts from Novak Geospatial Solutions&trade;. Message and data rates may apply. <a href="/privacy/">Privacy</a></p>`, status);
}
function codePage(ctx, phone, { error = '', shown = '', status = 200, cookies = [] } = {}) {
  const { base } = ctx;
  return page('Enter Your Code', `<p class="kicker">Agent Sign-In</p><h1>Enter your code</h1>
  <p>We texted a 6-digit code to <b>${esc(showPhone(phone))}</b>. It works for ${CODE_MIN} minutes.</p>
  ${shown ? `<p class="test">Test copy, no text sent. Your code is <b>${esc(shown)}</b></p>` : ''}
  <form method="post" action="${base}_code">
    <div><label for="cd">Code</label><input id="cd" class="code" name="code" type="text" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required autofocus></div>
    ${error ? `<p class="err" role="alert">${error}</p>` : ''}
    <button type="submit">Sign In</button>
  </form>
  <p class="help"><a href="${base}_join">Use a different number or send a new code</a></p>`, status, cookies);
}

// ---------------------------------------------------------------------------------------------- routes under a portal
// ctx: { request, env, bucket, job, base, access (the shared password record), checkPassword(pw) -> bool, ip, waitUntil,
//        isAdmin (Gregg), logEvents(sid, list), newSid() }
export async function agentRoute(ctx, name) {
  const { request, env, bucket, job, base } = ctx;
  const mode = ctx.mode = agentMode(env, request);
  const url = new URL(request.url);
  if (request.method === 'POST') {
    const origin = request.headers.get('Origin');
    if (origin && origin !== url.origin) return new Response('Not allowed.', { status: 403 });
  }
  // Sign Out (the bar's and the portal Menu's) also ends the portal-password session on this device (Gregg, Dec 22)
  if (name === '_signout') return go(base, [clearCookie(AGENT_COOKIE, base), clearCookie('nv_client', base), clearCookie('nv_sid', base)]);
  if (!mode.on) return page('Agent Sign-In', `<p class="kicker">Agent Sign-In</p><h1>Not turned on yet</h1>
    <p>Signing in with a cell phone isn&rsquo;t available for this portal yet. Use the portal password, or call or text <a href="tel:${NOVAK_TEL}">(608) 820-0224</a>.</p>
    <p class="help"><a href="${base}">&larr; Back to sign-in</a></p>`, 404);
  const d = await db(env, mode.P);

  if (name === '_join') {
    if (request.method === 'GET') return phonePage(ctx);
    if (request.method !== 'POST') return new Response('Not allowed.', { status: 405 });
    let f;
    try { f = await request.formData(); } catch { return phonePage(ctx, { error: 'Something went wrong. Please try again.', status: 400 }); }
    const clean = (k, n) => String(f.get(k) || '').replace(/\s+/g, ' ').trim().slice(0, n);
    const raw = String(f.get('phone') || ''), first = clean('first', 30), last = clean('last', 40);
    const email = clean('email', 120).replace(/\s/g, '').toLowerCase(), reg = f.get('reg') === '1';
    const nm = [first, last].filter(Boolean).join(' ');
    const phone = normPhone(raw);
    if (!phone) return phonePage(ctx, { phone: raw, error: 'Enter a 10-digit US cell number.', status: 400 });
    const back = (error, status) => (reg ? regPage(ctx, phone, { first, last, email, error, status }) : phonePage(ctx, { phone: raw, error, status }));
    if (mode.test && !(await ctx.checkPassword(String(f.get('password') || '')))) return back('That portal password didn&rsquo;t work.', 401);
    const now = Date.now(), ip = ctx.ip;
    // limits: 3 codes per number per 15 minutes and 10 a day; 10 codes per connection an hour
    const [byPhone, byDay, byIp] = (await d.batch([
      d.prepare(`SELECT COUNT(*) AS n FROM ${mode.P}codes WHERE portal = ? AND phone = ? AND ts > ?`).bind(job, phone, now - 15 * 60e3),
      d.prepare(`SELECT COUNT(*) AS n FROM ${mode.P}codes WHERE portal = ? AND phone = ? AND ts > ?`).bind(job, phone, now - 86400e3),
      d.prepare(`SELECT COUNT(*) AS n FROM ${mode.P}codes WHERE ip = ? AND ts > ?`).bind(ip, now - 3600e3),
    ])).map((r) => (r.results && r.results[0] && r.results[0].n) || 0);
    if (byPhone >= 3 || byDay >= 10 || byIp >= 10) return back('Too many codes were sent. Please wait 15 minutes and try again.', 429);
    let agent = await d.prepare(`SELECT * FROM ${mode.P}agents WHERE portal = ? AND phone = ?`).bind(job, phone).first();
    if (agent && agent.status !== 'on') {
      return phonePage(ctx, { phone: raw, error: `This number&rsquo;s access to the portal is turned off. Ask ${esc(AGENT_PORTALS[job].admin)} or Novak Geospatial Solutions&trade;.`, status: 403 });
    }
    if (!agent && !reg) return regPage(ctx, phone);
    if (!agent && !(first && last)) return regPage(ctx, phone, { first, last, email, error: 'Enter your first and last name.', status: 400 });
    if (!agent && !/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(email)) return regPage(ctx, phone, { first, last, email, error: 'Enter a valid email address.', status: 400 });
    const code = String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000));
    await d.prepare(`INSERT INTO ${mode.P}codes (portal, phone, hash, exp, ts, ip) VALUES (?, ?, ?, ?, ?, ?)`)
      .bind(job, phone, await sha(`${job}|${phone}|${code}`), now + CODE_MIN * 60e3, now, ip).run();
    if (mode.texting) {
      try { await sendCode(env, phone, code); } catch (e) {
        console.error('agent code text failed:', String(e && e.message || e));
        return back('We couldn&rsquo;t send the text just now. Please try again in a minute, or call (608) 820-0224.', 200);
      }
    }
    // the number (and, for a new agent, the name) ride to the code screen in a signed cookie that lasts 15 minutes
    const pend = { p: phone, n: agent ? '' : nm, f: agent ? '' : first, m: agent ? '' : email, a: mode.test && f.get('testadmin') ? 1 : 0, e: now + 15 * 60e3 };
    const v = btoa(unescape(encodeURIComponent(JSON.stringify(pend)))).replace(/=+$/, '');
    const pc = `${PENDING_COOKIE}=${v}.${await sign(bucket, job, mode, 'pend:' + v)}; Path=${base}; Max-Age=900; HttpOnly; Secure; SameSite=Lax`;
    return codePage(ctx, phone, { shown: mode.test ? code : '', cookies: [pc] });
  }

  if (name === '_code') {
    const [v, sig] = cookieOf(request, PENDING_COOKIE).split('.');
    let pend = null;
    if (v && sig && safeEqual(sig, await sign(bucket, job, mode, 'pend:' + v))) {
      try { pend = JSON.parse(decodeURIComponent(escape(atob(v)))); } catch {}
    }
    if (!pend || !(pend.e > Date.now())) return go(`${base}_join`);
    if (request.method === 'GET') return codePage(ctx, pend.p);
    if (request.method !== 'POST') return new Response('Not allowed.', { status: 405 });
    let given = '';
    try { given = String((await request.formData()).get('code') || '').replace(/\D/g, ''); } catch {}
    const now = Date.now();
    const row = await d.prepare(`SELECT * FROM ${mode.P}codes WHERE portal = ? AND phone = ? AND used = 0 AND exp > ? ORDER BY ts DESC LIMIT 1`).bind(job, pend.p, now).first();
    if (!row) return codePage(ctx, pend.p, { error: 'That code expired. Send a new one below.', status: 401 });
    if (row.tries >= CODE_TRIES) return codePage(ctx, pend.p, { error: 'Too many tries. Send a new code below.', status: 429 });
    if (!given || !safeEqual(await sha(`${job}|${pend.p}|${given}`), row.hash)) {
      await d.prepare(`UPDATE ${mode.P}codes SET tries = tries + 1 WHERE id = ?`).bind(row.id).run();
      return codePage(ctx, pend.p, { error: `That code didn&rsquo;t match. ${Math.max(0, CODE_TRIES - row.tries - 1)} tries left.`, status: 401 });
    }
    await d.prepare(`UPDATE ${mode.P}codes SET used = 1 WHERE portal = ? AND phone = ?`).bind(job, pend.p).run();
    let agent = await d.prepare(`SELECT * FROM ${mode.P}agents WHERE portal = ? AND phone = ?`).bind(job, pend.p).first();
    if (agent && agent.status !== 'on') return phonePage(ctx, { error: 'This number&rsquo;s access to the portal is turned off.', status: 403 });
    if (!agent) {
      const nm = pend.n || 'New Agent';
      await d.prepare(`INSERT INTO ${mode.P}agents (portal, phone, name, first, email, role, status, all_listings, listings, epoch, created, last_seen, visits)
        VALUES (?, ?, ?, ?, ?, ?, 'on', 1, '[]', 1, ?, ?, 0)`).bind(job, pend.p, nm, pend.f || nm.split(' ')[0], pend.m || null, pend.a ? 'admin' : 'agent', now, now).run();
      agent = await d.prepare(`SELECT * FROM ${mode.P}agents WHERE portal = ? AND phone = ?`).bind(job, pend.p).first();
      await logChange(d, mode, job, `${nm} (sign-up)`, `Signed up with ${showPhone(pend.p)}${pend.a ? ' as agency admin (test copy)' : ''}`);
    }
    return go(base, await signIn(ctx, d, agent, 'Agent sign-in'));   // the portal itself offers Face ID / fingerprint (PK_OFFER)
  }

  if (name === '_passkey') {
    const me = await agentSession(request, env, bucket, job, false);
    if (!me) return go(`${base}_join`);
    if (request.method === 'POST') {
      let f;
      try { f = await request.formData(); } catch { return go(`${base}_passkey`); }
      if (f.get('act') === 'remove') {
        const x = await d.prepare(`DELETE FROM ${mode.P}passkeys WHERE portal = ? AND agent = ? AND id = ? RETURNING device`).bind(job, me.id, Number(f.get('id')) || 0).first();
        if (x) await logChange(d, mode, job, me.name, `Removed Face ID / fingerprint sign-in (${x.device})`);
      }
      return go(`${base}_passkey`, [clearCookie(PK_COOKIE, base)]);   // may have been this device's: offer setup here again
    }
    const mine = await passkeysOf(d, mode, job, me.id);
    return passkeyPage(base, mine, url.searchParams.get('ok') === '1', !!knownPk(request), portalWords(job),
      pinSection(`${base}_pin`, await pinsOf(d, mode, job, me.id, request), !!readPinCookie(request, PIN_COOKIE), PK_WORDS.other, url.searchParams.get('pin') || ''));
  }
  if (name === '_pk') return passkeyApi(ctx, d);
  if (name === '_pin') return pinRoute(ctx, d);

  if (name === '_team') {
    const me = await agentSession(request, env, bucket, job, false);
    if (!me || me.role !== 'admin') return go(base);
    if (request.method === 'POST') {
      let f;
      try { f = await request.formData(); } catch { return go(`${base}_team`); }
      const msg = await applyChange(env, mode, job, f, { who: me.name, role: 'admin', selfId: me.id });
      return go(`${base}_team?m=${encodeURIComponent(msg)}`);
    }
    const agents = await listAgents(env, mode, job);
    const m = url.searchParams.get('m');
    return teamPage(job, base, me, agents, m);
  }
  return new Response('Not found.', { status: 404 });
}

// ---------------------------------------------------------------------------------------------- Face ID / fingerprint
// the cookies of a fresh sign-in (texted code or passkey), with the visit counted and logged
async function signIn(ctx, d, agent, how) {
  const { bucket, job, base, mode } = ctx;
  const s = ctx.newSid();
  if (!mode.test) ctx.waitUntil(ctx.logEvents(s, [['login', how], ['agent', `${agent.name} · ${showPhone(agent.phone)}`]]));
  await d.prepare(`UPDATE ${mode.P}agents SET last_seen = ?, visits = visits + 1 WHERE id = ?`).bind(Date.now(), agent.id).run();
  const cookies = [await sessionCookie(bucket, job, mode, base, agent), clearCookie(PENDING_COOKIE, base), `nv_sid=${s}; Path=${base}; HttpOnly; Secure; SameSite=Lax`];
  // every sign-in asks again until Face ID / fingerprint is set up: Not Now only lasts until then (Gregg, Dec 17)
  if (!knownPk(ctx.request) || !(await passkeysOf(d, mode, job, agent.id)).length) cookies.push(clearCookie(PK_COOKIE, base));
  return cookies;
}
// ---------------------------------------------------------------------------------------------- 6-digit PIN (Dec 22 2026)
// The rules are in functions/_lib/pins.js. A PIN row belongs to one agent and one browser of this portal.
async function pinsOf(d, mode, job, agent, request) {
  const secret = readPinCookie(request, PIN_COOKIE), mine = secret ? await devOf(secret) : '';
  const rows = (await d.prepare(`SELECT id, dev, device, created, last_used FROM ${mode.P}pins WHERE portal = ? AND agent = ? ORDER BY created`).bind(job, agent).all()).results || [];
  return rows.map((r) => ({ ...r, here: !!mine && r.dev === mine }));
}
// POST <portal>/_pin: act=signin (from the sign-in page), act=set and act=remove (from the Face ID & PIN page)
async function pinRoute(ctx, d) {
  const { request, env, bucket, job, base, mode } = ctx;
  if (request.method !== 'POST') return go(`${base}_passkey#pin`);
  let f;
  try { f = await request.formData(); } catch { return go(`${base}_join`); }
  const act = String(f.get('act') || ''), pin = String(f.get('pin') || '').replace(/\s/g, '');
  const secret = readPinCookie(request, PIN_COOKIE), dev = secret ? await devOf(secret) : '';
  const clear = clearPinCookie(PIN_COOKIE, base);
  const back = (pinError, status, cookies = []) => {
    const r = phonePage({ ...ctx, noPin: cookies.length > 0 }, { pinError, status });
    cookies.forEach((c) => r.headers.append('Set-Cookie', c));
    return r;
  };

  if (act === 'signin') {
    const gone = 'The PIN on this browser isn&rsquo;t set up anymore. Get a texted code instead.';
    if (!dev) return back(gone, 401, [clear]);
    if (!/^\d{6}$/.test(pin)) return back('Enter your 6-digit PIN.', 400);
    const row = await d.prepare(`SELECT * FROM ${mode.P}pins WHERE portal = ? AND dev = ?`).bind(job, dev).first();
    if (!row) return back(gone, 401, [clear]);
    if (!sameText(await hashPin(pin, row.salt, row.iter), row.hash)) {
      // the count goes up in the database first, so tries sent at the same moment can't get extra guesses
      const r = await d.prepare(`UPDATE ${mode.P}pins SET fails = fails + 1 WHERE id = ? RETURNING fails`).bind(row.id).first();
      const fails = r ? r.fails : PIN_TRIES;
      if (fails >= PIN_TRIES) {
        await d.prepare(`DELETE FROM ${mode.P}pins WHERE id = ?`).bind(row.id).run();
        const a = await getAgent(env, mode, job, row.agent);
        if (a) await logChange(d, mode, job, a.name, `PIN turned off after ${PIN_TRIES} wrong tries (${row.device})`);
        return back(`That was ${PIN_TRIES} wrong tries, so the PIN on this browser was turned off. Get a texted code, then set a new PIN.`, 429, [clear]);
      }
      const left = PIN_TRIES - fails;
      return back(`That PIN didn&rsquo;t match. ${left} ${left === 1 ? 'try' : 'tries'} left before it turns off.`, 401);
    }
    const agent = await getAgent(env, mode, job, row.agent);
    if (!agent || agent.status !== 'on' || row.fails >= PIN_TRIES) {
      await d.prepare(`DELETE FROM ${mode.P}pins WHERE id = ?`).bind(row.id).run();
      return back('This PIN can&rsquo;t sign you in anymore. Get a texted code instead.', 403, [clear]);
    }
    await d.prepare(`UPDATE ${mode.P}pins SET fails = 0, last_used = ? WHERE id = ?`).bind(Date.now(), row.id).run();
    return go(base, await signIn(ctx, d, agent, 'Agent sign-in (PIN)'));
  }

  const me = await agentSession(request, env, bucket, job, false);
  if (!me) return go(`${base}_join`);
  if (act === 'remove') {
    const x = await d.prepare(`DELETE FROM ${mode.P}pins WHERE portal = ? AND agent = ? AND id = ? RETURNING dev, device`).bind(job, me.id, Number(f.get('id')) || 0).first();
    if (x) await logChange(d, mode, job, me.name, `Removed a PIN (${x.device})`);
    return go(`${base}_passkey?pin=removed#pin`, x && x.dev === dev ? [clear] : []);
  }
  if (act === 'set') {
    const bad = pinProblem(pin, String(f.get('again') || '').replace(/\s/g, ''));
    if (bad) return go(`${base}_passkey?pin=${/match/.test(bad) ? 'match' : /easy/.test(bad) ? 'easy' : 'digits'}#pin`);
    try {
      if (dev) await d.prepare(`DELETE FROM ${mode.P}pins WHERE portal = ? AND dev = ?`).bind(job, dev).run();   // changing this browser's PIN
      if ((await pinsOf(d, mode, job, me.id, request)).length >= PIN_MAX) return go(`${base}_passkey?pin=max#pin`);
      const p = await newPin(pin), device = deviceName(request.headers.get('User-Agent'));
      await d.prepare(`INSERT INTO ${mode.P}pins (portal, agent, dev, salt, hash, iter, fails, device, created) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)`)
        .bind(job, me.id, p.dev, p.salt, p.hash, p.iter, device, Date.now()).run();
      await logChange(d, mode, job, me.name, `Set a PIN for sign-in (${device})`);
      return go(`${base}_passkey?pin=set#pin`, [pinCookie(PIN_COOKIE, base, p.secret)]);
    } catch (e) { console.warn('agent PIN not saved:', String(e && e.message || e)); return go(`${base}_passkey?pin=err#pin`); }
  }
  return go(`${base}_passkey`);
}
const pkCookie = (base, v) => `${PK_COOKIE}=${v}; Path=${base}; Max-Age=${(v ? 395 : 90) * 86400}; HttpOnly; Secure; SameSite=Lax`;
const passkeysOf = async (d, mode, job, agent) => (await d.prepare(`SELECT id, cred, device, created, last_used FROM ${mode.P}passkeys WHERE portal = ? AND agent = ? ORDER BY created`).bind(job, agent).all()).results || [];

// The challenge is a signed note (purpose, agent, expiry, random), so asking for one stores nothing. Once used, its
// signature goes in pkused, whose primary key refuses it a second time.
async function newChallenge(ctx, kind, agent) {
  const v = `${kind}.${agent}.${Date.now() + PK_MIN * 60e3}.${hex(crypto.getRandomValues(new Uint8Array(16)))}`;
  return b64u(enc.encode(`${v}.${await sign(ctx.bucket, ctx.job, ctx.mode, 'pk:' + v)}`));
}
async function useChallenge(ctx, d, text, kind, agent) {
  const at = text.lastIndexOf('.'), v = text.slice(0, at), sig = text.slice(at + 1);
  if (!safeEqual(sig, await sign(ctx.bucket, ctx.job, ctx.mode, 'pk:' + v))) throw new Error('not our challenge');
  const [k, a, exp] = v.split('.');
  if (k !== kind || a !== String(agent) || !(Number(exp) > Date.now())) throw new Error('challenge expired');
  await d.prepare(`DELETE FROM ${ctx.mode.P}pkused WHERE exp < ?`).bind(Date.now()).run();
  await d.prepare(`INSERT INTO ${ctx.mode.P}pkused (sig, exp) VALUES (?, ?)`).bind(sig, Number(exp)).run();   // fails if used before
}

async function passkeyApi(ctx, d) {
  const { request, env, bucket, job, base, mode } = ctx;
  const out = (body, status = 200, cookies = []) => {
    const h = new Headers({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' });
    cookies.forEach((c) => h.append('Set-Cookie', c));
    return new Response(JSON.stringify(body), { status, headers: h });
  };
  if (request.method !== 'POST') return out({ error: 'Not allowed.' }, 405);
  const { origin, hostname } = new URL(request.url);
  let q;
  try { q = await request.json(); } catch {}
  if (!q || typeof q !== 'object') return out({ error: 'Something went wrong. Please try again.' }, 400);

  if (q.step === 'fail') {   // what the browser said when Face ID / fingerprint didn't work (Dec 22), for the log only
    console.warn('agent passkey browser error:', job, String(q.what).slice(0, 20), String(q.name).slice(0, 40), String(q.msg).slice(0, 200), deviceName(request.headers.get('User-Agent')));
    return out({ ok: true });
  }
  if (q.step === 'login-start') {
    // ask for this browser's own passkey, so a phone that also holds another one (the admin's) doesn't show a list
    const v = knownPk(request);
    return out({ rpId: hostname, challenge: await newChallenge(ctx, 'in', 0), allow: v.length > 1 ? [v] : [] });
  }
  if (q.step === 'login') {
    const no = 'That didn&rsquo;t work. Sign in with a texted code instead, then set up Face ID or fingerprint again.';
    let agent, key, gone = false;   // gone: that passkey was removed here, so stop offering it in this browser
    try {
      const id = String(q.id || '').slice(0, 1400);
      await useChallenge(ctx, d, readClientData(unb64u(q.clientData), 'webauthn.get', origin), 'in', 0);
      key = await d.prepare(`SELECT * FROM ${mode.P}passkeys WHERE portal = ? AND cred = ?`).bind(job, id).first();
      if (!key) { gone = true; throw new Error('unknown passkey'); }
      const count = await checkSignature(q, key, hostname);
      agent = await getAgent(env, mode, job, key.agent);
      if (!agent) throw new Error('no agent');
      if (agent.status === 'on') await d.prepare(`UPDATE ${mode.P}passkeys SET count = ?, last_used = ? WHERE id = ?`).bind(count, Date.now(), key.id).run();
    } catch (e) { console.warn('passkey sign-in refused:', String(e && e.message || e)); return out({ error: no }, 401, gone ? [clearCookie(PK_COOKIE, base)] : []); }
    if (agent.status !== 'on') return out({ error: 'Your access to this portal is turned off.' }, 403);
    return out({ ok: true, to: base }, 200, [...(await signIn(ctx, d, agent, 'Agent sign-in (Face ID / fingerprint)')), pkCookie(base, key.cred)]);
  }

  // setting one up: only for an agent who is signed in
  const me = await agentSession(request, env, bucket, job, false);
  if (!me) return out({ error: 'Your sign-in ended. Reload the page and sign in again.' }, 401);
  if (q.step === 'later') return out({ ok: true }, 200, [pkCookie(base, 0)]);
  const mine = await passkeysOf(d, mode, job, me.id);
  // the device says it already holds one of this agent's passkeys (cookies were cleared): just remember that
  if (q.step === 'here' && mine.length) return out({ ok: true, to: `${base}_passkey?ok=1` }, 200, [pkCookie(base, 1)]);
  if (q.step === 'add-start') {
    if (mine.length >= PK_MAX) return out({ error: 'You have the most devices allowed. Remove one first.' }, 400);
    return out({ rpId: hostname, challenge: await newChallenge(ctx, 'add', me.id), user: (await sign(bucket, job, mode, 'pkuser:' + me.id)).slice(0, 32),
      name: showPhone(me.phone), display: me.name, have: mine.map((k) => k.cred) });
  }
  if (q.step === 'add') {
    let cred = 1;
    try {
      await useChallenge(ctx, d, readClientData(unb64u(q.clientData), 'webauthn.create', origin), 'add', me.id);
      if (mine.length >= PK_MAX) throw new Error('too many');
      const k = await checkNewKey(q, hostname), device = deviceName(request.headers.get('User-Agent'));
      await d.prepare(`INSERT INTO ${mode.P}passkeys (portal, agent, cred, spki, alg, count, device, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
        .bind(job, me.id, k.cred, k.spki, k.alg, k.count, device, Date.now()).run();
      cred = k.cred;
      await logChange(d, mode, job, me.name, `Set up Face ID / fingerprint sign-in (${device})`);
    } catch (e) { console.warn('passkey setup refused:', String(e && e.message || e)); return out({ error: 'That didn&rsquo;t save. Please try again.' }, 400); }
    return out({ ok: true, to: `${base}_passkey?ok=1` }, 200, [pkCookie(base, cred)]);
  }
  return out({ error: 'Not found.' }, 404);
}

// Inside the portal, under the agent bar: a one-time offer to skip the code next time (Gregg, Dec 17: offer it after
// they're logged in). Stays hidden on a device that can't do it, and after Not Now stays away until the next sign-in.
// A pop-up in the middle of the screen (Gregg, Dec 17). The portal page turns Novak orange into its own green, so the
// main button is set to that green with white text.
// words and colors of the pop-up and its page; the admin login has its own (functions/_lib/admin-passkeys.js)
export const PK_WORDS = { kicker: 'Agent Sign-In', title: 'Skip the Code Next Time?', other: 'a texted code', home: 'the Portal', color: PORTAL_GREEN, ink: '#fff', tour: true };
// the same words in a portal's own color (tour: on a wide screen the pop-up waits until the portal's tour is done)
export const portalWords = (job) => ({ ...PK_WORDS, color: portalColor(job) });
// pin: also offer a 6-digit PIN (Dec 22): on a computer as a second button, and alone where Face ID / fingerprint can't work
export const PK_OFFER = (base, w = PK_WORDS, pin = false) => `<style>.nv-pk{box-sizing:border-box;width:min(400px,calc(100vw - 32px));max-height:calc(100dvh - 32px);margin:auto;padding:26px 22px 22px;border:0;border-radius:16px;background:#fff;color:#12161c;font:15px/1.5 Roboto,"Open Sans",Arial,sans-serif;text-align:center;box-shadow:0 20px 60px rgba(0,0,0,.4);overflow:auto}
.nv-pk::backdrop{background:rgba(10,13,18,.62)}.nv-pk [hidden]{display:none!important}.nv-pk svg{display:block;width:52px;height:52px;margin:0 auto 12px;color:${w.color}}
.nv-pk h2{margin:0 0 8px;padding:0;border:0;color:#12161c;font:700 21px/1.25 Roboto,"Open Sans",Arial,sans-serif;letter-spacing:0;text-transform:none}.nv-pk p{margin:0;color:#3d4650;font:inherit}.nv-pk p.e{margin-top:12px;color:#b3261e}
.nv-pk button{display:block;width:100%;min-height:48px;margin:10px 0 0;padding:0 18px;border-radius:999px;border:1px solid #c3cad1;background:#fff;color:#12161c;font:600 16px Roboto,"Open Sans",Arial,sans-serif;letter-spacing:0;text-transform:none;cursor:pointer}
.nv-pk button.o{margin-top:20px;background:${w.color};border-color:${w.color};color:${w.ink}}.nv-pk button:focus-visible{outline:2px solid ${w.color};outline-offset:2px}.nv-pk button[disabled]{opacity:.6}
.nv-pk a.p{display:flex;align-items:center;justify-content:center;box-sizing:border-box;width:100%;min-height:48px;margin:10px 0 0;padding:0 18px;border-radius:999px;border:1px solid #c3cad1;background:#fff;color:#12161c;font:600 16px Roboto,"Open Sans",Arial,sans-serif;text-decoration:none}
.nv-pk a.p.o{margin-top:20px;background:${w.color};border-color:${w.color};color:${w.ink}}.nv-pk a.p:focus-visible{outline:2px solid ${w.color};outline-offset:2px}</style>
<dialog class="nv-pk" data-pk aria-labelledby="nv-pk-h" aria-describedby="nv-pk-p"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8V5a2 2 0 0 1 2-2h3M16 3h3a2 2 0 0 1 2 2v3M21 16v3a2 2 0 0 1-2 2h-3M8 21H5a2 2 0 0 1-2-2v-3M8.5 9v1.2M15.5 9v1.2M12 9v3.6h-.9M8.8 15.4c1.8 1.6 4.6 1.6 6.4 0"/></svg>
<h2 id="nv-pk-h" data-pk-h>${w.title}</h2><p id="nv-pk-p" data-pk-msg role="status">Sign in on this device with your face, fingerprint, or device PIN.</p><p class="e" data-pk-err role="alert" hidden></p>
<button type="button" class="o" data-pk-add>Set Up Face ID or Fingerprint</button>${pin ? `<a class="p" data-pk-pin href="${base}_passkey#pin" hidden>Set Up a 6-Digit PIN</a>` : ''}<button type="button" data-pk-later>Not Now</button></dialog>${PK_JS(base, w)}`;
// the page behind the Face ID / Fingerprint button in the agent bar. here: this browser already has one, so there is nothing to add
// pin: the 6-digit PIN part (functions/_lib/pins.js), shown under the passkeys (Dec 22)
export function passkeyPage(base, mine, added, here, w = PK_WORDS, pin = '') {
  if (pin) w = { ...w, alt: 'set a 6-digit PIN below instead' };
  return page('Face ID & PIN', `<p class="kicker">${w.kicker}</p><h1>${added ? 'You&rsquo;re All Set' : 'Face ID, Fingerprint, and PIN'}</h1>
  <p>${added ? `Next time, sign in on this device with your face, fingerprint, or device PIN. You can still use ${w.other} too.`
    : `Sign in with your face, fingerprint, or device PIN instead of ${w.other}. It stays on your device and is never sent to this website.`}</p>
  ${mine.length ? `<ul class="keys">${mine.map((k) => `<li><span>${esc(k.device)}<small>${k.last_used ? `Last used ${when(k.last_used)}` : `Added ${when(k.created)}`}</small></span>
    <form method="post" action="${base}_passkey"><input type="hidden" name="act" value="remove"><input type="hidden" name="id" value="${k.id}"><button type="submit" class="line" aria-label="Remove ${esc(k.device)}">Remove</button></form></li>`).join('')}</ul>` : ''}
  ${added ? `<form method="get" action="${base}"><button type="submit">Go to ${w.home}</button></form>`
    : `${here && mine.length ? '' : `<div class="alt" data-pk hidden><button type="button" data-pk-add>${mine.length ? 'Add This Device' : 'Set Up Face ID or Fingerprint'}</button><p class="err" data-pk-err role="alert" hidden></p></div>`}
  <p class="help" data-pk-none hidden>This browser can&rsquo;t use Face ID or fingerprint. ${pin ? `Set a 6-digit PIN below instead, or keep signing in with ${w.other}.` : `Keep signing in with ${w.other}.`}</p>
  ${pin}
  <p class="help"><a href="${base}">&larr; Back to ${w.home}</a></p>`}${PK_JS(base, w)}`);
}
export const PK_JS = (base, w = PK_WORDS) => `<script>(function(){
var box=document.querySelector('[data-pk]'),none=document.querySelector('[data-pk-none]');if(!box)return;
var err=box.querySelector('[data-pk-err]'),add=box.querySelector('[data-pk-add]'),go=box.querySelector('[data-pk-in]'),later=box.querySelector('[data-pk-later]'),msg=box.querySelector('[data-pk-msg]'),pin=box.querySelector('[data-pk-pin]'),fin=false;
// no Face ID / fingerprint here: the page says so, and the pop-up offers only the PIN (Dec 22)
function no(){if(none)none.hidden=false;if(pin&&later){add.hidden=true;pin.hidden=false;pin.className='p o';msg.textContent='Set a 6-digit PIN for this browser, and sign in with it instead of ${w.other}.';show()}}
function done(j){fin=true;if(!msg)return void(location.href=j.to);if(pin)pin.hidden=true;box.querySelector('[data-pk-h]').innerHTML='You&rsquo;re All Set';msg.textContent='Next time, sign in on this device with your face, fingerprint, or device PIN.';add.hidden=true;later.textContent='Go to ${w.home}';later.className='o';later.focus()}
// the portal's tour starts by itself on a computer's first visit: wait until it is done
function show(){if(!later)return void(box.hidden=false);if(!box.showModal)return;var t;function seen(){try{return localStorage.getItem('novakgs-portal-tour-v1')==='1'}catch(e){return true}}
 if(${!w.tour}||matchMedia('(max-width:860px)').matches||seen())box.showModal();else t=setInterval(function(){if(seen()){clearInterval(t);box.showModal()}},500)}
var P=window.PublicKeyCredential;
if(!P||!P.isUserVerifyingPlatformAuthenticatorAvailable)return no();
P.isUserVerifyingPlatformAuthenticatorAvailable().then(function(ok){if(!ok)return no();if(pin&&matchMedia('(pointer:fine)').matches)pin.hidden=false;show()},no);
function un(s){return Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),function(c){return c.charCodeAt(0)})}
function b(x){var s='';new Uint8Array(x).forEach(function(c){s+=String.fromCharCode(c)});return btoa(s).replace(/\\+/g,'-').replace(/\\//g,'_').replace(/=+$/,'')}
function call(d){return fetch(${JSON.stringify(base)}+'_pk',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(d)}).then(function(r){return r.json().catch(function(){throw {say:'The site didn&rsquo;t answer as expected ('+r.status+'). Reload the page and try again.'}})}).then(function(j){if(j.error)throw {say:j.error};return j})}
// Dec 22: say what went wrong instead of one message for everything, and note it in the site's log so it can be fixed
var alt=${JSON.stringify(w.alt || '')}||'use ${w.other}',S={NotAllowedError:'Canceled or timed out. Try again, or '+alt+'.',
 NotSupportedError:'This device or browser can&rsquo;t make a Face ID or fingerprint key for this site. Please '+alt+'.',
 SecurityError:'This browser blocked it for this address. Open the site at novakgs.com in Chrome, Edge, or Safari and try again, or '+alt+'.',
 AbortError:'That was stopped before it finished. Try again, or '+alt+'.',
 NotReadableError:'Your device&rsquo;s sign-in (Windows Hello, Face ID, or fingerprint) didn&rsquo;t answer. Make sure it&rsquo;s set up, then try again, or '+alt+'.',
 UnknownError:'Your device&rsquo;s sign-in (Windows Hello, Face ID, or fingerprint) didn&rsquo;t answer. Make sure it&rsquo;s set up, then try again, or '+alt+'.',
 ConstraintError:'This device can&rsquo;t check your face, fingerprint, or device PIN. Set that up in its settings first, or '+alt+'.'};
function run(btn,f){btn.addEventListener('click',function(){btn.disabled=true;err.hidden=true;f().then(done).catch(function(e){btn.disabled=false;
 var n=e&&e.name||(e===0?'NoPublicKey':typeof e);if(!(e&&e.say))fetch(${JSON.stringify(base)}+'_pk',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({step:'fail',what:btn===add?'add':'sign-in',name:String(n).slice(0,40),msg:String(e&&e.message||'').slice(0,200)})}).catch(function(){});
 err.innerHTML=e&&e.say?e.say:S[n]||'That didn&rsquo;t work on this device ('+String(n).replace(/[^A-Za-z]/g,'')+'). Please try again, or '+alt+'.';err.hidden=false})})}
if(later)later.addEventListener('click',function(){box.close()});
if(later)box.addEventListener('close',function(){if(!fin)call({step:'later'}).catch(function(){})});
if(go)run(go,function(){return call({step:'login-start'}).then(function(o){return navigator.credentials.get({publicKey:{challenge:un(o.challenge),rpId:o.rpId,allowCredentials:(o.allow||[]).map(function(x){return{type:'public-key',id:un(x),transports:['internal']}}),userVerification:'required',timeout:120000}})})
 .then(function(c){var r=c.response;return call({step:'login',id:b(c.rawId),clientData:b(r.clientDataJSON),authData:b(r.authenticatorData),sig:b(r.signature)})})});
if(add)run(add,function(){var dup=function(e){if(e&&e.name==='InvalidStateError')return call({step:'here'});throw e};return call({step:'add-start'}).then(function(o){return navigator.credentials.create({publicKey:{challenge:un(o.challenge),rp:{id:o.rpId,name:'Novak Geospatial Solutions'},
 user:{id:new TextEncoder().encode(o.user),name:o.name,displayName:o.display},pubKeyCredParams:[{type:'public-key',alg:-7},{type:'public-key',alg:-257}],attestation:'none',timeout:120000,
 excludeCredentials:o.have.map(function(x){return{type:'public-key',id:un(x)}}),authenticatorSelection:{authenticatorAttachment:'platform',residentKey:'preferred',requireResidentKey:false,userVerification:'required'}}})})
 .then(function(c){var r=c.response,k=r.getPublicKey&&r.getPublicKey();return call({step:'add',id:b(c.rawId),clientData:b(r.clientDataJSON),att:b(r.attestationObject),authData:r.getAuthenticatorData?b(r.getAuthenticatorData()):'',spki:k?b(k):'',alg:r.getPublicKeyAlgorithm?r.getPublicKeyAlgorithm():0})}).catch(dup)});
})();</script>`;

// ---------------------------------------------------------------------------------------------- changes
// who: name shown in the change log. role: 'novak' (Gregg, everything) or 'admin' (agency admin: agents only, and
// never roles). Returns a short note to show on the page.
export async function applyChange(env, mode, job, f, { who, role, selfId }) {
  const d = await db(env, mode.P);
  if (!d) return 'The database is not connected.';
  const a = await getAgent(env, mode, job, f.get('id'));
  if (!a) return 'That agent was not found.';
  const act = String(f.get('act') || '');
  if (role !== 'novak') {
    if (a.role === 'admin' && a.id !== selfId) return 'Only Novak can change another agency admin.';
    if (a.id === selfId && act !== 'listings') return 'You can’t turn yourself off.';
    if (act === 'role') return 'Only Novak can change who is an agency admin.';
  }
  const all = PORTAL_LISTINGS[job] || [];
  const nameOf = (id) => (all.find((l) => l.id === id) || {}).name || id;
  let what = '';
  if (act === 'listings') {
    const allOn = f.get('all') ? 1 : 0;
    const ids = f.getAll('l').map(String).filter((id) => all.some((l) => l.id === id));
    await d.prepare(`UPDATE ${mode.P}agents SET all_listings = ?, listings = ? WHERE id = ?`).bind(allOn, JSON.stringify(ids), a.id).run();
    what = `${a.name}: ${allOn ? 'all listings' : ids.length ? ids.map(nameOf).join(', ') : 'no listings'}`;
  } else if (act === 'off' || act === 'on') {
    // turning off also bumps the sign-in number, so the agent's current sign-in ends at once
    await d.prepare(`UPDATE ${mode.P}agents SET status = ?, epoch = epoch + ? WHERE id = ?`).bind(act, act === 'off' ? 1 : 0, a.id).run();
    if (act === 'off') {
      await d.prepare(`DELETE FROM ${mode.P}passkeys WHERE portal = ? AND agent = ?`).bind(job, a.id).run();
      await d.prepare(`DELETE FROM ${mode.P}pins WHERE portal = ? AND agent = ?`).bind(job, a.id).run();
    }
    what = `${a.name}: turned ${act}`;
  } else if (act === 'role' && role === 'novak') {
    const to = a.role === 'admin' ? 'agent' : 'admin';
    await d.prepare(`UPDATE ${mode.P}agents SET role = ? WHERE id = ?`).bind(to, a.id).run();
    what = `${a.name}: ${to === 'admin' ? 'made an agency admin' : 'no longer an agency admin'}`;
  } else if (act === 'rename') {
    const nm = String(f.get('name') || '').replace(/\s+/g, ' ').trim().slice(0, 60);
    if (!nm) return 'Enter a name.';
    await d.prepare(`UPDATE ${mode.P}agents SET name = ? WHERE id = ?`).bind(nm, a.id).run();
    what = `${a.name}: renamed to ${nm}`;
  } else return 'Nothing changed.';
  await logChange(d, mode, job, who, what);
  return 'Saved. ' + what.replace(/&rsquo;/g, '’');
}

// ---------------------------------------------------------------------------------------------- agents table
// Used on Gregg's admin page (role 'novak', light admin styles) and on an agency admin's Team page.
const TZ = 'America/Chicago';
const when = (ms) => (ms ? new Date(ms).toLocaleString('en-US', { timeZone: TZ, month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'Never');
export const AGENTS_CSS = `.agt{width:100%;border-collapse:collapse;font-size:14px}.agt th{text-align:left;font:600 11px/1.2 "Roboto Mono",Consolas,monospace;letter-spacing:.1em;text-transform:uppercase;color:#5d6873;padding:10px 12px;border-bottom:1px solid #e3e7eb;background:#fafbfc}
.agt td{padding:12px;border-bottom:1px solid #e3e7eb;vertical-align:top}.agt tr:last-child td{border-bottom:0}.agt tr.off td{background:#f7f7f7;color:#7b858f}
.agt .nm{font-weight:600}.agt .mu{color:#5d6873;font-size:13px}.agt .tag{display:inline-block;font:600 10px/1 Roboto,Arial,sans-serif;letter-spacing:.1em;text-transform:uppercase;border-radius:999px;padding:4px 8px;margin-left:6px;vertical-align:1px}
.agt .tag.a{background:#e8711a;color:#12161c}.agt .tag.x{background:#dde1e5;color:#41484f}
.agt form{margin:0}.agt .ls{display:flex;flex-direction:column;gap:6px}.agt .ls label{display:flex;gap:8px;align-items:center;font-size:14px;cursor:pointer}
.agt .ls .sub{margin-left:22px;display:flex;flex-direction:column;gap:6px}.agt .ls .sub label{color:inherit}
.agt .btns{display:flex;gap:6px;flex-wrap:wrap}.agt button{border:1px solid #cfd6dd;border-radius:999px;padding:7px 12px;font:13px Roboto,Arial,sans-serif;background:#fff;color:#1d242b;cursor:pointer;white-space:nowrap}
.agt button:hover{border-color:#e8711a;color:#c25a0f}.agt button.o{background:#e8711a;border-color:#e8711a;color:#12161c;font-weight:600}.agt button.d:hover{border-color:#b3261e;color:#b3261e}
@media (max-width:760px){.agt thead{display:none}.agt tr{display:block;border-bottom:1px solid #e3e7eb}.agt td{display:block;border:0;padding:8px 12px}.agt tr:last-child{border-bottom:0}}`;
export function agentsTable(job, agents, action, { role, selfId }) {
  const all = PORTAL_LISTINGS[job] || [];
  if (!agents.length) return '<p class="mu" style="padding:14px;margin:0;color:#5d6873">No agents have signed up yet.</p>';
  const rows = agents.map((a) => {
    const fixed = role !== 'novak' && a.role === 'admin' && a.id !== selfId;   // another agency admin: Novak changes them
    const listForm = `<form method="post" action="${action}" class="ls"><input type="hidden" name="id" value="${a.id}"><input type="hidden" name="act" value="listings">
      <label><input type="checkbox" name="all" value="1" ${a.all_listings ? 'checked' : ''} ${fixed ? 'disabled' : ''} onchange="this.form.querySelectorAll('.sub input').forEach(function(i){i.disabled=this.checked}.bind(this))"> All listings, now and new</label>
      <div class="sub">${all.map((l) => `<label><input type="checkbox" name="l" value="${esc(l.id)}" ${a.all_listings || a.listings.includes(l.id) ? 'checked' : ''} ${a.all_listings || fixed ? 'disabled' : ''}> ${esc(l.name)}</label>`).join('')}</div>
      ${fixed ? '' : '<div><button type="submit" class="o">Save Listings</button></div>'}</form>`;
    const act = (v, label, cls = '') => `<form method="post" action="${action}" style="display:inline"><input type="hidden" name="id" value="${a.id}"><input type="hidden" name="act" value="${v}"><button type="submit" class="${cls}">${label}</button></form>`;
    const btns = [
      !fixed && !(role !== 'novak' && a.id === selfId) ? (a.status === 'on' ? act('off', 'Turn Off', 'd') : act('on', 'Turn On')) : '',
      role === 'novak' ? act('role', a.role === 'admin' ? 'Remove Agency Admin' : 'Make Agency Admin') : '',
    ].filter(Boolean).join('');
    return `<tr class="${a.status === 'on' ? '' : 'off'}"><td><span class="nm">${esc(a.name)}</span>${a.role === 'admin' ? '<span class="tag a">Agency Admin</span>' : ''}${a.status === 'on' ? '' : '<span class="tag x">Off</span>'}
      <div class="mu"><a href="tel:${esc(a.phone)}" style="color:inherit">${esc(showPhone(a.phone))}</a></div>${a.email ? `<div class="mu"><a href="mailto:${esc(a.email)}" style="color:inherit">${esc(a.email)}</a></div>` : ''}<div class="mu">Joined ${when(a.created)}</div></td>
      <td><div>${when(a.last_seen)}</div><div class="mu">${a.visits || 0} visit${a.visits === 1 ? '' : 's'}</div></td>
      <td>${listForm}</td><td><div class="btns">${btns}</div></td></tr>`;
  }).join('');
  return `<table class="agt"><thead><tr><th>Agent</th><th>Last Visit</th><th>Listings They See</th><th></th></tr></thead><tbody>${rows}</tbody></table>`;
}
export function logList(log) {
  if (!log.length) return '<p class="mu" style="padding:14px;margin:0;color:#5d6873">No changes yet.</p>';
  return `<ul style="list-style:none;margin:0;padding:8px 14px">${log.map((x) => `<li style="padding:5px 0;font-size:13px"><span style="color:#5d6873;margin-right:8px">${when(x.ts)}</span><b>${esc(x.who)}</b> · ${esc(x.what)}</li>`).join('')}</ul>`;
}

function teamPage(job, base, me, agents, note) {
  const co = AGENT_PORTALS[job].company;
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow"><title>Team &amp; Listings | Novak Geospatial Solutions</title><link rel="icon" href="/favicon.ico" sizes="any">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Roboto:wght@400;500;600;700&family=Roboto+Mono:wght@400;500&display=swap">
<style>body{margin:0;background:#f4f6f8;color:#1d242b;font-family:Roboto,"Segoe UI",system-ui,Arial,sans-serif;-webkit-font-smoothing:antialiased}
.band{background:#0a0d12;border-bottom:4px solid #e8711a;color:#eef1f3}.band .in{max-width:1100px;margin:0 auto;padding:12px 18px;display:flex;align-items:center;gap:14px;flex-wrap:wrap}
.band img{height:42px}.band .sp{flex:1}.band a.btn{color:#e6eaee;text-decoration:none;border:1px solid rgba(255,255,255,.22);border-radius:999px;padding:8px 14px;font-size:14px}
.band a.btn:hover{border-color:#e8711a;color:#e8711a}main{max-width:1100px;margin:0 auto;padding:22px 18px 60px}h1{margin:0 0 4px;font-size:24px}
.sub{color:#5d6873;margin:0 0 18px;font-size:14px;line-height:1.5}.note{background:#eef8f0;border:1px solid #a8d9b2;border-radius:10px;padding:12px 14px;font-size:14px;margin:0 0 18px}
.card{background:#fff;border:1px solid #e3e7eb;border-radius:12px;overflow:hidden}.test{display:inline-block;background:#fff3cd;border:1px solid #e6c76a;border-radius:999px;padding:3px 10px;font-size:12px;margin-left:8px;vertical-align:3px}
${AGENTS_CSS}</style></head><body>
<div class="band"><div class="in"><img src="/logo-dark.png" alt="Novak Geospatial Solutions"><span class="sp"></span><a class="btn" href="${base}">&larr; Back to the Portal</a><a class="btn" href="${base}_signout">Sign Out</a></div></div>
<main><h1>Team &amp; Listings${me.mode.test ? '<span class="test">Test copy</span>' : ''}</h1>
<p class="sub">${esc(co)} · Signed in as ${esc(me.name)}, agency admin.<br>Pick which listings each agent sees in the portal, and turn an agent off to sign them out right away.
New agents see all listings until you untick some. Agents sign up from the portal link with their cell phone.</p>
${note ? `<p class="note">${esc(note)}</p>` : ''}
<div class="card">${agentsTable(job, agents, `${base}_team`, { role: 'admin', selfId: me.id })}</div>
<p class="sub" style="margin-top:14px">Listing pages are made for buyers, so anyone with a listing page&rsquo;s own address can still open it. This only sets which listings show in each agent&rsquo;s portal.</p>
</main></body></html>`;
  return new Response(html, { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' } });
}

// ---------------------------------------------------------------------------------------------- the Novak app
// The Novak app (functions/app/api) signs agents in with this same table, code and cookie, so an agent has one account
// for the portal and the app. Nothing above changes; these are the same helpers, shared.
export const APP_AGENTS = { db, sign, sessionCookie, sendCode, sha, getAgent, logChange, safeEqual, cookieOf, clearCookie,
  CODE_MIN, CODE_TRIES, SESSION_DAYS };
