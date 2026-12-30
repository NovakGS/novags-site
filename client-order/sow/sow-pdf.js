// Novak|GS Land Access Consent (Form 2) and Scope of Work and Quote (Form 3) as one PDF, made in the admin's browser.
// A port of 99_Tools\RE_Forms (forms.py, novak_re_common.py, portal_quote.py) on Gregg's PC: same wording, positions and
// prices. If a form changes there, change it here too. Only filled forms are made; a detail left blank becomes a
// fill-in box. Prices come from functions/_lib/portal_pricing.json through the admin page. Nothing is sent anywhere.
const NAVY = '1F3444', ORANGE = 'F26B1D', GREY = '5F6B76', LIGHT = 'C9CFD5', SHADE = 'F3F5F7', TINT = 'FDF1E9', BLACK = '000000', WHITE = 'FFFFFF';
const PAGE_W = 612, PAGE_H = 792, MARGIN = 43.2, CONTENT_W = PAGE_W - 2 * MARGIN, FH = 14, GAP = 8, BOTTOM = 50;
const FOOTER = 'Novak Geospatial Solutions™, a BUCK2NINETY LLC company  |  info@novakgs.com  |  608-820-0224  |  novakgs.com';
const NOVAK = { name: 'Gregg Sosoka', company: 'Novak Geospatial Solutions™', email: 'info@novakgs.com', phone: '608-820-0224' };
export const KEYS = ['base', 'p1', 'p2', 'p3'];
const ACCESS_NOTE = 'This quote depends on Novak|GS having access to the interior of the property for drone launch sites. If launch sites inside the property can’t be reached, the scope and price will be reviewed with you before any work is done.';
const MILES_INCLUDED = 50, MILE_RATE = 0.76, VALID_DAYS = 30;      // RE_Forms\re_pricing.json

// the 3D Interactive Map's features (Gregg, Dec 30). The flight routes and photo points are the Listing Media flight's, so they go when it is left out
const scope3d = (n, skip) => `fly around the property in any browser; canopy height, ${skip ? '' : '3D flight routes, photo points at drone height, '}contours, shaded elevation, and measuring; 59-second YouTube fly-thru for social media`;
const scope360 = (n) => `up to ${n.viewpoints} linked aerial 360 viewpoints, with the property lines and up to ${n.labels} labels`;
const SCOPE = {
  base: [['Edited aerial photos', 'up to 25, MLS-ready; 8 with the property lines marked'],
    ['Edited aerial video', '60–90 seconds set to music; MLS-compliant (unbranded) and branded versions'],
    ['Ground-level exterior photos', 'up to 10, edited'],
    ['Raw aerial video clips', 'up to 5, unedited, for your in-house media editor if you have one']],
  p1: [['High resolution aerial map and elevation models', 'RTK orthomosaic at 1.5-in pixels; drone surface and bare-earth'],
    ['Terrain', 'shaded relief, slope classes, 2-ft contours, south-facing slopes, drainage paths, cross-sections'],
    ['Parcels and assessment', 'tax parcels, boundary dimensions, roads, assessment records'],
    ['Floodplain and water', 'FEMA zones, wetlands, streams, ponds'],
    ['Zoning and permits', 'zoning, shoreland and wetland districts, resource corridors, permits'],
    ['Soils, geology, and wells', 'soil map units and ratings, depth to bedrock, well records'],
    ['Property history', 'USGS topo maps back to 1907, land use by year'],
    ['Public land and DNR records nearby', ''],
    ['Interactive map and downloads', 'report (PDF), Google Earth, GIS layers, onX and Gaia GPS files']],
  p2: [['Candidate build sites, driveway routes, and pond screening', 'conceptual'],
    ['Buildings, driveway grade, and cover acres', ''],
    ['Cover, canopy height, and field edges', 'LiDAR'],
    ['Terrain read and Terrain Guide', 'ridges, draws, benches, travel hubs; two-page overview']],
  p3: [['Night thermal map and wildlife count', 'aligned to the aerial; likely and possible groups'],
    ['Baselines for repeat visits', 'cover and canopy, erosion watch lines, repeat photo points (GPX)'],
    ['3D Interactive Map', scope3d],
    // how many of each: client-order/novak360-price.json (scope360 fills them in)
    ['With Novak360™', scope360]],
};

