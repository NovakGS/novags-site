// Pilot Network sign-ups (Gregg, Dec 18 2026).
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
export const INS_TYPES = ['Liability', 'Hull (Drone and Equipment)', 'Other'];
export const SOFTWARE = ['DJI Terra', 'Pix4D', 'Agisoft Metashape', 'DroneDeploy', 'ArcGIS Reality or Drone2Map', 'WebODM or OpenDroneMap',
  'Propeller', 'Other', 'I Don’t Process Data'];
const RTK = ['Yes', 'Sometimes', 'No'], YN = ['Yes', 'No'];
export const DELIVER = { 'Raw data only': 'Raw data only', 'Raw data plus processing': 'Raw data plus orthos and elevations (paid)', 'Either': 'Either, depending on the job' };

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
    const details = {
      business: str('business', 120).replace(/\s+/g, ' '),
      zip: (str('zip', 10).match(/^(\d{5})(-?\d{4})?$/) || [])[1] || '',
      insured: one('insured', YN), insType: [], insOther: '',
      rtk: one('rtk', RTK), rover: one('rover', YN),
      software: many('software', SOFTWARE), softOther: '',
      deliver: Object.keys(DELIVER).includes(str('deliver', 60)) ? str('deliver', 60) : '',
    };
    if (details.insured === 'Yes') {
      details.insType = many('insType', INS_TYPES);
      if (details.insType.includes('Other')) details.insOther = str('insOther', 120);
    }
    if (details.software.includes('Other')) details.softOther = str('softOther', 120);
    if (!details.zip) missing.push('your 5-digit home ZIP code');
    if (!details.insured) missing.push('whether you carry drone insurance');
    else if (details.insured === 'Yes' && !details.insType.length) missing.push('your insurance type');
    if (!details.rtk) missing.push('whether you fly RTK-fixed');
    if (!details.rover) missing.push('whether you have a GNSS rover');
    if (!details.software.length) missing.push('your processing software');
    if (!details.deliver) missing.push('what you’d like to deliver');
    if (!file || typeof file === 'string' || !file.size) missing.push('a copy of your Part 107 certificate');
    if (missing.length) throw new UserError(`Please add ${missing.join(', ')}.`);
    if (file.size > MAX_FILE_BYTES) throw new UserError('That file is over 10 MB. Please send a smaller photo or PDF.');
    const bytes = new Uint8Array(await file.arrayBuffer());
    const kind = sniff(bytes);
    if (!kind) throw new UserError('Please send your certificate as a JPG, PNG, HEIC, WEBP, or PDF.');

    const d = await pilotDb(env, mode);
    const ip = request.headers.get('CF-Connecting-IP') || '';
    const iph = (await sha('novak-pilots:' + ip)).slice(0, 24);
    const recent = await d.prepare(`SELECT COUNT(*) AS n FROM ${mode.table} WHERE iph = ? AND ts > ?`).bind(iph, Date.now() - 3600e3).first();
    if (recent && recent.n >= PER_HOUR) throw new UserError('Too many sign-ups from this connection. Please try again in an hour, or email info@novakgs.com.');

    const id = crypto.randomUUID();
    const key = `${mode.prefix}${id}/part107.${kind.ext}`;
    const original = String(file.name || '').replace(/[^\w .()-]/g, '').slice(0, 120) || `part107.${kind.ext}`;
    await env.CLIENT_DATA.put(key, bytes, { httpMetadata: { contentType: kind.type }, customMetadata: { original } });
    const now = Date.now();
    await d.prepare(`INSERT INTO ${mode.table} (id, ts, name, email, phone, areas, file_key, file_name, file_type, file_size, status, notes, iph, updated, details)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'New', '', ?, ?, ?)`)
      .bind(id, now, name, email, phone, JSON.stringify(areas), key, original, kind.type, bytes.length, iph, now, JSON.stringify(details)).run();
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

