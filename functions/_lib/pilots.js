// Independent Pilot Network sign-ups (Gregg, Dec 18 2026; reworked Dec 19 2026 to screen for 1099 independent contractors).
// /pilots/ explains the network; /pilots/sign-up/ is the form. A pilot gives their name, email, cell, the states and
// counties they'll fly in (state first, then counties from Gregg's list in US_AREAS), and a copy of their FAA Part 107 certificate (JPG, PNG, PDF, HEIC, WEBP).
// Gregg reviews every sign-up on his admin page at /clients/admin/pilots/ ("ideally i want to be able to access it from
// my /admin page"). Nothing about a sign-up is ever served to the public.
//
// Data:
//   D1 (NOVAK_DB)      table pilot_signups: one row per sign-up (name, contact, areas as JSON, file info, status, notes).
//   R2 (CLIENT_DATA)   _pilots/<id>/part107.<ext>: the certificate file. Keys starting with _ are never served by the
//                      public client routes; the file opens only through the admin route, for a signed-in admin.
// Test copy (any address other than novakgs.com, such as a pages.dev preview) keeps sign-ups in pilot_test_signups and
// files under _pilots_test/, so trying the preview never mixes with real sign-ups.
import { US_AREAS } from './us-areas.js';

export const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_AREAS = 300;
const MIN_FILL_MS = 3000;
const PER_HOUR = 5;                       // sign-ups from one address per hour
export const STATUSES = ['New', 'Reviewed', 'Approved', 'Not a Fit'];
export const INS_TYPES = ['Hull (Drone and Equipment)', 'Other'];
export const ENTITIES = ['Single-Member LLC', 'Multi-Member LLC', 'S-Corp or C-Corp', 'Partnership', 'Sole Proprietor'];
const MI_ENTITIES = ['Single-Member LLC', 'Multi-Member LLC', 'S-Corp or C-Corp', 'Partnership'];
export const TAX = { FEIN: 'Has (or applied for) a FEIN', 'Schedule C': 'No FEIN; filed a business or self-employment return (e.g., Schedule C) for drone work last year', Neither: 'Neither' };
export const LIABILITY = { Yes: 'Yes, at least $1,000,000', Willing: 'Willing to obtain before first mission', No: 'No' };
const OK_ANS = ['Yes', 'No', 'Will obtain'], MI_ANS = ['Yes', 'No', 'Will provide'];
// the optional files a pilot can add beside the Part 107 certificate
export const EXTRA_FILES = { wcCoi: 'Workers’ Comp COI', libCoi: 'Liability COI', okAff: 'Oklahoma Affidavit of Exempt Status' };
// what Gregg ticks on the admin page once a document is in hand
export const DOC_CHECKS = { p107: 'Part 107 checked', ica: 'Signed Independent Contractor Agreement', w9: 'W-9', coi: 'Liability COI naming BUCK2NINETY LLC d/b/a Novak Geospatial Solutions as Additional Insured',
  wc: 'Workers’ Comp COI', ok: 'Oklahoma Affidavit of Exempt Status', mi: 'Michigan WC-337 or Workers’ Comp COI' };
export const SOFTWARE = ['DJI Terra', 'Pix4D', 'Agisoft Metashape', 'DroneDeploy', 'ArcGIS Reality or Drone2Map', 'WebODM or OpenDroneMap',
  'Propeller', 'Other', 'I Don’t Process Data'];
const RTK = ['Yes', 'Sometimes', 'No'], YN = ['Yes', 'No'];
export const DELIVER = { 'Raw data only': 'Raw data only', 'Raw data plus processing': 'Raw data plus orthos and elevations (added flat fee)', 'Either': 'Either, depending on the mission' };

const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const sha = async (s) => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
export const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function pilotMode(env, request) {
  const host = new URL(request.url).hostname;
  const live = host === 'novakgs.com' || host === 'www.novakgs.com';
  return { live, table: live ? 'pilot_signups' : 'pilot_test_signups', prefix: live ? '_pilots/' : '_pilots_test/',
    on: !!(env.NOVAK_DB && env.CLIENT_DATA) };
}