// ---------------------------------------------------------------- prices (portal_quote.py)
const fix = (v, d = 2) => Number(v).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const gen = (v) => Number(Number(v).toPrecision(6)).toLocaleString('en-US', { maximumFractionDigits: 6 });
const round2 = (v) => Number(v.toFixed(2));
export const money = (v) => (v < 0 ? '–' : '') + '$' + fix(Math.abs(v)).replace(/\.00$/, '');
export const quoted = (n) => `‘${n}’ the Land Package`;
const whole = (x) => Math.floor(x + 0.5 + 1e-9);
function at(o, acres, pct = 0) {       // discounted rates are rounded down to the cent, as on the portal's Pricing tab
  if (!pct) return whole(o.base + o.rate * acres);
  const c = (v) => Math.floor(v * (100 - pct) + 1e-6) / 100;
  return whole(c(o.base) + c(o.rate) * acres);
}
// the 3D map and Novak360 add-ons: a package plus its add-ons never costs more than 'Experience' at the same acreage (Gregg, Dec 22)
function addOns(B, o, acres) {
  const room = Math.max(0, at(B.packages.p3, acres) - at(B.packages[o.package], acres));
  return Math.min(room, (o.map3d ? at(B.map3d, acres) : 0) + (o.novak360 && B.novak360 ? at(B.novak360, acres) : 0));
}
// the portal's "Estimated Total, Before Discounts" for the same choices
export function estimate(B, o, acres) {
  let t = at(B.packages[o.package], acres);
  if (o.package !== 'p3') t += addOns(B, o, acres);
  if (o.skip_see && o.package !== 'base') t -= whole(at(B.packages.base, acres) * B.skip_see_share);
  else if (o.no_ground) t -= B.no_ground_credit;
  return t;
}
// o: package, map3d, novak360, skip_see, no_ground, list_price, discount_pct, discount_label, exp_at_read, miles, package_price (typed in, else the portal price)
export function price(B, o, acres) {
  const pkg = o.package, P = B.packages[pkg], pct = Math.max(0, Math.min(100, Number(o.discount_pct) || 0)), own = Number(o.package_price) || 0;
  const full = own || at(P, acres);
  let net = own ? round2(own * (1 - pct / 100)) : at(P, acres, pct), before = full;
  const lines = [[`${quoted(P.name)} · ${P.full}`, own ? `agreed package price for ${gen(round2(acres))} acres` : `${money(P.base)} + $${fix(P.rate)}/acre for ${gen(round2(acres))} acres`, full]];
  const lp = Number(o.list_price) || 0, cap = round2(lp * B.cap_pct / 100);
  if (lp && full > cap && !own) {
    lines.push(['Value Listing Adjustment', `capped at ${gen(B.cap_pct)}% of the $${fix(lp, 0)} listing price`, round2(cap - full)]);
    before = cap; net = Math.min(net, round2(cap * (1 - pct / 100)));
  }
  const deal = !!o.exp_at_read && pkg === 'p3';
  if (deal) net = Math.min(net, at(B.packages.p1, acres, pct));
  // a package plus its add-ons (the 3D map, then Novak360) never costs more than 'Experience' would for the same listing:
  // with a listing price, 'Experience' gets the same 0.6% Value Listing Cap first (Gregg, Dec 22 "Yes, cap"; same as the PC quote maker)
  if (pkg !== 'p3') for (const [want, item, a] of [[o.map3d, '3D Interactive Map', B.map3d], [o.novak360, 'Novak360™', B.novak360]]) {
    if (!want || !a) continue;
    const std = at(a, acres);
    let e = at(B.packages.p3, acres), en = at(B.packages.p3, acres, pct);
    if (lp && e > cap) { e = cap; en = Math.min(en, round2(cap * (1 - pct / 100))); }
    const amt = round2(Math.max(0, Math.min(std, e - before))), held = amt < std;
    lines.push([item, `${money(a.base)}${a.rate ? ` + $${fix(a.rate)}/acre` : ' at any acreage'}${held ? `, held to the ${quoted('Experience')} price` : ''}`, amt]); before += amt;
    net += Math.max(0, Math.min(at(a, acres, pct), en - net));
  }
  const skip = !!o.skip_see && pkg !== 'base';
  if (skip) {
    const s = whole(at(B.packages.base, acres) * B.skip_see_share);
    lines.push(['Listing Media left out', `${gen(B.skip_see_share * 100)}% of ${quoted('See')} price`, -s]); before -= s;
    net -= whole(at(B.packages.base, acres, pct) * B.skip_see_share);
  }
  const off = round2(before - net), label = String(o.discount_label || '').trim() || 'Discount';
  if (off > 0) {
    let d = pct ? `${gen(pct)}% off` : '';
    if (deal) d = `${quoted('Experience')} for ${quoted('Read')} price${d ? ', ' + d : ''}`;
    lines.push([label, d, -off]);
  }
  if (o.no_ground && !skip) lines.push(['No ground-level photos', 'subtracted from the package price', -B.no_ground_credit]);
  const subtotal = round2(lines.reduce((t, l) => t + l[2], 0)), miles = Number(o.miles) || 0, bill = Math.max(0, Math.round((miles - MILES_INCLUDED) * 10) / 10);
  const mileage = round2(bill * MILE_RATE);
  const mileageDetail = miles ? `${gen(miles)} round-trip miles; first ${MILES_INCLUDED} included${bill ? `; ${gen(bill)} × $${fix(MILE_RATE)}` : ''}`
    : `Included up to ${MILES_INCLUDED} round-trip miles from Cross Plains`;
  return { lines, subtotal, discount: Math.max(0, off), label, mileage, mileageDetail, total: round2(subtotal + mileage) };
}
function includesText(B, pkg, skip) {
  const n = KEYS.slice(skip ? 1 : 0, KEYS.indexOf(pkg)).map((k) => B.packages[k].name);
  if (pkg === 'base') return 'Listing Media.';
  if (!n.length) return 'Listing Media is left out at your request.';
  if (n.length === 1) return `Includes ${quoted(n[0])}.`;
  const q = n.map((x, i) => `‘${x}${n.length > 2 && i < n.length - 1 ? ',' : ''}’`);
  return `Includes ${q.slice(0, -1).join(' ')} and ${q[q.length - 1]} the Land Packages.`;
}

// ---------------------------------------------------------------- text: Windows-1252, the standard Helvetica fonts
const W_REG = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584,761,556,0,222,556,333,1000,556,556,333,1000,667,333,1000,0,611,0,0,222,222,333,333,350,556,1000,333,1000,500,333,944,0,500,667,278,333,556,556,556,556,260,556,333,737,370,556,584,333,737,333,400,584,333,333,333,556,537,278,333,333,365,556,834,834,834,611,667,667,667,667,667,667,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,500,556,556,556,556,278,278,278,278,556,556,556,556,556,556,556,584,611,556,556,556,556,500,556,500];
const W_BOLD = [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584,761,556,0,278,556,500,1000,556,556,333,1000,667,333,1000,0,611,0,0,278,278,500,500,350,556,1000,333,1000,556,333,944,0,500,667,278,333,556,556,556,556,280,556,333,737,370,556,584,333,737,333,400,584,333,333,333,611,556,278,333,333,365,556,834,834,834,611,722,722,722,722,722,722,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,556,556,556,556,556,278,278,278,278,611,611,611,611,611,611,611,584,611,611,611,611,611,556,611,556];
const CP = { '€': 128, '‚': 130, 'ƒ': 131, '„': 132, '…': 133, '†': 134, '‡': 135, 'ˆ': 136, '‰': 137, 'Š': 138, '‹': 139, 'Œ': 140, 'Ž': 142, '‘': 145, '’': 146,
  '“': 147, '”': 148, '•': 149, '–': 150, '—': 151, '˜': 152, '™': 153, 'š': 154, '›': 155, 'œ': 156, 'ž': 158, 'Ÿ': 159, '−': 150, '\u2011': 45, '\u202f': 160 };
