// Cloudflare Pages Function: /api/quote
// POST  -> validates a quote request, stores it in the SharePoint "Quote Requests" list,
//          and uploads any attachments to "01 - Clients & Projects/02 - Prospects & Quotes/<date name>".
// GET ?check=1 -> reports whether configuration is present and makes sure the list exists.
//
// Environment (Pages > Settings > Variables and Secrets):
//   MS_TENANT_ID, MS_CLIENT_ID, SP_SITE_ID   (text)
//   GRAPH_CLIENT_SECRET                      (secret)
//   TURNSTILE_SECRET                         (secret, optional — enables Cloudflare Turnstile check)

import { newQuoteLink, quotePagePath, PUBLIC_JOB } from '../_lib/quote-page.js';
import { estimate as n360Estimate, inWords as n360Words, PRICING as N360_PRICING } from '../../quote/novak360/pricing.js';   // the one place the Novak360 form's prices are kept

const LIST_NAME = 'Quote Requests';
const QUOTE_FOLDER = '01 - Clients & Projects/02 - Prospects & Quotes';
const MAX_FILES = 5;
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_TOTAL_BYTES = 25 * 1024 * 1024;
const MIN_FILL_MS = 3000;

const CHOICES = {
  PreferredContact: ['Call', 'Text', 'WhatsApp', 'Email'],
  ClientType: ['Developer or builder', 'Contractor or aggregate', 'Realtor or landowner', 'Farm or ag', 'Surveyor or engineer', 'Other'],
  County: ['Dane', 'Columbia', 'Dodge', 'Green', 'Iowa', 'Jefferson', 'Rock', 'Sauk', 'Grant', 'Milwaukee', 'Waukesha',
    'Calumet', 'Outagamie', 'Winnebago', 'Marathon', 'Portage', 'Other'],
  SiteSize: ['Under 5 acres', '5–20 acres', '20–80 acres', '80+ acres', 'Not sure'],
  Timing: ['ASAP', 'Within 2 weeks', 'Within a month', 'Flexible', 'By a specific date'],
  HearAbout: ['Business card', 'Search', 'Referral', 'Social media', 'Other'],
  Status: ['New', 'Contacted', 'Quoted', 'Won', 'Lost'],
};

const SERVICES = [
  'Pre-development assessment', 'Build progress monitoring', 'Time-lapse & marketing media',
  'Stockpile volume reports', 'Cut/fill analysis', 'Orthomosaic site maps', 'Progress documentation',
  'Acreage listing package', 'High-resolution aerial maps', 'Property overview imagery',
  'Field & farmstead maps', 'Grain & silage pile volumes', 'Visual crop scouting maps', 'Field drainage maps',
  'White-label RTK data capture', 'Elevation & contour maps', '3D model', 'Novak360 aerial tour', '3D fly-through listing package', 'Exterior ground-level shots', 'Not sure — help me choose',
  // Short labels from the first step of the quote form.
  'Mapping (Photogrammetry)', 'Stockpile Volumes & Cut/Fill', 'Thermal Inspections', 'Real Estate',
  'Comprehensive Land Intelligence', 'Visual Inspections', 'Other mapping & data',
  // Visual inspections
  // older labels, for pages still open from before the rename
  'RGB (Visible Light) Inspections',
  'Visual inspection: Roof', 'Visual inspection: Building exterior', 'Visual inspection: Tower or tall structure',
  'Visual inspection: Solar array', 'Visual inspection: Storm damage', 'Visual inspection: Something else',
  'Visual inspection: Close-up photos', 'Visual inspection: Video', 'Visual inspection: 3D model', 'Visual inspection: Annotated report',
  // Older short labels, still accepted from pages cached before the Dec 2026 rename.
  'Mapping & photos', 'Volumes & cut-fill', 'Thermal', 'Real estate listing',
  // Land Intelligence packages
  'Land Intelligence: See Package', 'Land Intelligence: Read Package', 'Land Intelligence: Know Package',
  'Land Intelligence: Experience Package', 'Land Intelligence: Help me choose',
  // Thermal (deer recovery has its own request flow)
  'Thermal: Roof moisture scan', 'Thermal: Solar panel scan', 'Thermal: Heat loss check', 'Thermal: Heat loss survey', 'Thermal: Rooftop HVAC check',
  'Thermal: Ice dam & roof heat loss', 'Thermal: Snowmelt system check',
  'Thermal: Drainage tile locating', 'Thermal: Irrigation leak check', 'Thermal: Livestock check', 'Thermal: Lost pet search',
  'Thermal: Deer count', 'Thermal: Hunting land scouting',
  'Thermal: Deer herd count', // old label, still accepted from pages cached before the rename
  'Thermal: Compost & silage hot spots',
  'Thermal: Stockpile hot spots', 'Thermal: Tank level check', 'Thermal: Steam & buried pipe leaks',
  'Thermal: Something else',
];
const FORMATS = ['PDF report', 'Images', 'GeoTIFF', 'KMZ', 'CAD (DXF)', 'Point cloud (LAS)', 'Not sure'];

// First-step choice. Deep links still send the older path names (photos, map, tech).
const NEED_LABEL = {
  map: 'Mapping (Photogrammetry)',
  photos: 'Mapping (Photogrammetry)',
  volumes: 'Stockpile Volumes & Cut/Fill',
  thermal: 'Thermal Inspections',
  inspect: 'Visual Inspections',
  listing: 'Real Estate',
  land: 'Comprehensive Land Intelligence',
  unsure: 'Not sure — help me choose', // no longer a button; kept for pages cached before Dec 2026
  tech: 'Other mapping & data',
};

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });

class UserError extends Error {}

function configStatus(env) {
  return {
    MS_TENANT_ID: !!env.MS_TENANT_ID,
    MS_CLIENT_ID: !!env.MS_CLIENT_ID,
    SP_SITE_ID: !!env.SP_SITE_ID,
    GRAPH_CLIENT_SECRET: !!env.GRAPH_CLIENT_SECRET,
    TURNSTILE_SECRET: !!env.TURNSTILE_SECRET,
    QUOTE_ALERT_TO: env.QUOTE_ALERT_TO ? String(env.QUOTE_ALERT_TO).toLowerCase() !== 'off' : 'default',
  };
}

export async function getToken(env) {
  const res = await fetch(`https://login.microsoftonline.com/${env.MS_TENANT_ID}/oauth2/v2.0/token`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: env.MS_CLIENT_ID,
      client_secret: env.GRAPH_CLIENT_SECRET,
      scope: 'https://graph.microsoft.com/.default',
      grant_type: 'client_credentials',
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) {
    throw new Error(`Token request failed (${res.status}): ${data.error || ''} ${data.error_description || ''}`.trim());
  }
  return data.access_token;
}