const ready = {};
export async function pilotDb(env, mode) {
  const d = env.NOVAK_DB;
  if (!d) return null;
  if (!ready[mode.table]) {
    await d.batch([
      d.prepare(`CREATE TABLE IF NOT EXISTS ${mode.table} (id TEXT PRIMARY KEY, ts INTEGER, name TEXT, email TEXT, phone TEXT,
        areas TEXT, file_key TEXT, file_name TEXT, file_type TEXT, file_size INTEGER, status TEXT, notes TEXT, iph TEXT,
        updated INTEGER)`),
      d.prepare(`CREATE INDEX IF NOT EXISTS ${mode.table}_ts ON ${mode.table} (ts)`),
      d.prepare(`CREATE INDEX IF NOT EXISTS ${mode.table}_iph ON ${mode.table} (iph, ts)`),
    ]);
    // answers added Dec 18 2026 (insurance, RTK, rover, software, what they deliver), kept as JSON
    try { await d.prepare(`ALTER TABLE ${mode.table} ADD COLUMN details TEXT`).run(); } catch { /* already there */ }
    // documents Gregg has ticked as received (Dec 19 2026), kept as JSON
    try { await d.prepare(`ALTER TABLE ${mode.table} ADD COLUMN checks TEXT`).run(); } catch { /* already there */ }
    ready[mode.table] = true;
  }
  return d;
}

// ---------------------------------------------------------------------------------------------- checks
export function normPhone(s) {
  let d = String(s || '').replace(/\D/g, '');
  if (d.length === 11 && d[0] === '1') d = d.slice(1);
  if (!/^[2-9]\d{2}[2-9]\d{6}$/.test(d)) return '';
  return '+1' + d;
}
export const showPhone = (p) => { const d = String(p || '').replace(/^\+1/, ''); return d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : p; };

// areas arrive as a JSON list of "WI|Dane County"; anything not on Gregg's list (US_AREAS) is dropped
export function cleanAreas(raw) {
  let list;
  try { list = JSON.parse(String(raw || '[]')); } catch { return []; }
  if (!Array.isArray(list)) return [];
  const out = new Set();
  for (const item of list.slice(0, MAX_AREAS * 2)) {
    const [st, county] = String(item).split('|');
    const S = US_AREAS[st];
    if (!S) continue;
    if (county && S.c.includes(county)) out.add(`${st}|${county}`);   // counties only (Gregg: no whole-state option)
  }
  return [...out].slice(0, MAX_AREAS);
}

// "Wisconsin: Dane County, Iowa County · Iowa (whole state)"
export function areasText(areas) {
  const by = {};
  for (const a of areas) {
    const [st, c] = a.split('|');
    (by[st] = by[st] || []).push(c || '*');
  }
  return Object.keys(by).sort((a, b) => (US_AREAS[a]?.name || a).localeCompare(US_AREAS[b]?.name || b)).map((st) => {
    const name = US_AREAS[st] ? US_AREAS[st].name : st;
    return by[st].includes('*') ? `${name} (whole state)` : `${name}: ${by[st].sort().join(', ')}`;
  });
}

// the file's first bytes decide its type, not its name
export function sniff(bytes) {
  const b = bytes, s = (i, n) => String.fromCharCode(...b.slice(i, i + n));
  if (s(0, 5) === '%PDF-') return { ext: 'pdf', type: 'application/pdf' };
  if (b[0] === 0x89 && s(1, 3) === 'PNG') return { ext: 'png', type: 'image/png' };
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { ext: 'jpg', type: 'image/jpeg' };
  if (s(0, 4) === 'RIFF' && s(8, 4) === 'WEBP') return { ext: 'webp', type: 'image/webp' };
  if (s(4, 4) === 'ftyp' && ['heic', 'heix', 'hevc', 'heim', 'heis', 'mif1', 'msf1'].includes(s(8, 4))) return { ext: 'heic', type: 'image/heic' };
  return null;
}