const bytes = (s) => [...String(s).normalize('NFC')].map((ch) => { const c = ch.codePointAt(0); return CP[ch] || ((c >= 32 && c < 127) || (c >= 160 && c < 256) ? c : 63); });
const hexOf = (s) => '<' + bytes(s).map((b) => b.toString(16).padStart(2, '0')).join('') + '>';
const utf16 = (s) => { let h = '<FEFF'; for (let i = 0; i < String(s).length; i++) h += String(s).charCodeAt(i).toString(16).padStart(4, '0'); return h + '>'; };
const width = (s, size, bold) => { const w = bold ? W_BOLD : W_REG; return bytes(s).reduce((t, b) => t + w[b - 32], 0) * size / 1000; };
function split(text, size, max, bold) {
  const out = [];
  for (const para of String(text).split('\n')) {
    let cur = '';
    for (const wd of para.split(/\s+/).filter(Boolean)) {
      const t = cur ? cur + ' ' + wd : wd;
      if (cur && width(t, size, bold) > max) { out.push(cur); cur = wd; } else cur = t;
    }
    out.push(cur);
  }
  return out;
}

// ---------------------------------------------------------------- a small PDF writer
const n2 = (v) => String(Math.round(v * 1000) / 1000);
const rgb = (h) => [0, 2, 4].map((i) => n2(parseInt(h.slice(i, i + 2), 16) / 255)).join(' ');
class Canvas {
  constructor() { this.pages = []; this.names = new Set(); this.signLines = []; }
  add() { this.pages.push({ ops: [], fields: [], form: this.form }); }
  get page() { return this.pages[this.pages.length - 1]; }
  op(s) { this.page.ops.push(s); }
  text(x, y, s, size, { bold = false, color = BLACK, align = 'l' } = {}) {
    if (s === '' || s == null) return;
    if (align !== 'l') x -= width(s, size, bold) / (align === 'c' ? 2 : 1);
    this.op(`BT ${rgb(color)} rg /${bold ? 'FB' : 'FR'} ${n2(size)} Tf ${n2(x)} ${n2(y)} Td ${hexOf(s)} Tj ET`);
  }
  rect(x, y, w, h, { fill, stroke, lw = 0.8 } = {}) {
    this.op(`${fill ? rgb(fill) + ' rg ' : ''}${stroke ? rgb(stroke) + ' RG ' + n2(lw) + ' w ' : ''}${n2(x)} ${n2(y)} ${n2(w)} ${n2(h)} re ${fill && stroke ? 'B' : fill ? 'f' : 'S'}`);
  }
  line(x1, y1, x2, y2, color, lw) { this.op(`${rgb(color)} RG ${n2(lw)} w ${n2(x1)} ${n2(y1)} m ${n2(x2)} ${n2(y2)} l S`); }
  field(name, x, y, w, h, size, tip, multiline, line) {
    let nm = name, i = 2;
    while (this.names.has(nm)) nm = `${name}_form${i++}`;
    this.names.add(nm); this.page.fields.push({ name: nm, x, y, w, h, size, tip: tip || name, multiline, line });
  }
}

async function deflate(u8) {
  const st = new Blob([u8]).stream().pipeThrough(new CompressionStream('deflate'));
  return new Uint8Array(await new Response(st).arrayBuffer());
}
async function logoData(src) {
  const bmp = await createImageBitmap(await (await fetch(src)).blob(), { premultiplyAlpha: 'none' });
  const cv = document.createElement('canvas'); cv.width = bmp.width; cv.height = bmp.height;
  const g = cv.getContext('2d'); g.drawImage(bmp, 0, 0);
  const d = g.getImageData(0, 0, bmp.width, bmp.height).data, n = bmp.width * bmp.height, c = new Uint8Array(n * 3), a = new Uint8Array(n);
  for (let i = 0; i < n; i++) { c[i * 3] = d[i * 4]; c[i * 3 + 1] = d[i * 4 + 1]; c[i * 3 + 2] = d[i * 4 + 2]; a[i] = d[i * 4 + 3]; }
  return { w: bmp.width, h: bmp.height, rgb: await deflate(c), alpha: await deflate(a) };
}
async function writePdf(c, logo, title) {
  const enc = new TextEncoder(), objs = [], put = (body, stream) => { objs.push({ body, stream }); return objs.length; };
  const cat = put(''), tree = put('');
  const font = (n) => put(`<</Type/Font/Subtype/Type1/BaseFont/${n}/Encoding/WinAnsiEncoding>>`), fr = font('Helvetica'), fb = font('Helvetica-Bold');
  const img = (cs, data, extra = '') => put(`<</Type/XObject/Subtype/Image/Width ${logo.w}/Height ${logo.h}/ColorSpace/${cs}/BitsPerComponent 8/Filter/FlateDecode${extra}/Length ${data.length}>>`, data);
  const mask = img('DeviceGray', logo.alpha), im = img('DeviceRGB', logo.rgb, `/SMask ${mask} 0 R`), gs = put('<</Type/ExtGState/ca 0.85>>');
  const kids = [], fields = [];
  for (const p of c.pages) {
    const pg = put(''), z = await deflate(enc.encode(p.ops.join('\n'))), cont = put(`<</Filter/FlateDecode/Length ${z.length}>>`, z), an = [];
    for (const f of p.fields) {
      const ap = enc.encode(f.line ? '/Tx BMC EMC' : `q 1 1 1 rg ${rgb(LIGHT)} RG 0.8 w 0.4 0.4 ${n2(f.w - 0.8)} ${n2(f.h - 0.8)} re B Q /Tx BMC EMC`);
      const a = put(`<</Type/XObject/Subtype/Form/BBox[0 0 ${n2(f.w)} ${n2(f.h)}]/Resources<</Font<</FR ${fr} 0 R>>>>/Length ${ap.length}>>`, ap);
      an.push(put(`<</Type/Annot/Subtype/Widget/FT/Tx/T${utf16(f.name)}/TU${utf16(f.tip)}/F 4/P ${pg} 0 R/Rect[${n2(f.x)} ${n2(f.y)} ${n2(f.x + f.w)} ${n2(f.y + f.h)}]`
        + `/Ff ${f.multiline ? 4096 : 0}/DA(/FR ${n2(f.size)} Tf 0 g)/MK<<${f.line ? '' : `/BC[${rgb(LIGHT)}]/BG[1 1 1]`}>>/BS<</W ${f.line ? 0 : 0.8}/S/S>>/AP<</N ${a} 0 R>>>>`));
    }
    fields.push(...an); kids.push(pg);
    objs[pg - 1].body = `<</Type/Page/Parent ${tree} 0 R/MediaBox[0 0 ${PAGE_W} ${PAGE_H}]/Contents ${cont} 0 R/Resources<</Font<</FR ${fr} 0 R/FB ${fb} 0 R>>/XObject<</Logo ${im} 0 R>>/ExtGState<</G85 ${gs} 0 R>>>>${an.length ? `/Annots[${an.map((x) => x + ' 0 R').join(' ')}]` : ''}>>`;
  }
  objs[tree - 1].body = `<</Type/Pages/Count ${kids.length}/Kids[${kids.map((k) => k + ' 0 R').join(' ')}]>>`;
  objs[cat - 1].body = `<</Type/Catalog/Pages ${tree} 0 R${fields.length ? `/AcroForm<</Fields[${fields.map((x) => x + ' 0 R').join(' ')}]/NeedAppearances true/DA(/FR 9 Tf 0 g)/DR<</Font<</FR ${fr} 0 R>>>>>>` : ''}>>`;
  const info = put(`<</Title${utf16(title)}/Author${utf16('Novak Geospatial Solutions')}>>`);
  const out = [], off = []; let len = 0; const w = (x) => { const b = typeof x === 'string' ? enc.encode(x) : x; out.push(b); len += b.length; };
  w('%PDF-1.5\n'); w(new Uint8Array([37, 226, 227, 207, 211, 10]));
  objs.forEach((o, i) => { off.push(len); w(`${i + 1} 0 obj\n${o.body}\n`); if (o.stream) { w('stream\n'); w(o.stream); w('\nendstream\n'); } w('endobj\n'); });
  const x = len; w(`xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${off.map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<</Size ${objs.length + 1}/Root ${cat} 0 R/Info ${info} 0 R>>\nstartxref\n${x}\n%%EOF\n`);
  return new Blob(out, { type: 'application/pdf' });
}