// the extra answers as short lines for the admin pages
function detailLines(raw) {
  let x = {};
  try { x = JSON.parse(raw || '{}') || {}; } catch { /* old row */ }
  const ins = x.insured === 'Yes' ? `Yes: ${(x.insType || []).map((t) => (t === 'Other' && x.insOther ? `Other (${x.insOther})` : t)).join(', ')}` : (x.insured || '—');
  const soft = (x.software || []).map((t) => (t === 'Other' && x.softOther ? `Other (${x.softOther})` : t)).join(', ') || '—';
  return { Business: x.business || '—', 'Home ZIP': x.zip || '—', Insurance: ins, 'RTK-Fixed': x.rtk || '—', 'GNSS Rover': x.rover || '—', Software: soft, Delivers: DELIVER[x.deliver] || '—' };
}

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
  return `<h2>Pilot Network Sign-Ups</h2><p class="sub">Part 107 pilots who signed up at novakgs.com/pilots/sign-up/${s.live ? '' : ' (test copy: these are sign-ups sent from this preview address only)'}.</p>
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

  // the certificate file, for a signed-in admin only
  if (row && rest[1] === 'file' && request.method === 'GET') {
    const o = await env.CLIENT_DATA.get(row.file_key);
    if (!o) return plain(404, 'The file is missing.');
    const dl = url.searchParams.get('dl') === '1';
    const fname = `${row.name.replace(/[^\w -]/g, '').trim() || 'pilot'} - Part 107.${row.file_key.split('.').pop()}`;
    return new Response(o.body, { headers: { 'Content-Type': row.file_type || 'application/octet-stream',
      'Content-Disposition': `${dl ? 'attachment' : 'inline'}; filename="${fname}"`, 'Cache-Control': 'private, no-store',
      'X-Robots-Tag': 'noindex, nofollow', 'X-Content-Type-Options': 'nosniff',
      'Set-Cookie': cookie } });
  }
  if (row && request.method === 'POST') {
    const origin = request.headers.get('Origin');
    if (origin && origin !== url.origin) return plain(403, 'Not allowed.');
    const f = await request.formData();
    if (rest[1] === 'delete') {
      await env.CLIENT_DATA.delete(row.file_key);
      await d.prepare(`DELETE FROM ${mode.table} WHERE id = ?`).bind(id).run();
      return redirect(`/clients/admin/pilots/?m=${encodeURIComponent(`${row.name}'s sign-up and certificate are deleted.`)}`, [cookie]);
    }
    if (rest[1] === 'save') {
      const status = STATUSES.includes(String(f.get('status'))) ? String(f.get('status')) : row.status;
      const notes = String(f.get('notes') || '').slice(0, 2000);
      await d.prepare(`UPDATE ${mode.table} SET status = ?, notes = ?, updated = ? WHERE id = ?`).bind(status, notes, Date.now(), id).run();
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
    const body = `<p class="muted"><a href="/clients/admin/pilots/">← All Pilot Sign-Ups</a></p>${testNote}${flash}
    <h1>${esc(row.name)}</h1><p class="sub">Signed up ${esc(fmt(row.ts))} Central</p>
    <div class="two">
      <div class="card"><table><tbody>
        <tr><th>Email</th><td><a href="mailto:${esc(row.email)}">${esc(row.email)}</a></td></tr>
        <tr><th>Cell</th><td><a href="tel:${esc(row.phone)}">${esc(showPhone(row.phone))}</a> · <a href="sms:${esc(row.phone)}">Text</a></td></tr>
        <tr><th>Flies In</th><td>${areas.map((a) => `<div>${esc(a)}</div>`).join('') || '—'}</td></tr>
        ${Object.entries(detailLines(row.details)).map(([k, v]) => `<tr><th>${k}</th><td>${esc(v)}</td></tr>`).join('')}
        <tr><th>Part 107</th><td>${esc(row.file_name)} <span class="muted">(${size(row.file_size)})</span><div class="acts" style="justify-content:flex-start;margin-top:8px"><a class="pill o" href="${fileUrl}" target="_blank" rel="noopener">Open</a><a class="pill" href="${fileUrl}?dl=1">Download</a></div></td></tr>
      </tbody></table>
      <form method="post" action="/clients/admin/pilots/${id}/save" style="padding:14px;border-top:1px solid var(--line)">
        <label class="muted" for="st">Status</label><br><select id="st" name="status" style="min-height:38px;border:1px solid #cfd6dd;border-radius:8px;padding:0 10px;font:15px Roboto,sans-serif;margin:4px 0 10px">${opts}</select><br>
        <label class="muted" for="nt">Your notes (only you see these)</label><br><textarea id="nt" name="notes" rows="4" style="width:100%;border:1px solid #cfd6dd;border-radius:8px;padding:8px 10px;font:15px Roboto,sans-serif;margin-top:4px">${esc(row.notes)}</textarea>
        <div class="acts" style="justify-content:flex-start;margin-top:10px"><button class="pill o" type="submit">Save</button></div>
      </form>
      <form method="post" action="/clients/admin/pilots/${id}/delete" onsubmit="return confirm('Delete this sign-up and its certificate for good?')" style="padding:0 14px 14px">
        <button class="pill" type="submit">Delete Sign-Up</button></form>
      </div>
      <div class="card">${preview}</div>
    </div>`;
    return shell(row.name, body, cookie);
  }

  const r = await d.prepare(`SELECT id, ts, name, email, phone, areas, status, file_name, details FROM ${mode.table} ORDER BY ts DESC LIMIT 500`).all();
  const rows = (r.results || []).map((x) => {
    const areas = areasText(JSON.parse(x.areas || '[]'));
    const dx = (() => { try { return JSON.parse(x.details || '{}') || {}; } catch { return {}; } })();
    return `<tr><td><b>${esc(x.name)}</b>${dx.business ? `<div class="muted">${esc(dx.business)}</div>` : ''}${dx.zip ? `<div class="muted">Home ZIP ${esc(dx.zip)}</div>` : ''}<div class="muted">${esc(x.email)} · ${esc(showPhone(x.phone))}</div></td>
      <td>${areas.slice(0, 3).map((a) => `<div class="muted">${esc(a.length > 90 ? a.slice(0, 88) + '…' : a)}</div>`).join('')}${areas.length > 3 ? `<div class="muted">+${areas.length - 3} more</div>` : ''}</td>
      <td>${(() => { const L = detailLines(x.details); return `<div class="muted">Insurance: ${esc(L.Insurance)}</div><div class="muted">RTK-fixed: ${esc(L['RTK-Fixed'])} · Rover: ${esc(L['GNSS Rover'])}</div><div class="muted">Software: ${esc(L.Software)}</div><div class="muted">Delivers: ${esc(L.Delivers)}</div>`; })()}</td>
      <td>${esc(x.status)}</td><td class="hide-s">${esc(fmt(x.ts))}</td>
      <td><div class="acts"><a class="pill o" href="/clients/admin/pilots/${x.id}/">Review</a></div></td></tr>`;
  }).join('');
  const body = `<p class="muted"><a href="/clients/admin/">← All Projects</a></p>${testNote}${flash}
  <h1>Pilot Sign-Ups</h1><p class="sub">From novakgs.com/pilots/sign-up/. Newest first. Times are Central. Certificates open only here, for you.</p>
  <div class="card"><table><thead><tr><th>Pilot</th><th>Flies In</th><th>Insurance, Equipment &amp; Processing</th><th>Status</th><th class="hide-s">Signed Up</th><th></th></tr></thead>
  <tbody>${rows || '<tr><td colspan="6" class="muted">No sign-ups yet.</td></tr>'}</tbody></table></div>`;
  return shell('Pilot Sign-Ups', body, cookie);
}