class UserError extends Error {}
const json = (body, status = 200) => new Response(JSON.stringify(body), { status,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow' } });

// ---------------------------------------------------------------------------------------------- POST /api/pilot-signup
export async function handleSignup(request, env) {
  const mode = pilotMode(env, request);
  const url = new URL(request.url);
  const origin = request.headers.get('Origin');
  if (origin && origin !== url.origin) return json({ ok: false, error: 'Not allowed.' }, 403);
  if (!mode.on) return json({ ok: false, error: 'Sign-up isn’t available right now. Please email info@novakgs.com instead.' }, 503);
  try {
    const fd = await request.formData();
    const str = (k, max) => String(fd.get(k) || '').trim().slice(0, max);
    // quiet drop for bots: the hidden field is filled, or the form was sent too fast to have been read
    const started = Number(str('t', 20));
    if (str('website', 200) || !(started > 0) || Date.now() - started < MIN_FILL_MS) return json({ ok: true });

    const name = str('name', 120).replace(/\s+/g, ' ');
    const email = str('email', 160).toLowerCase();
    const phone = normPhone(str('phone', 40));
    const areas = cleanAreas(fd.get('areas'));
    const file = fd.get('cert');
    const missing = [];
    if (name.length < 2) missing.push('your name');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) missing.push('a valid email');
    if (!phone) missing.push('a valid US cell number');
    if (!areas.length) missing.push('at least one county');
    const one = (k, list) => (list.includes(str(k, 60)) ? str(k, 60) : '');
    const many = (k, list) => [...new Set(fd.getAll(k).map(String))].filter((v) => list.includes(v));
    const yes = (k) => str(k, 10) === 'yes';
    const states = new Set(areas.map((a) => a.split('|')[0]));
    let site = str('bizUrl', 300);
    if (site && !/^https?:\/\//i.test(site)) site = 'https://' + site;
    try { if (site) { const u = new URL(site); site = /^https?:$/.test(u.protocol) && u.hostname.includes('.') ? u.href : ''; } } catch { site = ''; }
    const details = {
      form: 2,
      business: str('business', 120).replace(/\s+/g, ' '),
      entity: one('entity', ENTITIES),
      tax: Object.keys(TAX).includes(str('tax', 20)) ? str('tax', 20) : '',
      url: site,
      independent: yes('independent'),
      zip: (str('zip', 10).match(/^(\d{5})(-?\d{4})?$/) || [])[1] || '',
      helpers: one('helpers', YN), soloAttest: false, wcAttest: false,
      liability: Object.keys(LIABILITY).includes(str('liability', 20)) ? str('liability', 20) : '',
      addlInsured: yes('addlInsured'),
      insType: many('insType', INS_TYPES), insOther: '',
      okAffidavit: '', okExpires: '', miExclusion: '',
      rtk: one('rtk', RTK), rover: one('rover', YN),
      software: many('software', SOFTWARE), softOther: '',
      deliver: Object.keys(DELIVER).includes(str('deliver', 60)) ? str('deliver', 60) : '',
      ack: yes('ack'),
      files: {},
    };
    if (details.helpers === 'No') details.soloAttest = yes('soloAttest');
    if (details.helpers === 'Yes') details.wcAttest = yes('wcAttest');
    if (details.insType.includes('Other')) details.insOther = str('insOther', 120);
    if (details.software.includes('Other')) details.softOther = str('softOther', 120);
    if (states.has('OK')) {
      details.okAffidavit = one('okAffidavit', OK_ANS);
      details.okExpires = /^\d{4}-\d{2}-\d{2}$/.test(str('okExpires', 10)) ? str('okExpires', 10) : '';
    }
    if (states.has('MI') && MI_ENTITIES.includes(details.entity)) details.miExclusion = one('miExclusion', MI_ANS);
    if (!details.zip) missing.push('your 5-digit home base ZIP code');
    if (details.business.length < 2) missing.push('your legal business name');
    if (!details.entity) missing.push('your business entity type');
    if (!details.tax) missing.push('your tax ID or business filing answer');
    if (!details.independent) missing.push('the independent business confirmation');
    if (!details.helpers) missing.push('whether you have employees or paid helpers');
    else if (details.helpers === 'No' && !details.soloAttest) missing.push('the solo operator confirmation');
    else if (details.helpers === 'Yes' && !details.wcAttest) missing.push('the workers’ comp confirmation');
    if (!details.liability) missing.push('your liability insurance answer');
    if (!details.rtk) missing.push('whether you fly RTK-fixed');
    if (!details.rover) missing.push('whether you have a GNSS rover');
    if (!details.software.length) missing.push('your processing software');
    if (!details.deliver) missing.push('what you’d like to deliver');
    if (!file || typeof file === 'string' || !file.size) missing.push('a copy of your Part 107 certificate');
    if (!details.ack) missing.push('the independent contractor acknowledgement');
    if (missing.length) throw new UserError(`Please add ${missing.join(', ')}.`);
    // every file is checked before anything is saved
    const uploads = [['cert', file]];
    for (const k of Object.keys(EXTRA_FILES)) {
      if (k === 'wcCoi' && details.helpers !== 'Yes') continue;
      if (k === 'okAff' && !states.has('OK')) continue;
      const f = fd.get(k);
      if (f && typeof f !== 'string' && f.size) uploads.push([k, f]);
    }
    const staged = [];
    for (const [k, f] of uploads) {
      const label = k === 'cert' ? 'Your Part 107 certificate' : `Your ${EXTRA_FILES[k]}`;
      if (f.size > MAX_FILE_BYTES) throw new UserError(`${label} is over 10 MB. Please send a smaller photo or PDF.`);
      const bytes = new Uint8Array(await f.arrayBuffer());
      const kind = sniff(bytes);
      if (!kind) throw new UserError(`${label} has to be a JPG, PNG, HEIC, WEBP, or PDF.`);
      staged.push({ k, bytes, kind, original: String(f.name || '').replace(/[^\w .()-]/g, '').slice(0, 120) || `${k}.${kind.ext}` });
    }

    const d = await pilotDb(env, mode);
    const ip = request.headers.get('CF-Connecting-IP') || '';
    const iph = (await sha('novak-pilots:' + ip)).slice(0, 24);
    const recent = await d.prepare(`SELECT COUNT(*) AS n FROM ${mode.table} WHERE iph = ? AND ts > ?`).bind(iph, Date.now() - 3600e3).first();
    if (recent && recent.n >= PER_HOUR) throw new UserError('Too many sign-ups from this connection. Please try again in an hour, or email info@novakgs.com.');

    const id = crypto.randomUUID();
    let cert = null;
    for (const u of staged) {
      const key = `${mode.prefix}${id}/${u.k === 'cert' ? 'part107' : u.k}.${u.kind.ext}`;
      await env.CLIENT_DATA.put(key, u.bytes, { httpMetadata: { contentType: u.kind.type }, customMetadata: { original: u.original } });
      const info = { key, name: u.original, type: u.kind.type, size: u.bytes.length };
      if (u.k === 'cert') cert = info; else details.files[u.k] = info;
    }
    const now = Date.now();
    await d.prepare(`INSERT INTO ${mode.table} (id, ts, name, email, phone, areas, file_key, file_name, file_type, file_size, status, notes, iph, updated, details, checks)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'New', '', ?, ?, ?, '{}')`)
      .bind(id, now, name, email, phone, JSON.stringify(areas), cert.key, cert.name, cert.type, cert.size, iph, now, JSON.stringify(details)).run();
    return json({ ok: true, test: !mode.live });
  } catch (err) {
    if (err instanceof UserError) return json({ ok: false, error: err.message }, 400);
    return json({ ok: false, error: 'Something went wrong on our end, and your sign-up wasn’t saved. Please try again, or email info@novakgs.com.' }, 500);
  }
}

export function checkStatus(env, request) {
  const mode = pilotMode(env, request);
  return json({ ok: mode.on, live: mode.live, NOVAK_DB: !!env.NOVAK_DB, CLIENT_DATA: !!env.CLIENT_DATA, ADMIN_PASSWORD: !!env.ADMIN_PASSWORD });
}

// ---------------------------------------------------------------------------------------------- admin
const fmt = (ms) => new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', month: 'short', day: 'numeric', year: 'numeric',
  hour: 'numeric', minute: '2-digit' }).format(new Date(ms));