// ---------------------------------------------------------------- flowing pages (forms.py Flow)
const label = (c, x, y, s) => c.text(x, y, s, 7.3, { bold: true, color: GREY });
function boxed(c, name, x, y, w, h, value, { size = 9, multiline = false, tip } = {}) {
  if (value == null || value === '') { c.field(name, x, y, w, h, multiline ? 8.5 : size, tip, multiline); return; }
  c.rect(x, y, w, h, { fill: WHITE, stroke: LIGHT });
  const lines = multiline || h > FH + 2 ? split(value, size, w - 6) : [String(value)], top = lines.length > 1 || h > FH + 2 ? y + h - 3 - size : y + (h - size) / 2 + 1.5;
  lines.forEach((l, i) => c.text(x + 3, top - i * (size + 2.5), l, size));
}
class Flow {
  constructor(c, form, title, subtitle) { this.c = c; c.form = form; c.add(); this.y = this.header(title, subtitle); }
  header(title, subtitle) {
    const c = this.c, top = PAGE_H - 32.4, lw = 126, lh = lw * 262 / 571, x = PAGE_W - MARGIN;
    c.op(`q ${n2(lw)} 0 0 ${n2(lh)} ${n2(MARGIN)} ${n2(top - lh)} cm /Logo Do Q`);
    c.text(x, top - 12, 'Novak Geospatial Solutions™', 10.5, { bold: true, color: NAVY, align: 'r' });
    c.text(x, top - 24, 'ELEVATED DATA  |  GROUNDED TRUTH', 7.5, { bold: true, color: NAVY, align: 'r' });
    c.text(x, top - 35, 'info@novakgs.com  |  608-820-0224', 7.5, { color: GREY, align: 'r' }); c.text(x, top - 45, 'novakgs.com', 7.5, { color: GREY, align: 'r' });
    const y = top - lh - 8; c.line(MARGIN, y, PAGE_W - MARGIN, y, LIGHT, 0.6);
    if (!title) return y;
    c.text(PAGE_W / 2, y - 24, title, 16, { bold: true, color: NAVY, align: 'c' }); c.text(PAGE_W / 2, y - 37, subtitle, 9, { color: GREY, align: 'c' });
    return y - 50;
  }
  newPage() { this.c.add(); this.y = this.header() - 14; }
  need(h) { if (this.y - h < BOTTOM) this.newPage(); }
  section(s, room = 40, size = 0) {
    if (size) { this.need(room + 22); this.y -= 11; this.c.text(MARGIN, this.y, s, size, { bold: true, color: NAVY }); this.y -= 8; return; }
    this.need(room + 14); this.y -= 12; this.c.text(MARGIN, this.y, s, 10.5, { bold: true, color: NAVY }); this.y -= 11;
  }
  para(s, size = 8.9, color = BLACK, lead = 11.6) {
    const l = split(s, size, CONTENT_W); this.need(lead * l.length + 3);
    l.forEach((t) => { this.c.text(MARGIN, this.y - size, t, size, { color }); this.y -= lead; }); this.y -= 3;
  }
  runs(parts, size = 8.9, lead = 11.6) {
    const sp = width(' ', size), lines = []; let cur = [], cw = 0;
    for (const [t, b] of parts) for (const wd of t.split(/\s+/).filter(Boolean)) {
      const ww = width(wd, size, b); if (cur.length && cw + sp + ww > CONTENT_W) { lines.push(cur); cur = []; cw = 0; }
      cw += (cur.length ? sp : 0) + ww; cur.push([wd, b, ww]);
    }
    if (cur.length) lines.push(cur);
    this.need(lead * lines.length + 3);
    for (const ln of lines) { let x = MARGIN; for (const [wd, bold, ww] of ln) { this.c.text(x, this.y - size, wd, size, { bold }); x += ww + sp; } this.y -= lead; }
    this.y -= 3;
  }
  grid(pairs, lw, rowH, boxH, size) {
    const colw = (CONTENT_W - GAP) / 2;
    for (let i = 0; i < pairs.length; i += 2) {
      const row = pairs.slice(i, i + 2), n = Math.max(...row.map((p) => (p[2] ? split(p[2], size, colw - lw - 6).length : 1))), more = (n - 1) * (size + 2.5) + (n > 1 ? 3 : 0);
      this.need(rowH + more + 1);
      row.forEach(([lab, name, val], j) => { const x = MARGIN + j * (colw + GAP); label(this.c, x, this.y - boxH + 3.5, lab); boxed(this.c, name, x + lw, this.y - boxH - more, colw - lw, boxH + more, val, { size, tip: lab }); });
      this.y -= rowH + more;
    }
  }
  tableHead(cols, h = 15, size = 8.2) {
    this.c.rect(MARGIN, this.y - h, CONTENT_W, h, { fill: NAVY });
    for (const [x, s, right] of cols) this.c.text(x, this.y - h + (h - size) / 2 + 1.2, s, size, { bold: true, color: WHITE, align: right ? 'r' : 'l' });
    this.y -= h;
  }
  rule() { this.c.line(MARGIN, this.y, MARGIN + CONTENT_W, this.y, LIGHT, 0.4); }
}
function signatures(f, who, title, compact) {
  const c = f.c, [sh, rh, fs] = compact ? [22, 14, 8] : [28, 17, 9], bw = (CONTENT_W - 28.8) / 2, lw = 72; f.need(16 + sh + 5 * rh + 6);
  const top = f.y; let y = top;
  for (const [side, x] of [['client', MARGIN]]) {   // the client signs alone (Gregg, Dec 20: "it only needs the client's"; same as forms.py)
    y = top; c.text(x, y - 9, side === 'client' ? title : 'Accepted by Novak Geospatial Solutions™', compact ? 8 : 8.8, { bold: true, color: NAVY }); y -= compact ? 14 : 18;
    // where the signature and date lines are, for SignWell signing on these lines (Gregg, Dec 22: "On the SOW's own lines";
    // functions/_lib/signwell.js). PDF points, origin bottom left; page counts from 1.
    const at = { page: c.pages.length, x0: x + lw, x1: x + bw, sh, rh };
    for (const [lab, key, h] of [['Signature:', '', sh], ['Printed Name:', 'name', rh], ['Title / Company:', 'company', rh], ['Email:', 'email', rh], ['Phone:', 'phone', rh], ['Date:', '', rh]]) {
      y -= h; label(c, x, y + 3, lab); c.line(x + lw, y, x + bw, y, BLACK, 0.6);
      if (lab === 'Signature:') at.sigY = y; else if (lab === 'Date:') { at.dateY = y; c.signLines.push(at); }
      if (!key) continue;
      const v = side === 'novak' ? NOVAK[key] : who[key];
      if (!v) { c.field('signer_' + key, x + lw, y + 1, bw - lw, rh - 3, fs, 'Signer ' + lab.replace(':', ''), false, true); continue; }
      if (width(v, fs) > bw - lw - 2) { const ls = compact ? 6.2 : 7; split(v, ls, bw - lw - 2).slice(0, 2).reverse().forEach((ln, k) => c.text(x + lw + 2, y + 2 + k * (ls + 0.3), ln, ls)); } else c.text(x + lw + 2, y + 2.5, v, fs);
    }
  }
  f.y = y - 6;
}

