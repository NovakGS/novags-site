// The review form on /clients/admin/requests/<job>/<order>/ (functions/_lib/sow.js serves it, behind the admin sign-in).
// Fills itself from the order or the last saved review, looks the tax parcels up on the Wisconsin Statewide Parcel Map,
// shows the price as it will print, and makes the Consent + SOW PDF here in the browser. It never sends anything to a client.
import { makeSow, price, estimate, money, quoted, KEYS } from './sow-pdf.js?v=20261230a';

const D = JSON.parse(document.getElementById('sow-data').textContent), B = D.prices, O = D.order || {};
const $ = (id) => document.getElementById(id), num = (v) => { const m = String(v ?? '').replace(/,/g, '').match(/\d+(\.\d+)?/); return m ? Number(m[0]) : 0; };
const val = (id) => $(id).value.trim(), on = (id) => $(id).checked;

// ---------------------------------------------------------------- what the form opens with
function start() {
  // a review saved before Novak360 was added has no choice for it: 'Experience' includes it, the others don't
  if (D.review) return { novak360: D.review.package === 'p3', ...D.review };
  const pkg = KEYS.find((k) => B.packages[k].name === String(O.pkg || '').split(' ')[0]) || 'p3', na = /^n\/?a$/i.test(O.accessNotes || ''), deal = D.discount || {};
  const notes = [na ? '' : O.accessNotes, 'notify' in O && !O.notify ? 'Notice before each visit is not needed.' : ''].filter(Boolean).join('\n');
  return { name: O.name, company: O.company, email: O.email, phone: O.phone, title: '', job: '', owner: O.landowner, notes, parcels: O.parcel, county: '', package: pkg, map3d: !!O.addOn3d || pkg === 'p3', novak360: !!O.addOn360 || pkg === 'p3',
    skip_see: !!O.skipSee, no_ground: !!O.noGroundPhotos, package_price: '', acres: O.acres, list_price: O.listPrice, discount_pct: deal.pct || '', discount_label: deal.label || '', exp_at_read: false, miles: '', delivery: '' };
}
const TEXT = ['name', 'company', 'email', 'phone', 'title', 'job', 'owner', 'notes', 'parcels', 'county', 'package', 'package_price', 'acres', 'list_price', 'discount_pct', 'discount_label', 'miles', 'delivery'];
const TICK = ['map3d', 'novak360', 'skip_see', 'no_ground', 'exp_at_read'];
const read = () => Object.fromEntries([...TEXT.map((k) => [k, val(k)]), ...TICK.map((k) => [k, on(k)])]);