export async function graph(token, method, path, body, extraHeaders = {}) {
  const url = path.startsWith('https://') ? path : `https://graph.microsoft.com/v1.0${path}`;
  const headers = { authorization: `Bearer ${token}`, ...extraHeaders };
  let payload = body;
  if (body && !(body instanceof ArrayBuffer) && typeof body !== 'string') {
    headers['content-type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const res = await fetch(url, { method, headers, body: payload });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  return { ok: res.ok, status: res.status, data };
}

const site = (env) => `/sites/${env.SP_SITE_ID}`;
const encPath = (p) => p.split('/').map(encodeURIComponent).join('/');

function listColumns() {
  const choice = (name, choices, extra = {}) => ({ name, choice: { choices, displayAs: 'dropDownMenu', allowTextEntry: false }, ...extra });
  const text = (name) => ({ name, text: {} });
  const longText = (name) => ({ name, text: { allowMultipleLines: true, textType: 'plain', linesForEditing: 6 } });
  return [
    text('Company'),
    text('Email'),
    text('Phone'),
    choice('PreferredContact', CHOICES.PreferredContact),
    choice('ClientType', CHOICES.ClientType),
    text('SiteLocation'),
    choice('County', CHOICES.County),
    { name: 'Latitude', number: { decimalPlaces: 'automatic' } },
    { name: 'Longitude', number: { decimalPlaces: 'automatic' } },
    choice('SiteSize', CHOICES.SiteSize),
    longText('Services'),
    longText('ServiceDetails'),
    choice('Timing', CHOICES.Timing),
    { name: 'TargetDate', dateTime: { format: 'dateOnly' } },
    longText('Formats'),
    longText('Notes'),
    choice('HearAbout', CHOICES.HearAbout),
    text('Source'),
    text('AttachmentsLink'),
    choice('Status', CHOICES.Status, { defaultValue: { value: 'New' } }),
    { name: 'QuoteAmount', currency: { locale: 'en-us' } },
    { name: 'SubmittedAt', dateTime: { format: 'dateTime' } },
  ];
}

async function ensureList(env, token) {
  const found = await graph(token, 'GET', `${site(env)}/lists/${encodeURIComponent(LIST_NAME)}?$select=id,displayName,webUrl`);
  if (found.ok) return { id: found.data.id, webUrl: found.data.webUrl, created: false };
  if (found.status !== 404) throw new Error(`List lookup failed (${found.status}): ${JSON.stringify(found.data)}`);
  const made = await graph(token, 'POST', `${site(env)}/lists`, {
    displayName: LIST_NAME,
    list: { template: 'genericList' },
    columns: listColumns(),
  });
  if (!made.ok) throw new Error(`List create failed (${made.status}): ${JSON.stringify(made.data)}`);
  return { id: made.data.id, webUrl: made.data.webUrl, created: true };
}

async function uploadFile(env, token, folderPath, file) {
  const name = safeName(file.name || 'attachment') || 'attachment';
  const path = encPath(`${folderPath}/${name}`);
  const buf = await file.arrayBuffer();
  const session = await graph(token, 'POST', `${site(env)}/drive/root:/${path}:/createUploadSession`, {
    item: { '@microsoft.graph.conflictBehavior': 'rename' },
  });
  if (!session.ok) throw new Error(`Upload session failed (${session.status}): ${JSON.stringify(session.data)}`);
  const put = await fetch(session.data.uploadUrl, {
    method: 'PUT',
    headers: { 'content-length': String(buf.byteLength), 'content-range': `bytes 0-${buf.byteLength - 1}/${buf.byteLength}` },
    body: buf,
  });
  if (!put.ok) throw new Error(`Upload failed (${put.status}): ${await put.text()}`);
}

function safeName(s) {
  return String(s).replace(/["*:<>?/\\|#%]/g, '').replace(/\s+/g, ' ').trim().slice(0, 120);
}

const str = (fd, k, max = 255) => String(fd.get(k) ?? '').trim().slice(0, max);
const oneOf = (v, list) => (list.includes(v) ? v : '');

const EMAIL_OK = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const COUNTY_NAMES = CHOICES.County.filter((name) => name !== 'Other');

function clientTypeOf(fd) {
  const raw = str(fd, 'clientType', 80);
  // The form says "Engineer". The list column still uses its original choice.
  if (raw === 'engineer') return CHOICES.ClientType.find((c) => /engineer/i.test(c) && c !== 'Other') || '';
  return oneOf(raw, CHOICES.ClientType);
}

function needOf(fd) {
  const key = str(fd, 'need', 20).toLowerCase();
  const label = NEED_LABEL[key];
  return label ? { key, label } : null;
}

function countyFromText(location) {
  const text = ` ${String(location).toLowerCase()} `;
  for (const name of COUNTY_NAMES) {
    if (text.includes(` ${name.toLowerCase()} county `) || text.includes(` ${name.toLowerCase()} `)) return name;
  }
  return '';
}

async function deriveCounty(location) {
  const direct = countyFromText(location);
  if (direct) return direct;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 2500);
  try {
    const hint = /\b(wi|wisconsin)\b/i.test(location) ? location : `${location}, Wisconsin`;
    const url = 'https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=1&countrycodes=us&q=' + encodeURIComponent(hint);
    const res = await fetch(url, {
      headers: { 'user-agent': 'NovakGS-Quote/1.0 (info@novakgs.com)', 'accept-language': 'en' },
      signal: ctrl.signal,
    });
    if (!res.ok) return '';
    const row = (await res.json())?.[0];
    const cleaned = String(row?.address?.county || '').replace(/\s+county$/i, '').trim();
    if (!cleaned) return '';
    return COUNTY_NAMES.find((name) => name.toLowerCase() === cleaned.toLowerCase()) || 'Other';
  } catch {
    return '';
  } finally {
    clearTimeout(timer);
  }
}

function collectFiles(fd) {
  const files = fd.getAll('files').filter((f) => f && typeof f === 'object' && f.size > 0);
  if (files.length > MAX_FILES) throw new UserError(`Please attach no more than ${MAX_FILES} files.`);
  let total = 0;
  for (const f of files) {
    if (f.size > MAX_FILE_BYTES) throw new UserError(`"${f.name}" is over 10 MB. Please send a smaller file.`);
    total += f.size;
  }
  if (total > MAX_TOTAL_BYTES) throw new UserError('Attachments are over 25 MB in total. Please send fewer or smaller files.');
  return files;
}

async function storeFiles(env, token, name, files) {
  if (!files.length) return '';
  const stamp = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
  const folder = `${QUOTE_FOLDER}/${stamp} ${safeName(name) || 'Quote request'}`;
  for (const f of files) await uploadFile(env, token, folder, f);
  const info = await graph(token, 'GET', `${site(env)}/drive/root:/${encPath(folder)}?$select=webUrl`);
  return info.ok ? info.data.webUrl : folder;
}

function safeEqual(a, b) {
  const aa = String(a);
  const bb = String(b);
  const len = Math.max(aa.length, bb.length);
  let diff = aa.length === bb.length ? 0 : 1;
  for (let i = 0; i < len; i++) diff |= (aa.charCodeAt(i) || 0) ^ (bb.charCodeAt(i) || 0);
  return diff === 0;
}

async function leadToken(env, id) {
  const secret = env.GRAPH_CLIENT_SECRET || '';
  if (!secret) throw new Error('Missing signing secret');
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`quote:${id}`)));
  let bin = '';
  for (const byte of sig) bin += String.fromCharCode(byte);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function checkedServices(fd) {
  return [...new Set(fd.getAll('services').map(String).filter((s) => SERVICES.includes(s)))];
}

function listingExtra(fd, services) {
  if (services.includes('3D fly-through listing package') || services.includes('Acreage listing package') || services.includes('Property overview imagery')) return '';
  const role = str(fd, 'listingRole', 40);
  const status = str(fd, 'listingStatus', 40);
  const date = str(fd, 'listingDate', 20);
  const price = str(fd, 'listPrice', 40);
  const link = str(fd, 'listingLink', 400);
  const feats = str(fd, 'listingFeatures', 300);
  const lines = [];
  if (role || status || date || price) {
    lines.push(`Listing — role: ${role || '?'}; status: ${status || '?'}; target date: ${date || '?'}; list price: ${price || '?'}`);
  }
  if (link) lines.push(`Listing link: ${link}`);
  if (feats) lines.push(`Stands out: ${feats}`);
  return lines.join('\n');
}

function omitEmpty(fields) {
  const out = {};
  for (const [key, value] of Object.entries(fields)) {
    if (value === '' || value == null) continue;
    out[key] = value;
  }
  return out;
}

async function verifyTurnstile(env, fd, ip) {
  if (!env.TURNSTILE_SECRET) return true;
  const tokenValue = str(fd, 'cf-turnstile-response', 4096);
  if (!tokenValue) return false;
  const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    body: new URLSearchParams({ secret: env.TURNSTILE_SECRET, response: tokenValue, remoteip: ip || '' }),
  });
  const data = await res.json().catch(() => ({}));
  return !!data.success;
}