// ---------------------------------------------------------------- Form 2
const numWord = (n) => ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'][n] || String(n);
const the = (t) => (/^(Town|City|Village)\b/.test(t || '') ? 'the ' + t : t);
const countyPhrase = (c) => (!c ? 'the county shown below' : /count/i.test(c) ? c : c + ' County');
function form2(c, d) {
  const pr = d.property, f = new Flow(c, 'Form 2', 'Land Access Consent Form', 'Permission to Access Property for Drone Data Collection'), rows = pr.rows, n = rows.length;
  f.section('1. Property');
  f.runs([[`${numWord(n)} tax parcel${n === 1 ? '' : 's'}, ${fix(pr.acres)} acres inside the property boundary, in ${the(pr.town) || 'the municipality shown below'}, ${countyPhrase(pr.county)}, Wisconsin (the “Property”), shown on the parcel map in`, false], ['Exhibit A.', true], [pr.addressSentence || '', false]]);
  f.need(22); label(c, MARGIN, f.y - 10, 'Owner of Record'); boxed(c, 'owner_of_record', MARGIN + 78, f.y - 14, CONTENT_W - 78, FH, d.owner, { tip: 'Owner of record' }); f.y -= 22;
  f.need(40); f.tableHead([[MARGIN + 5, 'Tax Parcel #'], [MARGIN + 150, 'Municipality'], [MARGIN + 262, 'County'], [MARGIN + 395, 'Acres in Boundary', true], [MARGIN + 405, 'Property Class']]);
  for (const p of rows) {
    const cl = split(p.class || '', 8.3, CONTENT_W - 410), h = Math.max(16, 6 + 10 * cl.length); f.need(h); const b = f.y - 11;
    c.text(MARGIN + 5, b, p.id + (p.also ? ` (${p.also})` : ''), 8.3); c.text(MARGIN + 150, b, p.town, 8.3); c.text(MARGIN + 262, b, p.county, 8.3); c.text(MARGIN + 395, b, fix(p.acres), 8.3, { align: 'r' });
    cl.forEach((l, k) => c.text(MARGIN + 405, b - 10 * k, l, 8.3)); f.y -= h; f.rule();
  }
  if (pr.source) { f.y -= 3; f.para(pr.source, 7.4, GREY, 9.4); }
  f.section('2. Purpose');
  f.para('Novak Geospatial Solutions™ (“Novak|GS”) requests permission to access the Property to collect aerial drone data for Land Intelligence packages used to market the Property, which may include aerial photo and video, orthomosaic mapping, elevation and contour data, 3D capture, and thermal imaging.');
  f.section('3. Scope of Access and Notice');
  f.para('Access is limited to the Property, on foot or by vehicle on existing access routes, to launch, operate, and recover the drone and to set temporary ground control targets, which will be removed. Flights may occur day or night (thermal). Novak|GS will not disturb livestock, crops, structures, or posted areas, will leave gates as found, and will notify the signer by call, text, or email before each visit.');
  const nh = d.accessNotes ? Math.max(90, 10 + 11.5 * split(d.accessNotes, 9, CONTENT_W - 6).length) : 90;
  f.section('4. Site and Access Details', 60 + nh);
  f.para(d.accessNotes ? 'As given with the request. Tell us before signing if anything is different.' : 'Completed by the signer.', 7.8, GREY, 10);
  label(c, MARGIN, f.y - 8, 'Special Notes, if applicable'); boxed(c, 'special_notes', MARGIN, f.y - 11 - nh, CONTENT_W, nh, d.accessNotes, { multiline: true, tip: 'Special Notes, if applicable' }); f.y -= 16 + nh;
  f.section('5. Term'); f.para('Effective on the date signed for 12 months. Either party may revoke this consent at any time by written notice (email is sufficient).');
  f.section('6. Operations and Data Use');
  f.para('All flights are conducted by an FAA Part 107 certificated remote operator in compliance with FAA regulations and Wisconsin law. Data may be used for the Property’s listing and marketing; any other use, including case study or portfolio use, requires separate written permission.');
  f.section('7. Authority and Signatures', 175);
  f.para('The signer represents that he or she is the owner of the Property or is authorized by the owner to grant this consent on the owner’s behalf.');
  f.y -= 4; signatures(f, d.client, 'Granted on Behalf of the Owner of Record', false);
  if (f.y - BOTTOM < 380) f.newPage(); else { f.y -= 10; c.line(MARGIN, f.y, MARGIN + CONTENT_W, f.y, LIGHT, 0.6); f.y -= 18; }
  // Exhibit A
  c.text(MARGIN, f.y - 4, 'EXHIBIT A', 12, { bold: true, color: NAVY }); f.y -= 22;
  split(`Parcel Map: Tax Parcel${n > 1 ? 's' : ''} ${rows.map((p) => p.id).join(', ')}`, 10, CONTENT_W, true).forEach((l, k) => { if (k) f.y -= 12; c.text(MARGIN, f.y, l, 10, { bold: true, color: NAVY }); });
  f.y -= 13; c.text(MARGIN, f.y, [pr.town, `${countyPhrase(pr.county)}, WI`, `${fix(pr.acres)} acres inside the boundary`, 'Property boundary in orange'].filter(Boolean).join(' · '), 8.6, { color: GREY }); f.y -= 12;
  const h = f.y - BOTTOM - 34, y0 = f.y - h; drawMap(c, pr.map, MARGIN, y0, CONTENT_W, h); c.rect(MARGIN, y0, CONTENT_W, h, { stroke: LIGHT });
  let lx = MARGIN; const ly = y0 - 12;
  for (const [col, lw, t] of [[ORANGE, 2.4, 'Property boundary'], [NAVY, 1, 'Tax parcels'], ['B9C0C6', 0.8, 'Adjoining parcels']]) { c.line(lx, ly + 2.5, lx + 18, ly + 2.5, col, lw); c.text(lx + 23, ly, t, 7.6); lx += 39 + width(t, 7.6); }
  c.text(MARGIN, ly - 12, 'Boundary is for identification only and is not a survey. Parcel lines are approximate, from the Wisconsin Statewide Parcel Map.', 7.4, { color: GREY });
}
// geo: { subject: [{ id, rings }], adjoining: [{ rings }] }, lon/lat. The boundary is the outside edge of the subject parcels: a wide
// orange line around every parcel, then the parcel fills over it, which leaves orange only where no other subject parcel touches.
function drawMap(c, geo, x0, y0, w, h) {
  const pts = geo.subject.flatMap((s) => s.rings.flat()), lat0 = pts.reduce((t, p) => t + p[1], 0) / pts.length, ky = 364567, kx = Math.cos(lat0 * Math.PI / 180) * ky;
  const ext = (i, k) => pts.reduce((m, p) => [Math.min(m[0], p[i] * k), Math.max(m[1], p[i] * k)], [Infinity, -Infinity]), [ax, bx] = ext(0, kx), [ay, by] = ext(1, ky);
  const s = Math.min(w * 0.8 / Math.max(bx - ax, 1), h * 0.8 / Math.max(by - ay, 1)), cx = x0 + w / 2 - (ax + bx) / 2 * s, cy = y0 + h / 2 - (ay + by) / 2 * s;
  const pt = (p) => [cx + p[0] * kx * s, cy + p[1] * ky * s], path = (rings) => rings.map((r) => r.map((p, i) => pt(p).map(n2).join(' ') + (i ? ' l' : ' m')).join(' ') + ' h').join(' ');
  c.op(`q ${n2(x0)} ${n2(y0)} ${n2(w)} ${n2(h)} re W n`); c.rect(x0, y0, w, h, { fill: 'F7F8F6' });
  geo.adjoining.forEach((a) => c.op(`${rgb('B9C0C6')} RG 0.6 w ${path(a.rings)} S`));
  geo.subject.forEach((a) => c.op(`1 j ${rgb(ORANGE)} RG 4.8 w ${path(a.rings)} S 0 j`));
  geo.subject.forEach((a) => c.op(`${rgb('E9EEF2')} rg ${path(a.rings)} f*`));
  geo.subject.forEach((a) => c.op(`${rgb(NAVY)} RG 1 w ${path(a.rings)} S`));
  for (const a of geo.subject) {
    const ring = a.rings.reduce((m, r) => (r.length > m.length ? r : m)).map(pt); let ar = 0, gx = 0, gy = 0;
    const [ox, oy] = ring[0];
    ring.forEach(([px, py], i) => { const [qx, qy] = ring[(i + 1) % ring.length], k = (px - ox) * (qy - oy) - (qx - ox) * (py - oy); ar += k; gx += (px + qx - 2 * ox) * k; gy += (py + qy - 2 * oy) * k; });
    const tx = ar ? ox + gx / (3 * ar) : ox, ty = ar ? oy + gy / (3 * ar) : oy, tw = width(a.id, 8, true);
    c.op('q /G85 gs'); c.rect(tx - tw / 2 - 3, ty - 4, tw + 6, 12, { fill: WHITE }); c.op('Q'); c.text(tx, ty - 0.5, a.id, 8, { bold: true, color: NAVY, align: 'c' });
  }
  c.op('Q');
  const nx = x0 + w - 26, ny = y0 + h - 44; c.op(`${rgb(NAVY)} rg ${n2(nx)} ${n2(ny + 26)} m ${n2(nx - 7)} ${n2(ny + 4)} l ${n2(nx)} ${n2(ny + 9)} l ${n2(nx + 7)} ${n2(ny + 4)} l h f`); c.text(nx, ny - 8, 'N', 9, { bold: true, color: NAVY, align: 'c' });
  const want = w * 0.22 / s * 0.6, nice = [50, 100, 200, 250, 500, 1000, 1320, 2000, 2640, 5280, 10560, 26400, 52800].find((v) => v >= want) || 52800, L = nice * s, qx = x0 + 14, qy = y0 + 16;
  c.op('q /G85 gs'); c.rect(qx - 6, qy - 8, L + 60, 20, { fill: WHITE }); c.op('Q'); c.line(qx, qy, qx + L, qy, NAVY, 1.2); c.line(qx, qy - 3, qx, qy + 3, NAVY, 1.2); c.line(qx + L, qy - 3, qx + L, qy + 3, NAVY, 1.2);
  c.text(qx + L + 5, qy - 2.5, nice < 5280 ? `${fix(nice, 0)} ft` : `${gen(nice / 5280)} mi`, 7.6, { color: NAVY });
}