const size = (n) => n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;

const parse = (raw) => { try { return JSON.parse(raw || '{}') || {}; } catch { return {}; } };
const ymd = (iso) => { const [y, m, dd] = iso.split('-').map(Number); return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(Date.UTC(y, m - 1, dd)); };
const todayIso = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago' }).format(new Date());

// the answers as short lines for the admin pages
function detailLines(raw) {
  const x = parse(raw);
  const list = (arr, other) => (arr || []).map((t) => (t === 'Other' && other ? `Other (${other})` : t)).join(', ');
  const L = { Business: x.business || '—' };
  if (x.form === 2) {
    Object.assign(L, { 'Entity Type': x.entity || '—', 'Tax Filing': TAX[x.tax] || '—', Website: x.url || '—', 'Home Base ZIP': x.zip || '—',
      'Employees or Paid Helpers': x.helpers || '—', '$1M Liability': LIABILITY[x.liability] || '—',
      'Additional Insured COI': x.addlInsured ? 'Can provide before first mission' : 'Not confirmed',
      'Other Coverage': list(x.insType, x.insOther) || 'None listed' });
    if (x.okAffidavit) L['Oklahoma Affidavit'] = x.okAffidavit + (x.okExpires ? `, expires ${ymd(x.okExpires)}` : '');
    if (x.miExclusion) L['Michigan WC-337 or COI'] = x.miExclusion;
  } else {
    // sign-ups from the first version of the form
    const ins = x.insured === 'Yes' ? `Yes: ${list(x.insType, x.insOther)}` : (x.insured || '—');
    Object.assign(L, { 'Home ZIP': x.zip || '—', Insurance: ins });
  }
  Object.assign(L, { 'RTK-Fixed': x.rtk || '—', 'GNSS Rover': x.rover || '—', Software: list(x.software, x.softOther) || '—', Delivers: DELIVER[x.deliver] || '—' });
  return L;
}