function buildDetails(fd, services) {
  const lines = [];
  const has = (...names) => names.some((n) => services.includes(n));
  const any = (...names) => names.some((n) => str(fd, n, 120));
  if (has('Stockpile volume reports', 'Grain & silage pile volumes') || (has('Stockpile Volumes & Cut/Fill') && any('pileCount', 'material', 'volumeFreq'))) {
    lines.push(`Volumes — piles: ${str(fd, 'pileCount', 20) || '?'}; material: ${str(fd, 'material', 120) || '?'}; frequency: ${str(fd, 'volumeFreq', 40) || '?'}`);
  }
  if (has('Cut/fill analysis') || (has('Stockpile Volumes & Cut/Fill') && any('cutfillBase', 'designFiles'))) {
    lines.push(`Cut/fill — compare against: ${str(fd, 'cutfillBase', 80) || '?'}; design files: ${str(fd, 'designFiles', 80) || '?'}`);
  }
  if (has('Build progress monitoring', 'Progress documentation')) {
    lines.push(`Progress — frequency: ${str(fd, 'progressFreq', 40) || '?'}; project length: ${str(fd, 'projectLength', 80) || '?'}`);
  } else if (str(fd, 'progressFreq', 40)) {
    lines.push(`Mapping — how often: ${str(fd, 'progressFreq', 40)}`);
  }
  if (has('Acreage listing package') || (has('Property overview imagery') && str(fd, 'listingDate', 20))) {
    lines.push(`Listing — target listing date: ${str(fd, 'listingDate', 20) || '?'}`);
  }
  if (has('3D fly-through listing package')) {
    const opt = (n, max) => str(fd, n, max) || '?';
    lines.push(`Listing (3D) — role: ${opt('listingRole', 40)}; status: ${opt('listingStatus', 40)}; target date: ${opt('listingDate', 20)}; list price: ${opt('listPrice', 40)}`);
    const link = str(fd, 'listingLink', 400);
    const feats = str(fd, 'listingFeatures', 300);
    if (link) lines.push(`Listing link: ${link}`);
    if (feats) lines.push(`Stands out: ${feats}`);
  }
  if (has('Comprehensive Land Intelligence') || services.some((x) => x.includes('Land Intelligence'))) {
    const purpose = str(fd, 'landPurpose', 60);
    if (purpose) lines.push(`Land Intelligence — for: ${purpose}`);
  }
  if (has('Visual Inspections') || has('RGB (Visible Light) Inspections') || services.some((x) => x.startsWith('Visual inspection: '))) {
    const parts = [['structures', str(fd, 'inspectSites', 120)], ['frequency', str(fd, 'inspectFreq', 40)], ['access', str(fd, 'inspectAccess', 60)]]
      .filter(([, v]) => v);
    if (parts.length) lines.push(`Visual inspection — ${parts.map(([k, v]) => `${k}: ${v}`).join('; ')}`);
  }
  if (has('Visual crop scouting maps')) {
    lines.push(`Crop scouting — crop: ${str(fd, 'cropType', 80) || '?'}; growth stage: ${str(fd, 'growthStage', 80) || '?'}`);
  }
  if (services.some((x) => x.startsWith('Thermal: ')) || (has('Thermal Inspections') && any('thermalSites', 'thermalFreq', 'thermalAccess'))) {
    const opt = (n, max) => str(fd, n, max) || '?';
    lines.push(`Thermal — client: ${opt('thermalClient', 60)}; sites: ${opt('thermalSites', 80)}; frequency: ${opt('thermalFreq', 40)}; access: ${opt('thermalAccess', 60)}`);
    if (has('Thermal: Roof moisture scan', 'Thermal: Rooftop HVAC check', 'Thermal: Ice dam & roof heat loss')) {
      lines.push(`Roof — type: ${opt('roofType', 40)}; area: ${opt('roofArea', 60)}`);
    }
    if (has('Thermal: Solar panel scan')) lines.push(`Solar — array: ${opt('arrayType', 40)}; size: ${opt('arraySize', 60)}`);
    if (has('Thermal: Drainage tile locating')) lines.push(`Drainage tile — field: ${opt('fieldCondition', 40)}; tile records: ${opt('tileRecords', 40)}`);
    if (has('Thermal: Lost pet search', 'Thermal: Livestock check')) lines.push(`Animal — ${opt('animalInfo', 200)}`);
  }
  const acc = [
    ['use', str(fd, 'accUse', 80)],
    ['requirement', str(fd, 'accLevel', 80)],
    ['horizontal RMSE', str(fd, 'accH', 60)],
    ['vertical RMSE', str(fd, 'accV', 60)],
    ['largest checkpoint error', str(fd, 'accMax', 60)],
    ['coordinate system/datum', str(fd, 'coordSystem', 160)],
    ['control', str(fd, 'accControl', 80)],
    ['accuracy (older form)', str(fd, 'accuracy', 120)],
  ].filter(([, v]) => v);
  if (acc.length) lines.push(`Accuracy — ${acc.map(([k, v]) => `${k}: ${v}`).join('; ')}`);
  return lines.join('\n');
}

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  if (url.searchParams.get('check') !== '1') return json({ ok: false, error: 'Use POST to submit a quote request.' }, 405);
  const config = configStatus(env);
  const required = ['MS_TENANT_ID', 'MS_CLIENT_ID', 'SP_SITE_ID', 'GRAPH_CLIENT_SECRET'];
  if (!required.every((k) => config[k])) return json({ ok: false, config });
  try {
    const token = await getToken(env);
    const list = await ensureList(env, token);
    return json({ ok: true, config, list: list.created ? 'created' : 'ready' });
  } catch (err) {
    return json({ ok: false, config, error: String(err.message || err) }, 500);
  }
}

async function createLegacy(env, fd) {
  const name = str(fd, 'name', 120);
  const email = str(fd, 'email', 160);
  const phone = str(fd, 'phone', 40);
  const preferred = oneOf(str(fd, 'preferredContact'), CHOICES.PreferredContact);
  const clientType = clientTypeOf(fd);
  const siteLocation = str(fd, 'siteLocation', 255);
  const county = oneOf(str(fd, 'county'), CHOICES.County);
  const services = checkedServices(fd);
  const timing = oneOf(str(fd, 'timing'), CHOICES.Timing);

  const missing = [];
  if (!name) missing.push('name');
  if (!EMAIL_OK.test(email)) missing.push('a valid email');
  if (phone.replace(/\D/g, '').length < 10) missing.push('a phone number');
  if (!preferred) missing.push('how to reach you');
  if (!clientType) missing.push('what type of client you are');
  if (!siteLocation) missing.push('the site location');
  if (!county) missing.push('the county');
  if (!services.length) missing.push('at least one service');
  if (missing.length) throw new UserError(`Please add ${missing.join(', ')}.`);

  const files = collectFiles(fd);
  const token = await getToken(env);
  const list = await ensureList(env, token);
  const fields = leadFields(fd, { name, email, phone, preferred, clientType, siteLocation, county, services, timing, files: await storeFiles(env, token, name, files) });
  const item = await graph(token, 'POST', `${site(env)}/lists/${list.id}/items`, { fields });
  if (!item.ok) throw new Error(`Item create failed (${item.status}): ${JSON.stringify(item.data)}`);
  await sendLeadAlert(env, token, list, { name, company: str(fd, 'company', 160), email, phone, need: services.join(', '), siteLocation, county });
  return { ok: true };
}