// ---------------------------------------------------------------- Form 3
function form3(c, d) {
  const B = d.prices, o = d.options, pr = d.property, cl = d.client, pkg = o.package, upto = KEYS.indexOf(pkg), skip = !!o.skip_see && pkg !== 'base', noGround = !!o.no_ground && !skip, fly = !!o.map3d && pkg !== 'p3', pano = !!o.novak360 && pkg !== 'p3';
  const q = price(B, o, d.acres), head = (k) => `${quoted(B.packages[k].name)} · ${B.packages[k].full}`, HS = 9.4, TS = 7.6, BS = 7.9, BL = 9.6;
  const f = new Flow(c, 'Form 3', 'Scope of Work and Quote', 'Real Estate Listing Media and Land Intelligence Packages'); f.y += 4;
  // Gregg, Dec 20: the banner says the quote depends on getting into the property for launch sites
  const bl = split(ACCESS_NOTE, 8.6, CONTENT_W - 18, true), bh = 9 + bl.length * 11;
  c.rect(MARGIN, f.y - bh, CONTENT_W, bh, { fill: TINT }); c.rect(MARGIN, f.y - bh, 2.5, bh, { fill: ORANGE });
  bl.forEach((l, i) => c.text(MARGIN + 10, f.y - 12.5 - i * 11, l, 8.6, { bold: true, color: NAVY })); f.y -= bh + 7;
  f.grid([['Quote #', 'quote_no', d.quoteNo], ['Date', 'quote_date', d.date], ['Job #', 'job_no', d.job || 'Assigned when signed'], ['Valid Through', 'valid_through', d.valid], ['Prepared For', 'client_name', cl.name], ['Brokerage', 'brokerage', cl.company],
    ['Email', 'client_email', cl.email], ['Phone', 'client_phone', cl.phone], ['Property', 'property_location', pr.address], ['Town / County', 'town_county', [pr.town, countyPhrase(pr.county), 'WI'].filter(Boolean).join(', ')],
    ['Tax Parcel #(s)', 'parcels', pr.rows.map((p) => p.id).join(', ')], ['Acres', 'acres', fix(pr.acres)]], 62, 14.5, 12, 8);
  f.section('1. Package', 30, HS); f.need(18); c.rect(MARGIN, f.y - 15, CONTENT_W, 16, { fill: TINT }); c.rect(MARGIN, f.y - 15, 2.5, 16, { fill: ORANGE });
  c.text(MARGIN + 8, f.y - 10.5, head(pkg), 9, { bold: true, color: NAVY }); c.text(MARGIN + 14 + width(head(pkg), 9, true), f.y - 10.5, includesText(B, pkg, skip), BS); f.y -= 17;
  f.section('2. Scope of Work', 50, HS);
  const groups = KEYS.slice(skip ? 1 : 0, upto + 1).map((k) => [head(k), k === 'base' ? 'MLS-compliant listing media' : '', SCOPE[k].filter(([a]) => !(k === 'base' && noGround && a.startsWith('Ground-level'))).map(([a, b]) => [a, typeof b === 'function' ? b(B.novak360, skip) : b])]);
  const extra = [];
  if (fly) extra.push(['3D Interactive Map', scope3d(null, skip)]);
  if (pano) extra.push([(fly ? 'With ' : '') + 'Novak360™', scope360(B.novak360)]);
  if (extra.length) groups.push(['Add-Ons', '', extra]);
  groups.forEach((g) => scopeGroup(f, g, TS));
  const out = KEYS.slice(upto + 1).map(head); if (skip) out.unshift('Listing Media (left out at your request)'); if (noGround) out.unshift('ground-level exterior photos (left out at your request)');
  if (pkg !== 'p3' && !fly) out.push('3D Interactive Map');
  if (pkg !== 'p3' && !pano) out.push('Novak360™');
  if (out.length) { f.y -= 2; f.para(`Not included: ${out.join('; ')}.`, 7.2, GREY, 8.6); }
  f.y -= 1; f.para('Delivered on a private, password-protected client page with full-resolution downloads, branded for the listing.', 7.2, GREY, 8.6);
  f.section('3. Price', 122, HS); const iw = 226.8;
  f.tableHead([[MARGIN + 4, 'Item'], [MARGIN + iw + 4, 'Detail'], [MARGIN + CONTENT_W - 4, 'Amount', true]], 12, 7.4);
  const lines = q.lines.map((l) => [...l, '']); if (q.discount || q.mileage) lines.push(['Subtotal', '', q.subtotal, 'sub']);
  lines.push(['Mileage', q.mileageDetail, q.mileage || null, ''], ['Total', '', q.total, 'total']);
  for (const [item, detail, amt, kind] of lines) {
    const h = 12.5; f.need(h); if (kind) c.rect(MARGIN, f.y - h, CONTENT_W, h, { fill: kind === 'total' ? TINT : SHADE }); const disc = item === q.label && amt < 0;
    c.text(MARGIN + 4, f.y - 8.8, item, TS + 0.2, { bold: !!kind }); c.text(MARGIN + iw + 4, f.y - 8.8, detail, TS);
    c.text(MARGIN + CONTENT_W - 4, f.y - 8.8, amt == null ? 'Included' : money(amt), TS + 0.4, { bold: !!kind || disc, color: disc ? ORANGE : BLACK, align: 'r' }); f.y -= h; f.rule();
  }
  f.section('4. Schedule, Delivery, and Payment', 40, HS);
  f.para('Flights are scheduled once this quote is signed and a signed Land Access Consent Form is on file, on the first good-weather day Novak|GS can get to the property. The package is uploaded to your active listings on the company portal, with an email when it’s ready. Payment is due on delivery.' + (o.delivery ? ` Target delivery: ${o.delivery}.` : ''), BS, BLACK, BL);
  const terms = '(a) Novak|GS deliverables are informational. They are not a land survey and do not establish property boundaries; parcel lines come from public parcel data. (b) All flights are conducted by an FAA Part 107 certificated remote operator in compliance with FAA regulations and Wisconsin law; flights depend on weather and airspace and may be rescheduled for safety. (c) Deliverables may be used for the property’s listing and marketing; any other use, including Novak|GS case study or portfolio use, requires separate written permission. (d) Changes to the package or property after signing are re-quoted before the work changes. (e) This quote is valid through ' + d.valid + '.';
  f.section('5. Terms', BL * split(terms, BS, CONTENT_W).length + 4, HS); f.para(terms, BS, BLACK, BL);
  f.section('6. Acceptance', 105, HS); f.para('Signing below approves this Scope of Work and Quote.', BS, BLACK, BL); signatures(f, cl, 'Approved by Client', true);
}
function scopeGroup(f, [title, note, items], ts) {
  const c = f.c, colw = (CONTENT_W - 14) / 2, sp = width(' ', ts), lead = ts + 1.4;
  const blocks = items.map(([a, b]) => {
    const lines = []; let cur = [], cw = 0;
    for (const [w, bold] of [...(a + (b ? ':' : '')).split(' ').map((x) => [x, true]), ...b.split(' ').filter(Boolean).map((x) => [x, false])]) {
      const ww = width(w, ts, bold); if (cur.length && cw + sp + ww > colw - 10) { lines.push(cur); cur = []; cw = 0; }
      cw += (cur.length ? sp : 0) + ww; cur.push([w, bold, ww]);
    }
    lines.push(cur); return lines;
  });
  // the split that makes the group shortest, so the price table stays on the first page (and With Novak360™ stays under the 3D Interactive Map)
  const rowsIn = (k) => k.reduce((t, b) => t + b.length * lead + 1.5, 0); let half = 1, best = Infinity;
  for (let i = 1; i <= blocks.length; i++) { const h = Math.max(rowsIn(blocks.slice(0, i)), rowsIn(blocks.slice(i))); if (h < best - 0.01) { best = h; half = i; } }
  const cols = [blocks.slice(0, Math.max(1, half)), blocks.slice(Math.max(1, half))], hgt = Math.max(...cols.map((k) => k.reduce((t, b) => t + b.length, 0) * lead + 1.5 * k.length));
  f.need(12 + hgt); c.rect(MARGIN, f.y - 11.5, CONTENT_W, 11.5, { fill: SHADE }); c.text(MARGIN + 3, f.y - 8.3, title, ts, { bold: true, color: NAVY });
  if (note) c.text(MARGIN + 13 + width(title, ts, true), f.y - 8.3, note, ts, { color: GREY });
  const top = f.y - 12.5;
  cols.forEach((col, ci) => {
    const x0 = MARGIN + 3 + ci * (colw + 14); let y = top;
    for (const lines of col) { lines.forEach((ln, li) => { y -= lead; if (!li) c.text(x0, y, '•', ts, { bold: true, color: ORANGE }); let x = x0 + 8; for (const [w, bold, ww] of ln) { c.text(x, y, w, ts, { bold, color: bold ? BLACK : GREY }); x += ww + sp; } }); y -= 1.5; }
  });
  f.y = top - hgt - 2;
}