// Compliance check: what the pilot has met, what's still to come before a paid mission, and what stops them.
// Their answers decide most rows; the documents Gregg ticks as received (checks) finish the rest.
export function compliance(row) {
  const x = parse(row.details), c = parse(row.checks);
  let areas = []; try { areas = JSON.parse(row.areas || '[]'); } catch { /* none */ }
  const st = new Set(areas.map((a) => a.split('|')[0]));
  const items = [];
  const add = (label, state, note, check) => items.push({ label, state, note, check });
  const got = (k) => (c[k] ? `You ticked it ${fmt(c[k]).replace(/,? \d+:\d+.*$/, '')}` : '');
  add('Part 107 Certificate', c.p107 ? 'met' : 'pending', got('p107') || 'Uploaded. Open it, check it, then tick Checked.', 'p107');
  if (x.form !== 2) {
    add('Independent Contractor Screening', 'fail', 'Signed up on the older form, before these questions were asked.');
  } else {
    add('Independent Business', x.independent ? 'met' : 'fail', x.independent ? 'Confirmed their own business, own aircraft and equipment, and multiple clients.' : 'Not confirmed.');
    add('Legal Business Name and Entity', x.business && x.entity ? 'met' : 'fail', [x.business, x.entity].filter(Boolean).join(' · ') || 'Missing.');
    add('FEIN or Business Tax Filing', x.tax === 'FEIN' || x.tax === 'Schedule C' ? 'met' : 'fail',
      x.tax === 'FEIN' ? 'Has, or has applied for, a FEIN.' : x.tax === 'Schedule C' ? 'No FEIN, but filed a business or self-employment return for drone work last year.'
        : 'Answered Neither. Needs manual review before onboarding, since an SSN alone doesn’t meet Wisconsin’s FEIN requirement.');
    if (x.helpers === 'No') add('Solo Operator', x.soloAttest ? 'met' : 'fail', x.soloAttest ? 'Confirmed no employees, and no paid helper or visual observer without a workers’ comp COI in advance.' : 'Not confirmed.');
    else if (x.helpers === 'Yes') add('Workers’ Comp COI', c.wc ? 'met' : 'pending', got('wc') || (x.files && x.files.wcCoi ? 'Has employees or paid helpers. A COI was uploaded; check it, then tick it.' : 'Has employees or paid helpers. A COI is required before any mission.'), 'wc');
    else add('Solo Operator or Workers’ Comp', 'fail', 'Not answered.');
    add('$1M Liability Insurance', x.liability === 'Yes' ? 'met' : x.liability === 'Willing' ? 'pending' : 'fail',
      x.liability === 'Yes' ? 'Says they carry at least $1,000,000. Their COI will confirm it.' : x.liability === 'Willing' ? 'Says they’ll get it before the first mission.' : 'Says they don’t carry it.');
    add('Additional Insured COI', c.coi ? 'met' : x.addlInsured ? 'pending' : 'fail', got('coi') || (!x.addlInsured ? 'Didn’t confirm they can name BUCK2NINETY LLC d/b/a Novak Geospatial Solutions as Additional Insured.'
      : x.files && x.files.libCoi ? 'A liability COI was uploaded. Check that it names BUCK2NINETY LLC d/b/a Novak Geospatial Solutions as Additional Insured, then tick it.' : 'Says they can provide it before the first mission.'), 'coi');
    if (st.has('OK')) {
      const a = x.okAffidavit, expired = x.okExpires && x.okExpires < todayIso();
      add('Oklahoma Affidavit of Exempt Status', expired ? 'fail' : c.ok ? 'met' : a === 'No' ? 'fail' : 'pending',
        expired ? `Expired ${ymd(x.okExpires)}.` : got('ok') || (a === 'Yes' ? `Says they hold one${x.okExpires ? `, good until ${ymd(x.okExpires)}` : ''}.${x.files && x.files.okAff ? ' A copy was uploaded; check it, then tick it.' : ''}`
          : a === 'Will obtain' ? 'Says they’ll get one before the first Oklahoma mission.' : a === 'No' ? 'Says they don’t hold one. Settle this before any Oklahoma mission.' : 'Not answered.'), 'ok');
    }
    if (st.has('MI') && MI_ENTITIES.includes(x.entity)) {
      const a = x.miExclusion;
      add('Michigan WC-337 or Workers’ Comp COI', c.mi ? 'met' : a === 'No' ? 'fail' : 'pending',
        got('mi') || (a === 'Yes' ? 'Says they hold one.' : a === 'Will provide' ? 'Says they’ll provide one before the first Michigan mission.' : a === 'No' ? 'Says they don’t hold either. Settle this before any Michigan mission.' : 'Not answered.'), 'mi');
    }
    add('1099 Acknowledgement', x.ack ? 'met' : 'fail', x.ack ? 'Confirmed this is an independent contractor relationship, not employment.' : 'Not confirmed.');
  }
  add('Signed Independent Contractor Agreement', c.ica ? 'met' : 'pending', got('ica') || 'Required before any paid mission.', 'ica');
  add('W-9', c.w9 ? 'met' : 'pending', got('w9') || 'Required before any paid mission.', 'w9');
  const n = (k) => items.filter((i) => i.state === k).length;
  const fail = n('fail'), pending = n('pending'), met = n('met');
  const grade = fail ? { tone: 'fail', label: 'Needs Review' } : pending ? { tone: 'pending', label: 'In Progress' } : { tone: 'met', label: 'Meets Requirements' };
  return { items, met, pending, fail, total: items.length, grade };
}
const TONE = { met: ['#1e6b34', '#e3f3e7', 'Met'], pending: ['#7a4f00', '#fff1d6', 'Pending'], fail: ['#9f1d24', '#fde6e8', 'Not Met'] };
const chip = (tone, text) => `<span style="display:inline-block;white-space:nowrap;font-weight:600;font-size:13px;line-height:1;padding:6px 10px;border-radius:999px;color:${TONE[tone][0]};background:${TONE[tone][1]}">${esc(text || TONE[tone][2])}</span>`;