function leadFields(fd, lead) {
  const targetDate = str(fd, 'targetDate', 10);
  const formats = fd.getAll('formats').map(String).filter((s) => FORMATS.includes(s));
  const source = str(fd, 'source', 40);
  let hearAbout = oneOf(str(fd, 'hearAbout'), CHOICES.HearAbout);
  if (!hearAbout && source === 'card') hearAbout = 'Business card';
  const lat = Number(fd.get('lat'));
  const lng = Number(fd.get('lng'));
  const fields = omitEmpty({
    Title: lead.name,
    Company: str(fd, 'company', 160),
    Email: lead.email,
    Phone: lead.phone,
    PreferredContact: lead.preferred,
    ClientType: lead.clientType,
    SiteLocation: lead.siteLocation,
    County: lead.county,
    SiteSize: oneOf(str(fd, 'siteSize'), CHOICES.SiteSize) || 'Not sure',
    Services: lead.services.join('\n'),
    ServiceDetails: [buildDetails(fd, lead.services), listingExtra(fd, lead.services)].filter(Boolean).join('\n'),
    Formats: formats.join(', '),
    Notes: str(fd, 'notes', 4000),
    Source: source,
    AttachmentsLink: lead.files,
    Status: 'New',
    SubmittedAt: new Date().toISOString(),
    Timing: lead.timing,
    HearAbout: hearAbout,
  });
  if (Number.isFinite(lat) && Number.isFinite(lng) && lat !== 0 && lng !== 0) {
    fields.Latitude = Math.round(lat * 1e6) / 1e6;
    fields.Longitude = Math.round(lng * 1e6) / 1e6;
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(targetDate)) fields.TargetDate = `${targetDate}T12:00:00Z`;
  return fields;
}

// Email alert for each new lead, sent through Graph as the alert mailbox.
// Needs the Mail.Send application permission on the app registration.
// QUOTE_ALERT_FROM / QUOTE_ALERT_TO override the mailbox (default info@novakgs.com); QUOTE_ALERT_TO=off disables.
const escHtml = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
async function sendLeadAlert(env, token, list, lead) {
  const to = String(env.QUOTE_ALERT_TO || 'info@novakgs.com').trim();
  if (!to || to.toLowerCase() === 'off') return;
  const from = String(env.QUOTE_ALERT_FROM || 'info@novakgs.com').trim();
  try {
    const rows = [
      ['Name', lead.name], ['Company', lead.company], ['Email', lead.email], ['Phone', lead.phone],
      ['Need', lead.need], ['Site', lead.siteLocation], ['County', lead.county],
    ].filter(([, v]) => v);
    const link = list && list.webUrl ? `<p><a href="${escHtml(list.webUrl)}">Open the quote list in SharePoint</a></p>` : '';
    const html = `<p>New quote request on novakgs.com.</p><table cellpadding="4">${rows.map(([k, v]) => `<tr><td><b>${escHtml(k)}</b></td><td>${escHtml(v)}</td></tr>`).join('')}</table>${link}`;
    const message = {
      subject: `New quote request: ${lead.name}${lead.need ? ' · ' + lead.need : ''}`,
      body: { contentType: 'HTML', content: html },
      toRecipients: to.split(/[,;]\s*/).filter(Boolean).map((address) => ({ emailAddress: { address } })),
    };
    if (EMAIL_OK.test(lead.email || '')) message.replyTo = [{ emailAddress: { address: lead.email, name: lead.name || lead.email } }];
    const res = await graph(token, 'POST', `/users/${encodeURIComponent(from)}/sendMail`, { message, saveToSentItems: false });
    if (!res.ok) console.error('quote alert failed:', res.status, JSON.stringify(res.data));
  } catch (err) {
    console.error('quote alert failed:', err && err.message ? err.message : err);
  }
}

// Step 1 is a complete lead: same SharePoint list item a full submission creates.
// County is filled in from the location text when we can, and is never required.
async function createStep1(env, fd) {
  const name = str(fd, 'name', 120);
  const email = str(fd, 'email', 160);
  const phone = str(fd, 'phone', 40);
  const siteLocation = str(fd, 'siteLocation', 255);
  const need = needOf(fd);
  if (!need) throw new UserError('Please tell us what you need.');
  if (!name) throw new UserError('Please add your name.');
  if (!EMAIL_OK.test(email)) throw new UserError('Please add a valid email.');
  if (phone && phone.replace(/\D/g, '').length < 10) throw new UserError('Please add a full phone number, or leave it blank.');
  if (!siteLocation) throw new UserError('Please add the site location.');

  const county = oneOf(str(fd, 'county'), CHOICES.County) || await deriveCounty(siteLocation);
  const token = await getToken(env);
  const list = await ensureList(env, token);
  const fields = leadFields(fd, {
    name,
    email,
    phone,
    preferred: '',
    clientType: '',
    siteLocation,
    county,
    services: [need.label],
    timing: '',
    files: '',
  });
  const item = await graph(token, 'POST', `${site(env)}/lists/${list.id}/items`, { fields });
  if (!item.ok) throw new Error(`Item create failed (${item.status}): ${JSON.stringify(item.data)}`);
  const id = String(item.data?.id || '');
  if (!id) throw new Error('Item create returned no id');
  await sendLeadAlert(env, token, list, { name, company: str(fd, 'company', 160), email, phone, need: need.label, siteLocation, county });
  return { ok: true, id, token: await leadToken(env, id) };
}

// Optional project details update the same list item. A bad token does not create a second lead.
async function updateLead(env, fd) {
  const id = str(fd, 'leadId', 80);
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(id)) {
    throw new UserError('We could not attach those details. Your request is already saved — call or text 608-820-0224.');
  }
  const expected = await leadToken(env, id);
  if (!safeEqual(expected, str(fd, 'leadToken', 200))) {
    throw new UserError('We could not attach those details. Your request is already saved — call or text 608-820-0224.');
  }
  const need = needOf(fd);
  const services = [...new Set([...(need ? [need.label] : []), ...checkedServices(fd)])];
  const files = collectFiles(fd);
  const token = await getToken(env);
  const list = await ensureList(env, token);
  const name = str(fd, 'name', 120);
  const fields = omitEmpty({
    ClientType: clientTypeOf(fd),
    SiteSize: oneOf(str(fd, 'siteSize'), CHOICES.SiteSize),
    Services: services.join('\n'),
    ServiceDetails: [buildDetails(fd, services), listingExtra(fd, services)].filter(Boolean).join('\n'),
    Formats: fd.getAll('formats').map(String).filter((s) => FORMATS.includes(s)).join(', '),
    Notes: str(fd, 'notes', 4000),
    Timing: oneOf(str(fd, 'timing'), CHOICES.Timing),
    AttachmentsLink: await storeFiles(env, token, name, files),
  });
  const targetDate = str(fd, 'targetDate', 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(targetDate)) fields.TargetDate = `${targetDate}T12:00:00Z`;
  if (!Object.keys(fields).length) return { ok: true, id };
  const item = await graph(token, 'PATCH', `${site(env)}/lists/${list.id}/items/${id}/fields`, fields);
  if (item.status === 404) {
    throw new UserError('We could not attach those details. Your request is already saved — call or text 608-820-0224.');
  }
  if (!item.ok) throw new Error(`Item update failed (${item.status}): ${JSON.stringify(item.data)}`);
  return { ok: true, id };
}