// d: { prices, options, acres, client: {name, company, email, phone}, owner, accessNotes, title, job, quoteNo,
//      property: { acres, address, addressSentence, town, county, rows, source, map } }. Returns the PDF as a Blob.
export async function makeSow(d, logoUrl = '/logo-light-v2.png') {
  const day = (x) => x.toLocaleDateString('en-US', { timeZone: 'America/Chicago', month: 'long', day: 'numeric', year: 'numeric' }), now = Date.now();
  const D = { ...d, date: day(new Date(now)), valid: day(new Date(now + VALID_DAYS * 864e5)) }, c = new Canvas(), tag = D.job ? `Job ${D.job}` : D.quoteNo;
  form2(c, D); form3(c, D);
  const all = c.pages, count = {}, no = {}; all.forEach((p) => { count[p.form] = (count[p.form] || 0) + 1; });
  for (const p of all) {
    no[p.form] = (no[p.form] || 0) + 1; c.pages = [p]; const y = 30.24; c.line(MARGIN, y + 11, PAGE_W - MARGIN, y + 11, LIGHT, 0.6);
    c.text(MARGIN, y, `${p.form} · ${tag}`, 6.8, { color: GREY }); c.text(PAGE_W / 2, y, FOOTER, 6.8, { color: GREY, align: 'c' }); c.text(PAGE_W - MARGIN, y, `Page ${no[p.form]} of ${count[p.form]}`, 6.8, { color: GREY, align: 'r' });
  }
  c.pages = all;
  const blob = await writePdf(c, await logoData(logoUrl), `${D.title ? D.title + ': ' : ''}Land Access Consent and SOW/Quote`);
  blob.signLines = c.signLines.map((l) => ({ ...l, pageH: PAGE_H, pageW: PAGE_W }));   // for SignWell (sow-form.js sends them with the review)
  return blob;
}