// the count of new sign-ups for the admin home
export async function pilotSummary(env, request) {
  const mode = pilotMode(env, request);
  const d = await pilotDb(env, mode);
  if (!d) return null;
  const r = await d.prepare(`SELECT COUNT(*) AS n, SUM(status = 'New') AS fresh, MAX(ts) AS last FROM ${mode.table}`).first();
  return { total: r?.n || 0, fresh: r?.fresh || 0, last: r?.last || 0, live: mode.live };
}

export function pilotHomeBlock(s) {
  if (!s) return '';
  return `<h2>Independent Pilot Sign-Ups</h2><p class="sub">Part 107 pilots who signed up at novakgs.com/pilots/sign-up/${s.live ? '' : ' (test copy: these are sign-ups sent from this preview address only)'}.</p>
  <div class="card"><table><tbody><tr><td><b>${s.total} sign-up${s.total === 1 ? '' : 's'}</b><div class="muted">${s.fresh} new${s.last ? ' · last one ' + esc(fmt(s.last)) : ''}</div></td>
  <td><div class="acts"><a class="pill o" href="/clients/admin/pilots/">Review Sign-Ups</a></div></td></tr></tbody></table></div>`;
}

// /clients/admin/pilots/...   (the caller has already checked the admin cookie)
export async function pilotAdminRoute(request, env, rest, { shell, cookie, redirect, plain }) {
  const mode = pilotMode(env, request);
  const d = await pilotDb(env, mode);
  const url = new URL(request.url);
  if (!d || !env.CLIENT_DATA) return shell('Pilot Sign-Ups', '<h1>Pilot Sign-Ups</h1><p class="note">Sign-ups need the NOVAK_DB database and the CLIENT_DATA bucket, and one of them is missing here.</p>', cookie);
  const id = rest[0] || '';
  if (id && !/^[0-9a-f-]{36}$/.test(id)) return plain(404, 'Not found.');
  const row = id ? await d.prepare(`SELECT * FROM ${mode.table} WHERE id = ?`).bind(id).first() : null;
  if (id && !row) return plain(404, 'Not found.');

  const dx = row ? parse(row.details) : {};
  const files = row ? { cert: { key: row.file_key, name: row.file_name, type: row.file_type, size: row.file_size }, ...(dx.files || {}) } : {};
  const FILE_LABEL = { cert: 'Part 107', ...EXTRA_FILES };

  // a pilot's files, for a signed-in admin only
  if (row && rest[1] === 'file' && request.method === 'GET') {
    const which = url.searchParams.get('f') || 'cert';
    const info = Object.prototype.hasOwnProperty.call(files, which) ? files[which] : null;
    if (!info) return plain(404, 'Not found.');
    const o = await env.CLIENT_DATA.get(info.key);
    if (!o) return plain(404, 'The file is missing.');
    const dl = url.searchParams.get('dl') === '1';
    const fname = `${row.name.replace(/[^\w -]/g, '').trim() || 'pilot'} - ${FILE_LABEL[which].replace(/[^\w -]/g, '')}.${info.key.split('.').pop()}`;
    return new Response(o.body, { headers: { 'Content-Type': info.type || 'application/octet-stream',
      'Content-Disposition': `${dl ? 'attachment' : 'inline'}; filename="${fname}"`, 'Cache-Control': 'private, no-store',
      'X-Robots-Tag': 'noindex, nofollow', 'X-Content-Type-Options': 'nosniff',
      'Set-Cookie': cookie } });
  }
  if (row && request.method === 'POST') {
    const origin = request.headers.get('Origin');
    if (origin && origin !== url.origin) return plain(403, 'Not allowed.');
    const f = await request.formData();
    if (rest[1] === 'delete') {
      await Promise.all(Object.values(files).filter((x) => x && x.key).map((x) => env.CLIENT_DATA.delete(x.key)));
      await d.prepare(`DELETE FROM ${mode.table} WHERE id = ?`).bind(id).run();
      return redirect(`/clients/admin/pilots/?m=${encodeURIComponent(`${row.name}'s sign-up and files are deleted.`)}`, [cookie]);
    }
    if (rest[1] === 'save') {
      const status = STATUSES.includes(String(f.get('status'))) ? String(f.get('status')) : row.status;
      const notes = String(f.get('notes') || '').slice(0, 2000);
      const old = parse(row.checks), checks = {};
      for (const k of Object.keys(DOC_CHECKS)) if (f.get(`c_${k}`) === '1') checks[k] = old[k] || Date.now();
      await d.prepare(`UPDATE ${mode.table} SET status = ?, notes = ?, checks = ?, updated = ? WHERE id = ?`).bind(status, notes, JSON.stringify(checks), Date.now(), id).run();
      return redirect(`/clients/admin/pilots/${id}/?m=${encodeURIComponent('Saved.')}`, [cookie]);
    }
    return plain(404, 'Not found.');
  }
  if (request.method !== 'GET') return plain(405, 'Not allowed.');
  const m = url.searchParams.get('m');
  const flash = m ? `<p class="note ok">${esc(m)}</p>` : '';
  const testNote = mode.live ? '' : '<p class="note">This is the test copy on a preview address. These sign-ups and files are kept apart from the live ones.</p>';

  if (row) {
    const areas = areasText(JSON.parse(row.areas || '[]'));
    const isImg = (row.file_type || '').startsWith('image/') && row.file_type !== 'image/heic';
    const fileUrl = `/clients/admin/pilots/${id}/file`;
    const preview = isImg ? `<a href="${fileUrl}" target="_blank" rel="noopener"><img src="${fileUrl}" alt="Part 107 certificate" style="display:block;max-width:100%;max-height:560px;margin:0 auto"></a>`
      : row.file_type === 'application/pdf' ? `<iframe src="${fileUrl}" title="Part 107 certificate" style="width:100%;height:560px;border:0"></iframe>`
      : '<p class="muted" style="padding:14px">This browser may not show HEIC photos. Use Download to open it.</p>';
    const opts = STATUSES.map((s) => `<option${s === row.status ? ' selected' : ''}>${s}</option>`).join('');
    const C = compliance(row), ticks = parse(row.checks);
    const reqRows = C.items.map((i) => `<tr><td><b>${esc(i.label)}</b><div class="muted">${esc(i.note)}</div></td><td>${chip(i.state)}</td>
      <td>${i.check ? `<label style="display:flex;gap:8px;align-items:center;white-space:nowrap;cursor:pointer"><input type="checkbox" form="sv" name="c_${i.check}" value="1"${ticks[i.check] ? ' checked' : ''} style="width:18px;height:18px"> ${i.check === 'p107' ? 'Checked' : 'Received'}</label>` : ''}</td></tr>`).join('');
    const fileRows = Object.entries(files).filter(([, v]) => v && v.key).map(([k, v]) => {
      const u = `${fileUrl}${k === 'cert' ? '' : `?f=${k}`}`, sep = k === 'cert' ? '?' : '&';
      return `<tr><th>${esc(FILE_LABEL[k])}</th><td>${esc(v.name)} <span class="muted">(${size(v.size)})</span><div class="acts" style="justify-content:flex-start;margin-top:8px"><a class="pill o" href="${u}" target="_blank" rel="noopener">Open</a><a class="pill" href="${u}${sep}dl=1">Download</a></div></td></tr>`;
    }).join('');
    const line = (k, v) => (k === 'Website' && /^https?:\/\//.test(v) ? `<a href="${esc(v)}" target="_blank" rel="noopener noreferrer nofollow">${esc(v)}</a>` : esc(v));
    const body = `<p class="muted"><a href="/clients/admin/pilots/">← All Pilot Sign-Ups</a></p>${testNote}${flash}
    <h1>${esc(row.name)}</h1><p class="sub">Signed up ${esc(fmt(row.ts))} Central</p>
    <div class="card" style="margin-bottom:18px"><div style="display:flex;flex-wrap:wrap;gap:12px;align-items:center;justify-content:space-between;padding:14px 14px 4px">
      <div><b style="font-size:18px">Compliance Check</b><div class="muted">${C.met} of ${C.total} met${C.pending ? ` · ${C.pending} pending` : ''}${C.fail ? ` · ${C.fail} not met` : ''}. Tick each document once you have it, then Save.</div></div>${chip(C.grade.tone, C.grade.label)}</div>
      <table><thead><tr><th>Requirement</th><th>Status</th><th></th></tr></thead><tbody>${reqRows}</tbody></table>
      <div class="acts" style="justify-content:flex-start;padding:0 14px 14px"><button class="pill o" type="submit" form="sv">Save</button></div></div>
    <div class="two">
      <div class="card"><table><tbody>
        <tr><th>Email</th><td><a href="mailto:${esc(row.email)}">${esc(row.email)}</a></td></tr>
        <tr><th>Cell</th><td><a href="tel:${esc(row.phone)}">${esc(showPhone(row.phone))}</a> · <a href="sms:${esc(row.phone)}">Text</a></td></tr>
        <tr><th>Flies In</th><td>${areas.map((a) => `<div>${esc(a)}</div>`).join('') || '—'}</td></tr>
        ${Object.entries(detailLines(row.details)).map(([k, v]) => `<tr><th>${k}</th><td>${line(k, v)}</td></tr>`).join('')}
        ${fileRows}
      </tbody></table>
      <form id="sv" method="post" action="/clients/admin/pilots/${id}/save" style="padding:14px;border-top:1px solid var(--line)">
        <label class="muted" for="st">Status</label><br><select id="st" name="status" style="min-height:38px;border:1px solid #cfd6dd;border-radius:8px;padding:0 10px;font:15px Roboto,sans-serif;margin:4px 0 10px">${opts}</select><br>
        <label class="muted" for="nt">Your notes (only you see these)</label><br><textarea id="nt" name="notes" rows="4" style="width:100%;border:1px solid #cfd6dd;border-radius:8px;padding:8px 10px;font:15px Roboto,sans-serif;margin-top:4px">${esc(row.notes)}</textarea>
        <div class="acts" style="justify-content:flex-start;margin-top:10px"><button class="pill o" type="submit">Save</button></div>
      </form>
      <form method="post" action="/clients/admin/pilots/${id}/delete" onsubmit="return confirm('Delete this sign-up and all of its files for good?')" style="padding:0 14px 14px">
        <button class="pill" type="submit">Delete Sign-Up</button></form>
      </div>
      <div class="card">${preview}</div>
    </div>`;
    return shell(row.name, body, cookie);
  }

  const r = await d.prepare(`SELECT id, ts, name, email, phone, areas, status, file_name, details, checks FROM ${mode.table} ORDER BY ts DESC LIMIT 500`).all();
  const rows = (r.results || []).map((x) => {
    const areas = areasText(JSON.parse(x.areas || '[]'));
    const dx = parse(x.details), C = compliance(x), L = detailLines(x.details);
    const open = C.items.filter((i) => i.state === 'fail').concat(C.items.filter((i) => i.state === 'pending')).slice(0, 3);
    const biz = dx.form === 2 ? [L['Entity Type'], `Tax: ${dx.tax || '—'}`, `$1M liability: ${dx.liability || '—'}`, `Helpers: ${dx.helpers || '—'}`] : [`Insurance: ${L.Insurance}`];
    return `<tr><td><b>${esc(x.name)}</b>${dx.business ? `<div class="muted">${esc(dx.business)}</div>` : ''}${dx.zip ? `<div class="muted">Home ZIP ${esc(dx.zip)}</div>` : ''}<div class="muted">${esc(x.email)} · ${esc(showPhone(x.phone))}</div></td>
      <td>${areas.slice(0, 3).map((a) => `<div class="muted">${esc(a.length > 90 ? a.slice(0, 88) + '…' : a)}</div>`).join('')}${areas.length > 3 ? `<div class="muted">+${areas.length - 3} more</div>` : ''}</td>
      <td>${chip(C.grade.tone, C.grade.label)}<div class="muted" style="margin-top:6px">${C.met} of ${C.total} met</div>${open.map((i) => `<div class="muted">${i.state === 'fail' ? 'Not met' : 'Pending'}: ${esc(i.label)}</div>`).join('')}${C.pending + C.fail > open.length ? `<div class="muted">+${C.pending + C.fail - open.length} more</div>` : ''}</td>
      <td class="hide-s">${biz.map((b) => `<div class="muted">${esc(b)}</div>`).join('')}<div class="muted">RTK-fixed: ${esc(L['RTK-Fixed'])} · Rover: ${esc(L['GNSS Rover'])}</div><div class="muted">Delivers: ${esc(L.Delivers)}</div></td>
      <td>${esc(x.status)}<div class="muted hide-s">${esc(fmt(x.ts))}</div></td>
      <td><div class="acts"><a class="pill o" href="/clients/admin/pilots/${x.id}/">Review</a></div></td></tr>`;
  }).join('');
  const body = `<p class="muted"><a href="/clients/admin/#pilots">← Back to Admin</a></p>${testNote}${flash}
  <h1>Pilot Sign-Ups</h1><p class="sub">From novakgs.com/pilots/sign-up/. Newest first. Times are Central. Files open only here, for you.</p>
  <div class="card"><table><thead><tr><th>Pilot</th><th>Flies In</th><th>Compliance</th><th class="hide-s">Business, Insurance &amp; Equipment</th><th>Status</th><th></th></tr></thead>
  <tbody>${rows || '<tr><td colspan="6" class="muted">No sign-ups yet.</td></tr>'}</tbody></table></div>`;
  return shell('Pilot Sign-Ups', body, cookie);
}