export async function onRequestPost({ request, env }) {
  try {
    const ctype = request.headers.get('content-type') || '';
    if (!ctype.includes('multipart/form-data') && !ctype.includes('application/x-www-form-urlencoded')) {
      throw new UserError('Unsupported form submission.');
    }
    const fd = await request.formData();

    // Honeypot on every step. The short first step can be filled quickly, so the
    // old 3-second timer only applies to the previous full-page form.
    if (str(fd, 'website')) return json({ ok: true });
    const step = str(fd, 'step', 20);
    const started = Number(fd.get('startedAt') || 0);
    if (step !== '1' && step !== 'details' && started && Date.now() - started < MIN_FILL_MS) return json({ ok: true });
    if (!(await verifyTurnstile(env, fd, request.headers.get('cf-connecting-ip')))) {
      throw new UserError('Please complete the verification check and try again.');
    }

    if (step === '1') return json(await createStep1(env, fd));
    if (step === 'li') return json(await createLiQuote(env, fd, request));
    if (step === 'novak360') return json(await createNovak360(env, fd, request));
    if (step === 'details') return json(await updateLead(env, fd));
    return json(await createLegacy(env, fd));
  } catch (err) {
    if (err instanceof UserError) return json({ ok: false, error: err.message }, 400);
    console.error('quote submission failed:', err && err.message ? err.message : err);
    return json({ ok: false, error: 'Something went wrong on our end. Please call or text 608-820-0224, or email info@novakgs.com.' }, 500);
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Public Land Intelligence quote (novakgs.com/land-intelligence/quote/, Gregg Dec 21 2026): the company portal's Step 1
// form, open to anyone. Same checks, list item and alert email as a portal order, marked as coming from the quote page.
// A copy goes to R2 first (_orders/li-quote/) so a request is never lost. On any address other than novakgs.com
// (branch previews) nothing is saved or sent: the page shows "Preview only".
const LI_ROLES = ['Real Estate Agent or Broker', 'Landowner', 'Buyer', 'Other'];
async function createLiQuote(env, fd, request) {
  const o = readPackageOrder(fd);
  const role = oneOf(str(fd, 'role', 60), LI_ROLES);
  const host = new URL(request.url).hostname;
  if (host !== 'novakgs.com' && host !== 'www.novakgs.com') {
    return { ok: true, preview: true, lines: [...(role ? [['You are', role]] : []), ...packageOrderLines(o)] };
  }
  const at = new Date().toISOString();
  const ref = `${at.replace(/[:.]/g, '-')}-${crypto.randomUUID().slice(0, 8)}`;
  // the requester's own quote page (functions/_lib/quote-page.js, Gregg Dec 22): its link goes on the thank-you screen
  let link = '';
  if (env.CLIENT_DATA) {
    try { link = await newQuoteLink(env.CLIENT_DATA, PUBLIC_JOB, ref); } catch (err) { console.error('li quote link failed:', err && err.message ? err.message : err); }
    try {
      await env.CLIENT_DATA.put(`_orders/li-quote/${ref}.json`, JSON.stringify({ at, role, order: o, ...(link ? { link } : {}) }, null, 2), { httpMetadata: { contentType: 'application/json' } });
    } catch (err) { console.error('li quote R2 copy failed:', err && err.message ? err.message : err); link = ''; }
  }
  const saved = await savePackageOrder(env, 'li-quote', 'Land Intelligence Quote', o, { public: true, page: '/land-intelligence/quote/', role, source: 'li-quote' });
  if (!saved || !saved.ok) throw new Error(`li quote not saved: ${saved && saved.reason}`);
  return { ok: true, ref, ...(link ? { quotePage: quotePagePath(link) } : {}) };
}

// ---------------------------------------------------------------------------------------------------------------------
// Novak360 quote form (novakgs.com/quote/novak360/, Gregg Dec 24 2026). One send with every answer in it: a "Quote Requests"
// list item (Services "Novak360 aerial tour", the answers in ServiceDetails) and one alert email with all of them.
// On any address other than novakgs.com (branch previews) nothing is saved or sent: the page shows "Preview only".
// The lists match the choices on quote/novak360/index.html; an answer that isn't on its list is dropped.
export const N360 = {
  n3Use: ['HR & Onboarding', 'Real Estate Development', 'Marketing', 'Commercial Brokerage', 'Land or Rural Listing', 'Construction Progress',
    'Venue, Resort, or Golf', 'Hospital, School, or Campus', 'Plant, Quarry, or Yard', 'City or Economic Development', 'Public Meeting or Proposal', 'Something Else'],
  n3Need: ['Interactive 360 Tour', 'Progress Photos From Fixed Spots', 'Something Else', 'Not Sure'],
  n3With: ['On Its Own', 'With Construction Progress', 'With a Land Intelligence Package', 'With a Real Estate Listing', 'With Another Service', 'Not Sure'],
  n3Views: ['One Viewpoint', 'Three Viewpoints', 'Six Viewpoints', 'Large Campus', 'More Than 15', 'Not Sure'],
  n3Often: ['One Time', 'One Time, With an Update Later', 'On a Schedule', 'Not Sure'],
  n3Schedule: ['Weekly', 'Monthly', 'Quarterly', 'By Construction Phase', 'Something Else'],
  n3Media: ['Photos', 'Video', 'Floor or Site Plans', 'PDFs', 'Web Pages'],
  n3Brand: ['Our Logo and Colors', 'White Label', 'Not Sure'],
  n3Access: ['Anyone With the Link', 'Only People With a Password', 'Not Sure'],
  n3Extras: ['More Labels', 'Narrated Stops', 'Contact Buttons', 'High-Resolution Stills', 'Date Comparison', 'Before and After', 'Future Floor Views'],
};
// Which button they pressed, in words (the source tag itself goes in the list's Source column).
const N360_FROM = {
  novak360: 'Novak360 page', 'novak360-tour': 'A published 360 tour', 'novak360-link': 'The form\'s own address (a tour button or a shared link)',
  'novak360-one': 'Novak360 page, One Viewpoint', 'novak360-three': 'Novak360 page, Three Viewpoints', 'novak360-six': 'Novak360 page, Six Viewpoints',
  'novak360-onboarding': 'Novak360 page, HR & Onboarding', 'novak360-developers': 'Novak360 page, Real Estate Developers', 'novak360-marketing': 'Novak360 page, Marketing Departments',
  'novak360-brokers': 'Novak360 page, Commercial Brokers', 'novak360-land': 'Novak360 page, Land & Rural Realtors', 'novak360-builders': 'Novak360 page, Contractors & Owners',
  'novak360-venues': 'Novak360 page, Venues, Resorts & Golf', 'novak360-campus': 'Novak360 page, Hospitals, Schools & Campuses', 'novak360-plants': 'Novak360 page, Plants, Quarries & Yards',
  'novak360-cities': 'Novak360 page, Cities & Economic Development', 'novak360-meetings': 'Novak360 page, Public Meetings & Proposals',
};
// The estimate is worked out again here from their answers, never taken from the page. If the page showed something else (an
// old tab after a price change), both numbers are kept.
export function novak360EstimateLines(fd, shown) {
  const one = (k) => oneOf(str(fd, k, 80), N360[k]), many = (k) => N360[k].filter((v) => fd.getAll(k).map(String).includes(v));
  const e = n360Estimate({ size: one('n3Views'), often: one('n3Often'), part: one('n3With'), needs: many('n3Need'), extras: many('n3Extras') });
  const now = n360Words(e), saw = str(fd, 'n3Shown', 40);
  return [
    [shown ? 'Estimate they saw' : 'Estimate (not shown to them)', !shown ? now : saw === now ? now : `${/^(From )?\$[\d,]+( per visit)?$/.test(saw) ? saw : 'None'}; today's prices give ${now || 'none'}`],
    ['Quoted separately', now ? e.apart.join('; ') : ''],
  ].filter(([, v]) => v);
}
export function novak360Lines(fd) {
  const one = (k) => oneOf(str(fd, k, 80), N360[k]);
  const many = (k) => N360[k].filter((v) => fd.getAll(k).map(String).includes(v)).join('; ');
  const often = one('n3Often');
  return [
    ['Use', many('n3Use')],
    ['Needs', many('n3Need')],
    ['Size', one('n3Views')],
    ['How often', often + (often === 'On a Schedule' && one('n3Schedule') ? `: ${one('n3Schedule')}` : '')],
    ['Part of other work', one('n3With')],
    ['Should show', str(fd, 'n3Notice', 2000)],
    ['Labels open', many('n3Media')],
    ['Branding', one('n3Brand')],
    ['Who can open it', one('n3Access')],
    ['Extras to hear about', many('n3Extras')],
  ].filter(([, v]) => v);
}
async function createNovak360(env, fd, request) {
  const lead = { name: str(fd, 'name', 120), company: str(fd, 'company', 160), email: str(fd, 'email', 160), phone: str(fd, 'phone', 40), siteLocation: str(fd, 'siteLocation', 255) };
  if (!lead.siteLocation) throw new UserError('Please add the site location.');
  if (!lead.name) throw new UserError('Please add your name.');
  if (!EMAIL_OK.test(lead.email)) throw new UserError('Please add a valid email.');
  if (lead.phone && lead.phone.replace(/\D/g, '').length < 10) throw new UserError('Please add a full phone number, or leave it blank.');
  const files = collectFiles(fd);
  const lines = [...novak360EstimateLines(fd, N360_PRICING.show), ...novak360Lines(fd)];
  const siteSize = oneOf(str(fd, 'siteSize'), CHOICES.SiteSize);
  const timing = oneOf(str(fd, 'timing'), CHOICES.Timing);
  const day = str(fd, 'targetDate', 10);
  const targetDate = timing === 'By a specific date' && /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : '';
  const notes = str(fd, 'notes', 4000);
  const source = str(fd, 'source', 40) || 'novak360-link';
  const rows = (county, fileNote) => [
    ['Name', lead.name], ['Company', lead.company], ['Email', lead.email], ['Phone', lead.phone], ['Site', lead.siteLocation], ['County', county], ['Site size', siteSize],
    ...lines, ['Timing', targetDate ? `By ${new Date(`${targetDate}T12:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long', day: 'numeric', year: 'numeric' })}` : timing], ['Anything else', notes], ['Files', fileNote], ['Came from', N360_FROM[source] || source],
  ].filter(([, v]) => v);
  const names = files.map((f) => f.name).join(', ');
  const host = new URL(request.url).hostname;
  if (host !== 'novakgs.com' && host !== 'www.novakgs.com') return { ok: true, preview: true, lines: rows('', names) };

  const county = await deriveCounty(lead.siteLocation);
  const token = await getToken(env);
  const list = await ensureList(env, token);
  // A file that won't upload never costs the lead: the request still saves, and both the visitor and the email say so.
  let folder = '', filesFailed = false;
  try { folder = await storeFiles(env, token, lead.name, files); }
  catch (err) { filesFailed = true; console.error('novak360 files failed:', err && err.message ? err.message : err); }
  const fields = omitEmpty({
    Title: lead.name,
    Company: lead.company,
    Email: lead.email,
    Phone: lead.phone,
    SiteLocation: lead.siteLocation,
    County: county,
    SiteSize: siteSize || 'Not sure',
    Services: 'Novak360 aerial tour',
    ServiceDetails: lines.map(([k, v]) => `${k}: ${v}`).join('\n'),
    Timing: timing,
    TargetDate: targetDate ? `${targetDate}T12:00:00Z` : '',
    Notes: notes,
    Source: source,
    AttachmentsLink: folder,
    Status: 'New',
    SubmittedAt: new Date().toISOString(),
  });
  const item = await graph(token, 'POST', `${site(env)}/lists/${list.id}/items`, { fields });
  if (!item.ok) throw new Error(`Item create failed (${item.status}): ${JSON.stringify(item.data)}`);
  await sendNovak360Alert(env, token, list, lead, rows(county, filesFailed ? `Did not upload: ${names}. They were asked to email them.` : names), folder);
  return { ok: true, ...(filesFailed ? { filesFailed: true } : {}) };
}
async function sendNovak360Alert(env, token, list, lead, rows, folder) {
  const to = String(env.QUOTE_ALERT_TO || 'info@novakgs.com').trim();
  if (!to || to.toLowerCase() === 'off') return;
  const from = String(env.QUOTE_ALERT_FROM || 'info@novakgs.com').trim();
  try {
    const cell = (v) => escHtml(v).replace(/\r?\n/g, '<br>');
    const links = [[folder, 'Open their files'], [list && list.webUrl, 'Open the quote list in SharePoint']].filter(([u]) => /^https:/.test(u || ''))
      .map(([u, t]) => `<p><a href="${escHtml(u)}">${t}</a></p>`).join('');
    const message = {
      subject: `New Novak360 quote request: ${lead.name}${lead.company ? ', ' + lead.company : ''}`,
      body: { contentType: 'HTML', content: `<p>New Novak360 quote request from novakgs.com/quote/novak360.</p><table cellpadding="4">${rows.map(([k, v]) => `<tr><td valign="top"><b>${escHtml(k)}</b></td><td>${cell(v)}</td></tr>`).join('')}</table>${links}` },
      toRecipients: to.split(/[,;]\s*/).filter(Boolean).map((address) => ({ emailAddress: { address } })),
      replyTo: [{ emailAddress: { address: lead.email, name: lead.name } }],
    };
    const res = await graph(token, 'POST', `/users/${encodeURIComponent(from)}/sendMail`, { message, saveToSentItems: false });
    if (!res.ok) console.error('novak360 alert failed:', res.status, JSON.stringify(res.data));
  } catch (err) {
    console.error('novak360 alert failed:', err && err.message ? err.message : err);
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Package orders from a signed-in client page (functions/clients/[[path]].js, POST /clients/<job>/_order).
// The client page checks the job's session cookie first, so no Turnstile here. The order is saved as a
// "Quote Requests" list item (Source "client:<job>") and Gregg gets the usual alert email. Nothing goes to the client.
// Gregg's own submissions from the admin view go the same way (Gregg, Dec 20: "Let admin submit too"), marked
// "Submitted by: Novak admin" in the item's details and the alert email, so he can tell them apart.
export const ADMIN_BY_LINE = ['Submitted by', 'Novak admin'];
// Where it was sent from, for the alert emails: a company portal by its own name and address (by.portal, by.page),
// any other client page by its title and /clients/<job>/ address.
const pageLabel = (job, title, by = {}) => by.public ? `the Land Intelligence quote page (${escHtml(by.page || '/land-intelligence/quote/')})`
  : `${by.portal ? 'the company portal' : 'the client page'} ${escHtml(title || job)} (${escHtml(by.page || `/clients/${job}/`)})`;
export const ORDER_CHOICES = {
  listingStatus: ['Coming Soon', 'Active', 'Prospective', 'Not for Sale'],   // 'Not for Sale': public Land Intelligence quote (Dec 21)
  propertyType: ['Farm', 'Recreation/Hunting', 'Commercial', 'Lots/Development', 'Home/Structure on Acreage', 'Other'],
  // Gregg, Dec 22: is the listing already signed to the agent, and if not, about when (for flight planning)
  listingSigned: ['Yes, Signed', 'Not Yet'],
  signTimeline: ['Within 2 Weeks', '2–4 Weeks', '1–3 Months', '3+ Months', 'Not Sure'],
};
const siteSizeOf = (acres) => {
  const a = Number(acres);
  if (!Number.isFinite(a) || a <= 0) return 'Not sure';
  return a < 5 ? 'Under 5 acres' : a < 20 ? '5–20 acres' : a < 80 ? '20–80 acres' : '80+ acres';
};

// Reads and checks the form. Returns { order } or throws UserError with a message the page can show.
export function readPackageOrder(fd) {
  const o = {
    pkg: str(fd, 'package', 80),
    addOn3d: ['1', 'yes', 'on', 'true'].includes(str(fd, 'addOn3d', 8).toLowerCase()),
    addOn360: ['1', 'yes', 'on', 'true'].includes(str(fd, 'addOn360', 8).toLowerCase()),
    skipSee: ['1', 'yes', 'on', 'true'].includes(str(fd, 'skipSee', 8).toLowerCase()),
    noGroundPhotos: ['1', 'yes', 'on', 'true'].includes(str(fd, 'noGroundPhotos', 8).toLowerCase()),
    name: str(fd, 'name', 120),
    company: str(fd, 'company', 160),
    phone: str(fd, 'phone', 40),
    email: str(fd, 'email', 160),
    address: str(fd, 'address', 255),
    parcel: str(fd, 'parcel', 120),
    lat: Number(fd.get('lat')),
    lng: Number(fd.get('lng')),
    acres: str(fd, 'acres', 20),
    listPrice: str(fd, 'listPrice', 40),
    listDate: str(fd, 'listDate', 10),
    listStatus: oneOf(str(fd, 'listStatus', 40), ORDER_CHOICES.listingStatus),
    propertyType: oneOf(str(fd, 'propertyType', 60), ORDER_CHOICES.propertyType),
    propertyTypeOther: str(fd, 'propertyTypeOther', 120),
    // asked on the company portals' Step 1 form; pages cached from before Dec 22 and the public quote page don't send them
    listingSigned: oneOf(str(fd, 'listingSigned', 20), ORDER_CHOICES.listingSigned),
    signTimeline: oneOf(str(fd, 'signTimeline', 20), ORDER_CHOICES.signTimeline),
    estimate: str(fd, 'estimate', 40),
    notes: str(fd, 'notes', 4000),
    // Land Access Consent fields (Step 1, Dec 14)
    landowner: str(fd, 'landowner', 200),
    notify: ['1', 'yes', 'on', 'true'].includes(str(fd, 'notifyBeforeVisits', 8).toLowerCase()),
    accessNotes: ['1', 'yes', 'on', 'true'].includes(str(fd, 'notesNA', 8).toLowerCase()) ? 'N/A' : str(fd, 'accessNotes', 4000),
  };
  const hasPin = Number.isFinite(o.lat) && Number.isFinite(o.lng) && Math.abs(o.lat) <= 90 && Math.abs(o.lng) <= 180 && o.lat !== 0 && o.lng !== 0;
  if (!hasPin) { o.lat = null; o.lng = null; }
  if (!o.pkg) throw new UserError('Please pick a package.');
  if (!o.name) throw new UserError('Please add your name.');
  if (!EMAIL_OK.test(o.email)) throw new UserError('Please add a valid email.');
  if (o.phone && o.phone.replace(/\D/g, '').length < 10) throw new UserError('Please add a full phone number, or leave it blank.');
  if (!o.address && !o.parcel && !hasPin) throw new UserError('Please add the property address, a parcel number, or drop a pin on the map.');
  if (o.acres && !(Number(o.acres.replace(/,/g, '')) > 0)) throw new UserError('Please enter total acres as a number.');
  if (o.listDate && !/^\d{4}-\d{2}-\d{2}$/.test(o.listDate)) o.listDate = '';
  if (o.listingSigned !== 'Not Yet') o.signTimeline = '';
  return o;
}

// Plain-text summary used in the list item, the alert email and the stored copy.
export function packageOrderLines(o) {
  const pin = o.lat != null ? `${o.lat.toFixed(6)}, ${o.lng.toFixed(6)}` : '';
  return [
    ['Package', o.pkg + (o.skipSee ? ' (leave out See / Listing Media)' : '')],
    ['Add-on', [o.addOn3d && '3D Interactive Map', o.addOn360 && 'Novak360'].filter(Boolean).join(', ')],
    ['Options', o.noGroundPhotos && !o.skipSee ? 'No ground-level photos (-$50)' : ''],
    ['Estimate shown', o.estimate],
    ['Address / location', o.address],
    ['Parcel number', o.parcel],
    ['Map pin', pin],
    ['Total acres', o.acres],
    ['Approx. listing price', o.listPrice],
    ['Target listing date', o.listDate],
    ['Listing status', o.listStatus],
    ['Listing signed to agent', o.listingSigned === 'Yes, Signed' ? 'Yes' : o.listingSigned === 'Not Yet' ? 'Not yet' : ''],
    ['Expected signing', o.signTimeline],
    ['Property type', o.propertyType === 'Other' && o.propertyTypeOther ? `Other: ${o.propertyTypeOther}` : o.propertyType],
  ].filter(([, v]) => v);
}

// Land Access Consent lines for the alert email (only when the form had the access section).
function orderAccessLines(o) {
  if (!('landowner' in o)) return [];
  return [['Landowner', o.landowner || '(blank)'], ['Notify before visits', o.notify ? 'Yes' : 'No'], ['Access notes', o.accessNotes || '(blank)']];
}

export async function savePackageOrder(env, job, title, o, by = {}) {
  if (!env.MS_TENANT_ID || !env.MS_CLIENT_ID || !env.SP_SITE_ID || !env.GRAPH_CLIENT_SECRET) return { ok: false, reason: 'sharepoint-not-configured' };
  const lines = [...(by.admin ? [ADMIN_BY_LINE] : []), ...(by.role ? [['You are', by.role]] : []), ...packageOrderLines(o)];
  const token = await getToken(env);
  const list = await ensureList(env, token);
  const siteLocation = o.address || (o.parcel ? `Parcel ${o.parcel}` : '') || (o.lat != null ? `${o.lat.toFixed(6)}, ${o.lng.toFixed(6)}` : '');
  const fields = omitEmpty({
    Title: o.name,
    Company: o.company || title || '',
    Email: o.email,
    Phone: o.phone,
    ClientType: 'Realtor or landowner',
    SiteLocation: siteLocation.slice(0, 255),
    County: countyFromText(siteLocation),
    SiteSize: siteSizeOf(String(o.acres).replace(/,/g, '')),
    Services: `Land Intelligence: ${o.pkg}${o.addOn3d ? '\n3D Interactive Map' : ''}${o.addOn360 ? '\nNovak360' : ''}`,
    ServiceDetails: lines.map(([k, v]) => `${k}: ${v}`).join('\n'),
    Notes: o.notes,
    Source: (by.source || `client:${job}`).slice(0, 255),
    Status: 'New',
    SubmittedAt: new Date().toISOString(),
  });
  if (o.lat != null) { fields.Latitude = Math.round(o.lat * 1e6) / 1e6; fields.Longitude = Math.round(o.lng * 1e6) / 1e6; }
  if (o.listDate) fields.TargetDate = `${o.listDate}T12:00:00Z`;
  try {   // the three access columns are added to the list the first time; if that fails the order still saves and the email carries them
    await ensureAccessColumns(env, token, list);
    Object.assign(fields, omitEmpty({ Landowner: o.landowner, NotifyBeforeVisits: o.notify ? 'Yes' : 'No', AccessNotes: o.accessNotes }));
  } catch (err) { console.error('access columns:', err && err.message ? err.message : err); }
  const item = await graph(token, 'POST', `${site(env)}/lists/${list.id}/items`, { fields });
  if (!item.ok) throw new Error(`Order item create failed (${item.status}): ${JSON.stringify(item.data)}`);
  await sendOrderAlert(env, token, list, job, title, o, lines, by);
  return { ok: true, id: String(item.data?.id || '') };
}

async function sendOrderAlert(env, token, list, job, title, o, lines, by = {}) {
  const to = String(env.QUOTE_ALERT_TO || 'info@novakgs.com').trim();
  if (!to || to.toLowerCase() === 'off') return;
  const from = String(env.QUOTE_ALERT_FROM || 'info@novakgs.com').trim();
  try {
    const rows = [['Name', o.name], ['Company/Business', o.company], ['Email', o.email], ['Phone', o.phone], ...lines, ['Notes', o.notes], ...orderAccessLines(o)].filter(([, v]) => v);
    const link = list && list.webUrl ? `<p><a href="${escHtml(list.webUrl)}">Open the quote list in SharePoint</a></p>` : '';
    const html = `<p>${by.public ? 'New Land Intelligence quote request' : 'New package order'} ${by.admin ? 'sent from your admin view on' : 'from'} ${pageLabel(job, title, by)}.</p>`
      + (by.review ? `<p><a href="${escHtml(by.review)}"><b>Review this request and make the SOW</b></a> (admin sign-in)</p>` : '')
      + `<table cellpadding="4">${rows.map(([k, v]) => `<tr><td><b>${escHtml(k)}</b></td><td>${escHtml(v)}</td></tr>`).join('')}</table>${link}`;
    const message = {
      subject: `${by.admin ? 'Admin: ' : ''}${by.public ? 'New Land Intelligence quote' : 'New package order'}: ${o.name} · ${o.pkg}${o.addOn3d ? ' + 3D' : ''}${o.addOn360 ? ' + 360' : ''}`,
      body: { contentType: 'HTML', content: html },
      toRecipients: to.split(/[,;]\s*/).filter(Boolean).map((address) => ({ emailAddress: { address } })),
    };
    if (EMAIL_OK.test(o.email || '')) message.replyTo = [{ emailAddress: { address: o.email, name: o.name || o.email } }];
    const res = await graph(token, 'POST', `/users/${encodeURIComponent(from)}/sendMail`, { message, saveToSentItems: false });
    if (!res.ok) console.error('order alert failed:', res.status, JSON.stringify(res.data));
  } catch (err) {
    console.error('order alert failed:', err && err.message ? err.message : err);
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Step 2 land access details from a signed-in client page (POST /clients/<job>/_access). When the page knows which
// Step 1 request they belong to, they are written onto that request's "Quote Requests" item (three text columns,
// added to the list the first time). Without a matching item, Gregg gets a short email instead, so nothing is lost.
const ACCESS_COLUMNS = [
  { name: 'Landowner', text: {} },
  { name: 'NotifyBeforeVisits', text: {} },
  { name: 'AccessNotes', text: { allowMultipleLines: true, linesForEditing: 6 } },
];
export function readPackageAccess(fd) {
  const na = ['1', 'yes', 'on', 'true'].includes(str(fd, 'notesNA', 8).toLowerCase());
  return {
    forProperty: str(fd, 'forProperty', 300),
    landowner: str(fd, 'landowner', 200),
    notify: ['1', 'yes', 'on', 'true'].includes(str(fd, 'notifyBeforeVisits', 8).toLowerCase()),
    notes: na ? 'N/A' : str(fd, 'accessNotes', 4000),
  };
}
export function packageAccessLines(a) {
  return [
    ['For', a.forProperty],
    ['Landowner', a.landowner],
    ['Notify before visits', a.notify ? 'Yes' : 'No'],
    ['Access notes', a.notes],
  ].filter(([, v]) => v);
}
async function ensureAccessColumns(env, token, list) {
  const cols = await graph(token, 'GET', `${site(env)}/lists/${list.id}/columns?$select=name`);
  if (!cols.ok) throw new Error(`Column lookup failed (${cols.status})`);
  const have = new Set((cols.data.value || []).map((c) => c.name));
  for (const c of ACCESS_COLUMNS) {
    if (have.has(c.name)) continue;
    const made = await graph(token, 'POST', `${site(env)}/lists/${list.id}/columns`, { name: c.name, displayName: c.name, text: c.text });
    if (!made.ok && made.status !== 409) throw new Error(`Column create failed (${made.status}): ${JSON.stringify(made.data)}`);
  }
}
export async function savePackageAccess(env, job, title, itemId, a, by = {}) {
  if (!env.MS_TENANT_ID || !env.MS_CLIENT_ID || !env.SP_SITE_ID || !env.GRAPH_CLIENT_SECRET) return { ok: false, reason: 'sharepoint-not-configured' };
  const token = await getToken(env);
  const list = await ensureList(env, token);
  if (itemId) {
    await ensureAccessColumns(env, token, list);
    const fields = { Landowner: a.landowner, NotifyBeforeVisits: a.notify ? 'Yes' : 'No', AccessNotes: a.notes };
    const res = await graph(token, 'PATCH', `${site(env)}/lists/${list.id}/items/${encodeURIComponent(itemId)}/fields`, fields);
    if (res.ok) return { ok: true, id: String(itemId) };
    console.error('access details to SharePoint failed:', res.status, JSON.stringify(res.data));
  }
  await sendAccessAlert(env, token, list, job, title, a, by);
  return { ok: false, reason: itemId ? 'item-update-failed' : 'no-request-item', emailed: true };
}
async function sendAccessAlert(env, token, list, job, title, a, by = {}) {
  const to = String(env.QUOTE_ALERT_TO || 'info@novakgs.com').trim();
  if (!to || to.toLowerCase() === 'off') return;
  const from = String(env.QUOTE_ALERT_FROM || 'info@novakgs.com').trim();
  try {
    const rows = [...(by.admin ? [ADMIN_BY_LINE] : []), ...packageAccessLines(a)];
    const html = `<p>Land access details ${by.admin ? 'sent from your admin view on' : 'from'} ${pageLabel(job, title, by)}. They didn't match a request in the quote list, so here they are.</p>`
      + `<table cellpadding="4">${rows.map(([k, v]) => `<tr><td><b>${escHtml(k)}</b></td><td>${escHtml(v)}</td></tr>`).join('')}</table>`;
    const message = {
      subject: `${by.admin ? 'Admin: ' : ''}Land access details: ${title || job}`,
      body: { contentType: 'HTML', content: html },
      toRecipients: to.split(/[,;]\s*/).filter(Boolean).map((address) => ({ emailAddress: { address } })),
    };
    const res = await graph(token, 'POST', `/users/${encodeURIComponent(from)}/sendMail`, { message, saveToSentItems: false });
    if (!res.ok) console.error('access alert failed:', res.status, JSON.stringify(res.data));
  } catch (err) {
    console.error('access alert failed:', err && err.message ? err.message : err);
  }
}

export { UserError as QuoteUserError };
export { getToken as graphToken, graph as graphCall };      // for the contact form on 360 tours (_lib/tours.js)

// Email alert for each new person who signs up in the Novak app (novakgs.com/app) with a company code.
// Gregg, Dec 21 2026: "i get an email notification whenever a new person registers at novakgs.com/app".
// Sent through Graph the same way as the quote alerts (from QUOTE_ALERT_FROM, default info@novakgs.com).
// APP_SIGNUP_ALERT_TO overrides who gets it (default gregg@novakgs.com); APP_SIGNUP_ALERT_TO=off turns it off.
// Never throws: a failed email only leaves a line in the Pages log, and the sign-up itself is already saved.
export async function sendAppSignupAlert(env, s) {
  try {
    const to = String(env.APP_SIGNUP_ALERT_TO || 'gregg@novakgs.com').trim();
    if (!to || to.toLowerCase() === 'off') return { sent: false, reason: 'off' };
    if (!env.MS_TENANT_ID || !env.MS_CLIENT_ID || !env.GRAPH_CLIENT_SECRET) return { sent: false, reason: 'graph-not-configured' };
    const from = String(env.QUOTE_ALERT_FROM || 'info@novakgs.com').trim();
    const { subject, html } = appSignupEmail(s);
    const message = {
      subject,
      body: { contentType: 'HTML', content: html },
      toRecipients: to.split(/[,;]\s*/).filter(Boolean).map((address) => ({ emailAddress: { address } })),
    };
    if (EMAIL_OK.test(s.email || '')) message.replyTo = [{ emailAddress: { address: s.email, name: s.name || s.email } }];
    const token = await getToken(env);
    const res = await graph(token, 'POST', `/users/${encodeURIComponent(from)}/sendMail`, { message, saveToSentItems: false });
    if (!res.ok) { console.error('app sign-up alert failed:', res.status, JSON.stringify(res.data)); return { sent: false, reason: `graph-${res.status}` }; }
    return { sent: true };
  } catch (err) {
    console.error('app sign-up alert failed:', err && err.message ? err.message : err);
    return { sent: false, reason: 'error' };
  }
}
// s: name, phone (shown form), email, company, code, when (ms), portalUrl
export function appSignupEmail(s) {
  const when = new Date(s.when || Date.now()).toLocaleString('en-US', {
    timeZone: 'America/Chicago', weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit',
  }) + ' CT';
  const rows = [
    ['Name', s.name], ['Cell', s.phone], ['Email', s.email],
    ['Company', s.company ? `${s.company}${s.code ? ` (code ${s.code})` : ''}` : s.code], ['Signed up', when],
  ].filter(([, v]) => v);
  const link = s.portalUrl ? `<p><a href="${escHtml(s.portalUrl)}">Open the company portal</a> (Manage Team shows them as an Agent)</p>` : '';
  const html = `<p>A new person signed up in the Novak app at novakgs.com/app.</p>`
    + `<table cellpadding="4">${rows.map(([k, v]) => `<tr><td><b>${escHtml(k)}</b></td><td>${escHtml(v)}</td></tr>`).join('')}</table>`
    + `<p>They joined as an Agent and can see all of that company's listings until an agency admin changes it.</p>${link}`;
  return { subject: `New Novak app sign-up: ${s.name || s.phone}${s.company ? ' · ' + s.company : ''}`, html };
}