// ---------------------------------------------------------------- tax parcels (same source and rules as parcels_job.py; owner names are never asked for)
const SERVICE = 'https://services3.arcgis.com/n6uYoouQZW75n5WI/ArcGIS/rest/services/Wisconsin_Statewide_Parcels_DB/FeatureServer/0';
const CLASS = { 1: 'Residential', 2: 'Commercial', 3: 'Manufacturing', 4: 'Agricultural', 5: 'Undeveloped', '5M': 'Agricultural forest', 6: 'Productive forest land', 7: 'Other' };
const SHORT = ['RD', 'ST', 'LN', 'DR', 'CT', 'PL', 'WY', 'TR', 'CR', 'PT', 'SQ', 'HY', 'AV'];
const cap = (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase(), flat = (t) => String(t || '').replace(/\W|_/g, '').toUpperCase();
const niceName = (v) => String(v || '').trim().split(/\s+/).filter(Boolean).map((w, i) => (i && /^(of|and|the)$/i.test(w) ? w.toLowerCase() : cap(w))).join(' ');
const niceAddr = (v) => String(v || '').trim().split(/\s+/).filter(Boolean).map((w) => (/^[a-z]/i.test(w) && !/\d/.test(w) && (w.length > 2 || SHORT.includes(w.toUpperCase())) ? cap(w) : w.toUpperCase())).join(' ');
const classes = (v) => [...new Set(String(v || '').split(/[,;/ ]+/).filter(Boolean).map((c) => CLASS[c.toUpperCase()] || c))].join(', ');
const ids = (t) => [...new Set(String(t || '').split(/[,;&\n]+|\band\b/).flatMap((p) => {
  p = p.replace(/^\s*(parcels?|pin|tax)?\s*(numbers?|no\.?|ids?|#)?\s*:?\s*/i, '').trim(); const w = p.split(/\s+/);
  return w.length > 1 && w.every((x) => /^\d{6,}$/.test(x)) ? w : [p];
}).map((x) => x.replace(/[^\w .\-/]/g, '').trim()).filter((x) => /\d{3}/.test(x)))];

async function ask(q) {
  const out = [];
  for (let off = 0; ;) {
    const r = await fetch(SERVICE + '/query', { method: 'POST', body: new URLSearchParams({ returnGeometry: 'true', outSR: 4326, f: 'geojson', resultOffset: off, resultRecordCount: 1000, ...q }) });
    const j = await r.json(); if (j.error) throw new Error(j.error.message || 'the parcel service returned an error');
    const f = j.features || []; out.push(...f); off += f.length;
    if (!f.length || !(j.exceededTransferLimit || (j.properties || {}).exceededTransferLimit)) return out.filter((x) => x.geometry);
  }
}
const ringsOf = (g) => (g.type === 'Polygon' ? g.coordinates : g.coordinates.flat());
// acres on the ground: WGS84 ellipsoid at the parcel, raised to Wisconsin's typical elevation (about 280 m)
function acresOf(g) {
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates, ys = polys.flat(2).map((p) => p[1]), ox = polys[0][0][0][0], oy = (Math.min(...ys) + Math.max(...ys)) / 2, f = oy * Math.PI / 180, e2 = 0.00669437999014, s = 1 - e2 * Math.sin(f) ** 2, a = 6378137;
  const kx = (a / Math.sqrt(s) + 280) * Math.cos(f) * Math.PI / 180, ky = (a * (1 - e2) / s ** 1.5 + 280) * Math.PI / 180;
  const area = (r) => Math.abs(r.reduce((t, p, i) => { const q = r[(i + 1) % r.length]; return t + (p[0] - ox) * (q[1] - oy) - (q[0] - ox) * (p[1] - oy); }, 0)) / 2 * kx * ky;
  return polys.reduce((t, p) => t + area(p[0]) - p.slice(1).reduce((u, h) => u + area(h), 0), 0) / 4046.8726;
}
function near(A, Bz, feet) {       // does any corner of one shape come within this many feet of the other's lines
  const ky = 364567, kx = ky * Math.cos(A[0][0][1] * Math.PI / 180), lim = feet * feet;
  const hit = (P, Q) => P.some((r) => r.some(([x, y]) => Q.some((s) => s.some((p, i) => {
    if (!i) return false; const ax = (s[i - 1][0] - x) * kx, ay = (s[i - 1][1] - y) * ky, dx = (p[0] - s[i - 1][0]) * kx, dy = (p[1] - s[i - 1][1]) * ky, L = dx * dx + dy * dy;
    const t = L ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / L)) : 0; return (ax + t * dx) ** 2 + (ay + t * dy) ** 2 <= lim;
  }))));
  return hit(A, Bz) || hit(Bz, A);
}
async function lookup(text, county) {
  const want = ids(text), keep = { outFields: 'PARCELID,TAXPARCELID,SITEADRESS,PLACENAME,CONAME,PROPCLASS' }; let hits, missing = [];
  const cty = county.replace(/county/i, '').replace(/[^A-Za-z. ]/g, '').trim().toUpperCase().replace(/^SAINT /, 'ST. '), inCty = cty ? ` AND UPPER(CONAME)='${cty}'` : '';
  if (want.length) {
    const list = [...new Set(want.flatMap((x) => [x, x.replace(/\W/g, '')]))].map((x) => `'${x}'`).join(',');
    hits = await ask({ ...keep, where: `(PARCELID IN (${list}) OR TAXPARCELID IN (${list}))${inCty}` });
    const have = new Set(hits.flatMap((h) => [flat(h.properties.PARCELID), flat(h.properties.TAXPARCELID)])); missing = want.filter((x) => !have.has(flat(x)));
  } else if (O.lat != null && O.lng != null) hits = await ask({ ...keep, geometry: `${O.lng},${O.lat}`, geometryType: 'esriGeometryPoint', inSR: 4326, spatialRel: 'esriSpatialRelIntersects' });
  else throw new Error('Type the tax parcel numbers.');
  if (!hits.length) throw new Error(`No tax parcels were found${want.length ? ' with those numbers' : ' at the map pin'}${cty ? ` in ${niceName(cty)} County` : ''}.`);
  const cs = [...new Set(hits.map((h) => niceName(h.properties.CONAME)))]; if (cs.length > 1) throw new Error(`Those numbers are in more than one county (${cs.join(', ')}). Type the county.`);
  const rows = hits.map((h) => {
    const p = h.properties, two = [String(p.TAXPARCELID || '').trim(), String(p.PARCELID || '').trim()];
    return { id: two[0] || two[1], also: two[0] && two[1] && two[0] !== two[1] ? two[1] : '', town: niceName(p.PLACENAME), county: niceName(p.CONAME), address: niceAddr(p.SITEADRESS), class: classes(p.PROPCLASS), raw: acresOf(h.geometry), rings: ringsOf(h.geometry) };
  }).sort((a, b) => b.raw - a.raw);
  rows.forEach((r) => { r.acres = Math.round(r.raw * 100) / 100; });
  const all = rows.flatMap((r) => r.rings), pts = all.flat(), b = [0, 1].flatMap((i) => [Math.min(...pts.map((p) => p[i])), Math.max(...pts.map((p) => p[i]))]), dy = 500 / 364567, dx = dy / Math.cos(b[2] * Math.PI / 180);
  const [round, info] = await Promise.all([ask({ outFields: 'PARCELID,TAXPARCELID', where: '1=1', geometry: [b[0] - dx, b[2] - dy, b[1] + dx, b[3] + dy].join(','), geometryType: 'esriGeometryEnvelope', inSR: 4326, spatialRel: 'esriSpatialRelIntersects' }),
    fetch(SERVICE + '?f=json').then((r) => r.json()).catch(() => ({}))]);
  const mine = new Set(rows.flatMap((r) => [flat(r.id), flat(r.also)]).filter(Boolean)), adjoining = round.filter((h) => !mine.has(flat(h.properties.TAXPARCELID)) && !mine.has(flat(h.properties.PARCELID))).map((h) => ({ rings: ringsOf(h.geometry) })).filter((a) => near(a.rings, all, 500));
  const uniq = (k) => [...new Set(rows.map((r) => r[k]).filter(Boolean))], addr = uniq('address'), rel = String(info.name || '').match(/V(\d{1,2})(\d{2})?_/), yr = String(info.name || '').match(/20\d\d/);
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
  return { missing, acres: Math.round(rows.reduce((t, r) => t + r.raw, 0) * 100) / 100, address: addr.join('; ') || 'No site address on record', town: uniq('town').join(', '), county: uniq('county').join(', '), rows,
    addressSentence: addr.length ? ` Site address${addr.length > 1 ? 'es' : ''}: ${addr.join('; ')}.` : ` The county has no site address on record for ${rows.length === 1 ? 'the parcel' : 'these parcels'}.`,
    source: `Parcel data: Wisconsin Statewide Parcel Map${rel ? ` V${Number(rel[1])}` : ''}${yr ? ` (${yr[0]})` : ''}, retrieved ${today} (statewide parcel service). Acres in the table are the parts of each parcel inside the boundary.`,
    map: { subject: rows.map((r) => ({ id: r.id, rings: r.rings })), adjoining } };
}

// ---------------------------------------------------------------- the screen
let prop = null, lookErr = '', busy = false, look = 0;
const options = (v) => ({ ...v, map3d: v.map3d || v.package === 'p3', novak360: v.novak360 || v.package === 'p3', skip_see: v.skip_see && v.package !== 'base', no_ground: v.no_ground && !v.skip_see, exp_at_read: v.exp_at_read && v.package === 'p3',
  package_price: num(v.package_price), list_price: num(v.list_price), discount_pct: num(v.discount_pct), miles: num(v.miles) });
// the acres the price uses: what is typed, so it matches what the client saw; blank uses the parcels' acres
const pricedAcres = (v) => num(v.acres) || (prop ? prop.acres : 0);
function spelling(v) {       // 'Jon' with john@...: a hint, nothing is changed
  const first = v.name.split(' ')[0].toLowerCase().replace(/[^a-z]/g, ''), box = v.email.split('@')[0].toLowerCase().split(/[^a-z]+/); if (first.length < 4 || box.includes(first)) return '';
  const far = (a, b) => { let p = [...Array(b.length + 1).keys()]; for (let i = 1; i <= a.length; i++) { const c = [i]; for (let j = 1; j <= b.length; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] !== b[j - 1])); p = c; } return p[b.length]; };
  const w = box.find((x) => x.length > 3 && far(x, first) === 1); return w ? `The email address spells the name ${cap(w)}. Check the spelling.` : '';
}
function checks(v, o, ac) {
  const out = [], must = (t) => out.push([1, t]), see = (t) => out.push([0, t]);
  if (!v.name) must('Add the contact name.'); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v.email)) must('Add a valid email.');
  if (lookErr) must(lookErr); else if (!prop) must('Waiting on the tax parcels.'); else if (prop.missing.length) must(`Not found on the state parcel map: ${prop.missing.join(', ')}. Fix or remove them.`);
  if (v.job && !/^\d{2}-\d{3}$/.test(v.job)) must('A job number looks like 26-247.'); if (o.discount_pct > 100) must('The discount is over 100%.');
  if (!v.owner) see('The landowner is blank. The signer would have to fill it in.'); if (!v.phone) see('The phone number is blank.'); const s = spelling(v); if (s) see(s);
  if (prop && num(v.acres) && Math.abs(num(v.acres) - prop.acres) > 0.01 * prop.acres) see(`The price uses ${v.acres} acres, but the parcels add up to ${prop.acres}.`);
  const first = KEYS.find((k) => B.packages[k].name === String(O.pkg || '').split(' ')[0]), same = first === v.package && !!O.skipSee === !!o.skip_see && !!O.noGroundPhotos === !!v.no_ground && (v.package === 'p3' || (!!O.addOn3d === !!v.map3d && !!O.addOn360 === !!v.novak360));
  if (!same) see('The package or options are not what the client asked for.');
  else if (ac && num(O.estimate) && estimate(B, o, num(O.acres) || ac) !== Math.round(num(O.estimate))) see(`The client saw ${O.estimate}, but these prices give ${money(estimate(B, o, num(O.acres) || ac))} for the same choices.`);
  return out;
}
const row = (cells, cls) => { const tr = document.createElement('tr'); tr.className = cls || ''; cells.forEach((t, i) => { const td = document.createElement('td'); td.textContent = t; if (i === cells.length - 1) td.className = 'n'; tr.append(td); }); return tr; };
function show() {
  const v = read(), o = options(v), ac = pricedAcres(v), p3 = v.package === 'p3';
  $('map3d').disabled = p3; $('novak360').disabled = p3; $('skip_see').disabled = v.package === 'base'; $('no_ground').disabled = v.skip_see && v.package !== 'base'; $('dealrow').hidden = !p3;
  const t = $('lines'); t.replaceChildren();
  let bad = checks(v, o, ac);
  if (ac) {
    const q = price(B, o, ac); q.lines.forEach((l) => t.append(row([l[0], l[1], money(l[2])]))); t.append(row(['Mileage', q.mileageDetail, q.mileage ? money(q.mileage) : 'Included'])); t.append(row(['Total', '', money(q.total)], 'total'));
    if (q.total < 0) bad.push([1, 'The total is below zero.']);
  } else t.append(row(['The price shows when the acres are known.', '', '']));
  const list = $('checks'); list.replaceChildren(...(bad.length ? bad : [[2, 'Nothing to fix.']]).map(([m, x]) => { const li = document.createElement('li'); li.className = ['see', 'must', 'fine'][m]; li.textContent = (m === 1 ? 'Needed: ' : m ? '' : 'Check: ') + x; return li; }));
  $('make').disabled = busy || bad.some(([m]) => m === 1);
}
async function find() {
  const me = ++look; prop = null; lookErr = ''; $('found').textContent = 'Looking up the tax parcels…'; $('ptable').replaceChildren(); show();
  try {
    const p = await lookup(val('parcels'), val('county')); if (me !== look) return; prop = p;
    $('found').textContent = `${p.rows.length} parcel${p.rows.length === 1 ? '' : 's'} · ${p.acres.toLocaleString('en-US')} acres · ${p.town}, ${p.county} County · ${p.address}`;
    $('ptable').replaceChildren(...p.rows.map((r) => row([r.id + (r.also ? ` (${r.also})` : ''), r.class, r.acres.toFixed(2)])));
  } catch (e) { if (me !== look) return; lookErr = e.message === 'Failed to fetch' ? 'The state parcel service could not be reached. Try Look Up Again.' : e.message; $('found').textContent = ''; }
  show();
}
// The card Make SOW puts under In Progress on the request's company portal (functions/_lib/agents.js shows it; Gregg, Dec 21):
// the same price as the PDF, the property's outline from the parcel lookup, and nothing about the requester.
function portalCard(v, o, ac, quoteNo) {
  const P = B.packages[v.package], q = price(B, o, ac), $$ = (n) => money(n).replace(/^–/, '−');
  const lines = [['Package', `${quoted(P.name)}: ${P.full}`]];
  const opts = [o.map3d && v.package !== 'p3' && '3D Interactive Parcel Map', o.novak360 && v.package !== 'p3' && 'Novak360™', o.skip_see && 'Listing Media left out', o.no_ground && 'No ground-level photos',
    o.exp_at_read && `${quoted('Experience')} for ${quoted('Read')} price`].filter(Boolean);
  if (opts.length) lines.push(['Options', opts.join('; ')]);
  lines.push(['Total acres', ac.toLocaleString('en-US', { maximumFractionDigits: 2 })]);
  if (prop && prop.rows.some((r) => r.address)) lines.push(['Address / location', prop.address]);
  if (prop && prop.rows.length) lines.push([prop.rows.length === 1 ? 'Parcel number' : 'Parcel numbers', prop.rows.map((r) => r.id).join(', ')]);
  const vla = q.lines.find((l) => l[0] === 'Value Listing Adjustment'); if (vla) lines.push([vla[0], `${$$(vla[2])}, ${vla[1]}`]);
  lines.push(['Mileage', q.mileage ? $$(q.mileage) : 'Included']);
  if (v.delivery) lines.push(['Target delivery', v.delivery]);
  const quote = { lines, note: `Quote ${quoteNo}.`, totalLabel: 'Quoted Price', total: $$(q.total) };
  if (q.discount > 0) {
    const pct = num(v.discount_pct);
    Object.assign(quote, { estimate: $$(q.total + q.discount), estimateLabel: 'Total Before Discounts', discount: { label: q.label + (pct && !q.label.includes('%') ? ` (${pct}%)` : ''), amount: '−' + money(q.discount) } });
  }
  // the outline: every ring of the subject parcels, thinned to about 600 points
  const rings = prop ? prop.map.subject.flatMap((s) => s.rings) : [], all = rings.reduce((t, r) => t + r.length, 0), step = Math.max(1, Math.ceil(all / 600));
  const shape = rings.map((r) => r.filter((p, i) => i % step === 0 || i === r.length - 1).map((p) => [Math.round(p[0] * 1e5) / 1e5, Math.round(p[1] * 1e5) / 1e5])).filter((r) => r.length >= 3);
  const counties = prop ? prop.county.split(', ').filter(Boolean) : [], county = counties.length ? `${counties.join(' and ')} Count${counties.length > 1 ? 'ies' : 'y'}` : '';
  const n = prop ? prop.rows.length : 0;
  return { name: v.title || v.owner || (prop && prop.address) || O.address || 'Quote', where: [prop && prop.town.split(', ').length === 1 ? prop.town : '', county].filter(Boolean).join(', '),
    ac: `About ${Math.round(ac).toLocaleString('en-US')} acres${n ? `, ${n} tax parcel${n === 1 ? '' : 's'}` : ''}`, shape, quote };
}
async function save(made, card, pdf, signLines) {
  const r = await fetch(D.saveUrl, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ review: read(), made, ...(card ? { card } : {}), ...(pdf ? { pdf } : {}), ...(signLines ? { signLines } : {}) }) }).catch(() => null);
  const j = r && r.ok ? await r.json().catch(() => ({})) : {};
  return j.ok ? j : null;   // j.email: what happened with the "quote is ready" email to the agent
}
// keeps the PDF just made on the server, for the View the Quote PDF link on the portal's card (Gregg, Dec 22)
async function keepPdf(blob) {
  const r = await fetch(D.pdfUrl, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/pdf' }, body: blob }).catch(() => null);
  return !!(r && r.ok && (await r.json().catch(() => ({}))).ok);
}
const say = (t) => { $('msg').textContent = t; };
async function make() {
  const v = read(), o = options(v); busy = true; show(); say('Making the PDF…');
  try {
    const name = `${v.job || D.quoteNo} Land Access Consent and SOW-Quote.pdf`, quoteNo = v.job ? `Q-${v.job}` : D.quoteNo;
    const pdf = await makeSow({ prices: B, options: o, acres: pricedAcres(v), client: { name: v.name, company: v.company, email: v.email, phone: v.phone }, owner: v.owner, accessNotes: v.notes, title: v.title, job: v.job, quoteNo, property: prop });
    const a = $('file'); if (a.href) URL.revokeObjectURL(a.href); a.href = URL.createObjectURL(pdf); a.download = name; a.textContent = `Download ${name} again`; $('done').hidden = false; $('open').href = a.href; a.click();
    let card = null; try { card = portalCard(v, o, pricedAcres(v), quoteNo); } catch (e) { console.error(e); }
    const kept = (D.portal || D.quotePage) && card ? await keepPdf(pdf) : false;   // a public request's PDF goes on its own quote page
    const saved = await save(true, card, kept ? name : '', kept ? pdf.signLines : null);
    say(!saved ? 'The PDF is in your downloads. Nothing was sent. This review could not be saved, so sign in again before you leave the page.'
      : `The PDF is in your downloads, and this review is saved.${D.portal && card ? ` It’s under In Progress on ${D.portal} portal${kept ? ', with a View the Quote PDF link' : ', but its PDF couldn’t be added there, so make the SOW again to add the link'}.` : D.quotePage && card ? ` It’s on the requester’s quote page${kept ? ', with its PDF' : ', but its PDF couldn’t be added there, so make the SOW again to add it'}.` : ''} ${saved.email || 'Nothing was sent.'}`);
  } catch (e) { console.error(e); say('The PDF was not made: ' + e.message); }
  busy = false; show();
}

const S = start(); $('package').replaceChildren(...KEYS.map((k) => new Option(`${quoted(B.packages[k].name)}: ${B.packages[k].full}`, k)));
TEXT.forEach((k) => { $(k).value = S[k] ?? ''; }); TICK.forEach((k) => { $(k).checked = !!S[k]; });
$('review').addEventListener('input', (e) => { if (['parcels', 'county'].includes(e.target.id)) { look++; prop = null; lookErr = 'The parcels changed. Press Look Up Again.'; $('found').textContent = ''; $('ptable').replaceChildren(); } say(''); show(); });
$('review').addEventListener('submit', (e) => e.preventDefault());
$('find').addEventListener('click', find); $('make').addEventListener('click', make);
$('save').addEventListener('click', async () => { say('Saving…'); say((await save(false)) ? 'Saved.' : 'Not saved. Sign in again and retry.'); });
find();
