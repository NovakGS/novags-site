// One sample per Land Intelligence Package (Gregg, Dec 21, 2026: "draft new packages based on the chosen package and what that includes"):
//   /samples/land-intelligence/see/  /read/  /know/  /experience/
// Each is the current Sample Property listing (R2: _listings/SAMPLE/sample-property/) with only what that package includes, so a change to
// the Sample Property page shows here too. What belongs to which package follows land_intel_job\li_packages.py on Gregg's PC; each package
// includes everything in the one before it. The map's layers are sorted in the browser by /listing-fixes/package-view.js.
import { PHONE_TAGS } from '../../clients/[[path]].js';

const SRC = '/listings/SAMPLE/sample-property/', KEY = '_listings/SAMPLE/sample-property/', HERE = '/samples/land-intelligence/';
const ORDER = ['see', 'read', 'know', 'experience'];
const NAME = { see: 'See', read: 'Read', know: 'Know', experience: 'Experience' };
const SUB = { see: 'Listing Media', read: 'Mapped &amp; Measured', know: 'Acreage &amp; Buildability', experience: 'Recreation &amp; Complete Land' };
const full = (p) => `&lsquo;${NAME[p]}&rsquo; the Land Package`;
const plain = (p) => `\u2018${NAME[p]}\u2019 the Land Package`;

// what each package adds: title, detail, true when this sample has none to show
const ITEMS = {
  see: [
    ['Edited Aerial Photos with Property Lines', 'Up to 25, 8 marked'], ['Raw Aerial Video Clips', 'Up to 5'],
    ['Ground-Level Exterior Photos', 'Up to 10, edited', true], ['Edited Listing Video', '60&ndash;90 sec, MLS-compliant and branded', true],
  ],
  read: [
    ['High Resolution Aerial Map and Elevation Models', 'RTK orthomosaic; drone surface and bare-earth'],
    ['Terrain', 'Shaded relief, slope classes, 2-ft contours, south-facing slopes, drainage paths, cross-sections'],
    ['Parcels and Assessment', 'Tax parcels, boundary dimensions, roads, assessment records'], ['Floodplain and Water', 'FEMA zones, wetlands, streams, ponds'],
    ['Zoning and Permits', 'Zoning, shoreland and wetland districts, resource corridors, permits'], ['Soils, Geology, and Wells', 'Soil map units and ratings, depth to bedrock, well records'],
    ['Property History', 'USGS topo maps back to 1907, land use by year', true], ['Public Land and DNR Records Nearby', 'Distance to each'],
    ['Interactive Map and Downloads', 'Report (PDF), Google Earth, GIS layers, onX and Gaia GPS files'],
  ],
  know: [
    ['Candidate Build Sites, Driveway Routes, and Pond Screening', 'Site acres, driveway length and grade'], ['Buildings, Driveway Grade, and Cover Acres', 'Square feet, grade %, acres'],
    ['Cover, Canopy Height, and Field Edges', 'LiDAR canopy height in ft, acres by cover'], ['Terrain Read and Terrain Guide', 'Ridges, draws, benches, travel hubs; two-page overview'],
  ],
  experience: [
    ['Night Thermal Map and Wildlife Count', 'Aligned to the aerial; every sighting checked by eye'], ['Cover and Canopy Heights', 'Median tree height for each cover type'],
    ['3D Interactive Parcel Map', 'Fly around and measure the property in 3D'],
  ],
};
// page parts, map layers (data-k), and download cards, by the first package that has them
const SECTION = { overview: 'read', slope: 'read', water: 'read', ground: 'read', zoning: 'read', soils: 'read', records: 'read', around: 'read', history: 'read', hunting: 'know', build: 'know', deercount: 'experience' };
const LAYER = {
  aerial: 'read', leafon: 'read', lidar: 'read', relief: 'read', elevation: 'read', contours: 'read', streams: 'read', drainage: 'read', south: 'read', parcels: 'read', soils: 'read', wetlands: 'read', hydric: 'read', boundary: 'read',
  thermal: 'experience', deer: 'experience', springs: 'experience',      // every other layer (canopy, cover, edges, landforms, ridges...) is Know
};
const layerPkg = (k) => LAYER[k] || 'know';
const dlPkg = (t) => /deer/i.test(t) ? 'experience' : /hunting strategy|review accuracy/i.test(t) ? 'know' : /^(aerial photos|aerial video|mls-ready photos|raw aerial clips)$/i.test(t.trim()) ? 'see' : 'read';
const LEDE = {
  read: 'How the land lies, where the water goes, and what the public record says.',
  know: 'How the land lies, what grows on it, where to build, where the water goes, and what the public record says.',
};

function included(p) {
  const i = ORDER.indexOf(p);
  const li = ITEMS[p].map(([t, d, no]) => `<li><b>${t}</b><span>${d}</span>${no ? '<em>Not in This Sample</em>' : ''}</li>`).join('');
  const below = ORDER.slice(0, i).map((q) => `<a href="${HERE}${q}/">&lsquo;${NAME[q]}&rsquo;</a>`);
  const names = below.length > 2 ? `${below.slice(0, -1).join(', ')}, and ${below[below.length - 1]}` : below.join(' and ');
  const plus = i ? `<p class="pk-plus">Plus everything in ${names} the Land Package${i > 1 ? 's' : ''}.</p>` : '';
  return `<section class="pk-in" id="included"><p class="pk-sub">${SUB[p]}</p><h2 class="uh">${full(p)}</h2><p class="lede">${i ? 'What this package adds:' : 'What this package includes:'}</p><ul${ITEMS[p].length === 4 ? ' class="pk-4"' : ''}>${li}</ul>${plus}</section>`;
}

const CSS = `<style id="package-view">
.pks{flex:none;display:flex;align-items:center;gap:6px;box-sizing:border-box;min-height:44px;padding:6px 18px;background:#12161c;color:#d5dbe0;font:500 14px/1.2 'Roboto',Arial,sans-serif;overflow-x:auto;scrollbar-width:none;position:relative;z-index:21}
.pks::-webkit-scrollbar{display:none}
.pks a{flex:none;display:inline-flex;align-items:center;min-height:32px;padding:0 13px;border-radius:999px;color:#d5dbe0;text-decoration:none;white-space:nowrap;border:1px solid transparent}
.pks .pk-back b{font-weight:500;white-space:pre}
.pks a:hover{color:#fff;border-color:rgba(255,255,255,.3)}
.pks a[aria-current]{background:#e8711a;color:#12161c;font-weight:700}
.pks .pk-back{border-color:rgba(255,255,255,.28);color:#fff}
.pks i{font-style:normal;white-space:pre}
.pks span{flex:none;margin:0 4px 0 10px;white-space:nowrap;color:#9aa4ad}
.pks .pk-q{margin-left:auto;border-color:#e8711a;color:#fff}
.pk-in{margin:0 0 30px;padding:0 0 26px;border-bottom:1px solid #e0e0e0}
.pk-in .pk-sub{margin:0 0 4px;font-size:12.5px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#b4530c}
.pk-in .lede{margin:10px 0 0}
.pk-in ul{list-style:none;margin:14px 0 0;padding:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(290px,1fr));gap:10px}
.pk-in ul.pk-4{grid-template-columns:repeat(auto-fit,minmax(min(100%,420px),1fr))}
.pk-in li{display:flex;flex-direction:column;align-items:flex-start;gap:3px;padding:12px 14px;border:1px solid #e0e0e0;border-left:3px solid #e8711a;border-radius:6px;background:#fff}
.pk-in li b{font-size:15.5px;font-weight:600;line-height:1.3;color:#1a1a1a}.pk-in li span{font-size:13.5px;line-height:1.4;color:#555}
.pk-in li em{margin-top:3px;padding:2px 7px;border-radius:3px;background:#edf1f4;color:#1F3444;font:700 10.5px/1.5 'Roboto',Arial,sans-serif;letter-spacing:.04em;text-transform:uppercase}
.pk-plus{margin:14px 0 0;font-size:15px;color:#2a2a2a}.pk-plus a{color:#b4530c}
html[data-pkg="see"] .st[data-pane="layers"],html[data-pkg="see"] #map>.qv,html[data-pkg="see"] #map>.mkey,html[data-pkg="see"] #map>.mapstage,html[data-pkg="see"] #ov-prop>.ovi>:not(#included){display:none!important}
html[data-pkg="see"] #ov-prop[hidden]{display:block!important}
html[data-pkg="see"] #ov-media:not([hidden])~#ov-prop{display:none!important}
html[data-pkg="see"] .pk-in{border-bottom:0}
html[data-pkg="read"] .mch:not([data-for="2d"]),html[data-pkg="know"] .mch:not([data-for="2d"]),html[data-pkg="read"] .mapcard:not([data-view="2d"]),html[data-pkg="know"] .mapcard:not([data-view="2d"]){display:none!important}
@media (max-width:900px){.pks{padding:6px 10px;gap:4px;justify-content:space-between}.pks span,.pks .pk-q{display:none}}
@media (max-width:620px){.pks i,.pks .pk-back b{display:none}.pks a{padding:0 12px}}
</style>`;

export function packagePage(t, p) {
  const at = ORDER.indexOf(p), has = (q) => ORDER.indexOf(q) <= at;
  const keep = (list) => list.split(',').filter((k) => has(layerPkg(k)));
  // names
  t = t.replace('<html lang="en">', `<html lang="en" data-pkg="${p}">`)
    .replace(/<title>[^<]*<\/title>/, `<title>${plain(p)} Sample | Novak Geospatial Solutions</title>`)
    .replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="A sample of ${plain(p)} on a 22.7-acre property.">`)
    .replace(/<p class="ah-k">[\s\S]*?<\/p>/, `<p class="ah-k"><em>${NAME[p]}</em> the Land</p>`)
    .replace(/<span>Land Intelligence Package: Experience<\/span>/g, `<span>${full(p)}</span>`)
    .replace(/<span>[^<]*Complete Land Intelligence Package<\/span>/g, `<span>${full(p)}</span>`)
    .replace(/What comes with the Complete Land Intelligence Package\.|What comes with (?:\u2018|&lsquo;)\w+(?:\u2019|&rsquo;) the Land Package\./, `What comes with ${full(p)}.`)
    .replace(/<b>(\d+) layers, one frame\.<\/b>/, '<b>$1 layers, one frame.</b>');
  // page parts this package doesn't have
  for (const [id, q] of Object.entries(SECTION)) if (!has(q)) t = t.replace(new RegExp(`<section class="sec" id="${id}">[\\s\\S]*?</section>`), '');
  // map layers: what starts on, quick views, and "show on the map" buttons
  t = t.replace(/(<input type="checkbox" data-k="(\w+)") checked/g, (m, a, k) => (has(layerPkg(k)) ? m : a));
  t = t.replace(/<button class="pre" type="button" data-p="([^"]*)">([^<]*)<\/button>\s*/g, (m, l, n) => {
    if ((/Thermal/.test(n) && !has('experience')) || (/Hunting|Cover/.test(n) && !has('know'))) return '';
    return m.replace(l, keep(l).join(','));
  });
  t = t.replace(/data-show="([^"]*)"/g, (m, l) => `data-show="${keep(l).join(',')}"`);
  // downloads
  t = t.replace(/<button type="button" class="dlx"[^>]*data-t="([^"]*)"[\s\S]*?<\/button>\s*/g, (m, n) => (has(dlPkg(n)) ? m : ''));
  if (!has('experience')) {
    t = t.replace(/<a class="card dl"[^>]*deer-count[\s\S]*?<\/a>\s*/g, '')
      .replace(' In this sample, only the deer count report downloads. Hover over or tap any other card to see what it does.', ' Hover over or tap a card to see what it does.')
      .replace('The deer count, how the land lies, where the water goes, and what the public record says.', LEDE[p] || LEDE.read)
      .replace(/<span>Thermal [A-Z][a-z]{2} \d+, \d{4}<\/span>/, '').replace(/<div><dt>Deer Counted<\/dt><dd>[^<]*<\/dd><\/div>/, '')
      .replace('Full-resolution aerial and night thermal photos', 'Full-resolution aerial photos').replace('<em class="soon">38 Photos</em>', '<em class="soon">35 Photos</em>');
    // the median tree height for each cover type comes with Experience
    t = t.replace(/<section class="sec" id="hunting">[\s\S]*?<\/section>/, (s) => s.replace(/<th>Median Tree Height<\/th>/, '').replace(/<tr>((?:(?!<\/tr>)[\s\S])*)<td>[^<]*<\/td><\/tr>/g, (r, a) => ((a.match(/<td/g) || []).length === 2 ? `<tr>${a}</tr>` : r)));
  }
  if (!has('know')) t = t.replace('Terrain, Cover, and Public Records', 'Terrain, and Public Records');
  if (p === 'see') {
    t = t.replace(/<span class="mc-t">Property Summary<\/span><span class="mc-s">[^<]*<\/span>/, '<span class="mc-t">What&rsquo;s Included</span><span class="mc-s">Everything that comes with this package.</span>');
  }
  t = t.replace(/(<div class="ovl ovp" id="ov-prop"><div class="ovi">)/, `$1${included(p)}`);
  const nav = `<nav class="pks" aria-label="Package samples"><a class="pk-back" href="/land-intelligence/">&larr;<b> Land Intelligence</b></a><span>Package Samples</span>${ORDER.map((q) => `<a href="${HERE}${q}/"${q === p ? ' aria-current="page"' : ''}>&lsquo;${NAME[q]}&rsquo;<i> the Land</i></a>`).join('')}<a class="pk-q" href="/quote/#path=land&amp;src=li-sample">Request a Quote</a></nav>`;
  t = t.replace(/<body class="app">/, `$&\n${nav}`);
  if (p === 'see') t = t.replace(`${SRC}js/tour.js`, `${HERE}see/js/tour.js`);      // the tour without its map stops
  t = t.replace(/<\/head>/i, `${PHONE_TAGS}${CSS}</head>`);
  return t.replace(/<\/body>(?![\s\S]*<\/body>)/i, '<script src="/listing-fixes/package-view.js?v=1"></script></body>');
}

export async function onRequest({ request, env, params }) {
  const url = new URL(request.url), parts = [].concat(params.path || []).filter(Boolean).map(decodeURIComponent);
  const go = (to) => new Response(null, { status: 302, headers: { Location: to, 'Cache-Control': 'no-cache' } });
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Not allowed.', { status: 405 });
  const p = parts[0];
  if (!ORDER.includes(p)) return go(`${HERE}experience/`);
  if (parts.length === 1 && !url.pathname.endsWith('/')) return go(`${HERE}${p}/${url.search}`);
  const bucket = env.CLIENT_DATA;
  const h = { 'Cache-Control': 'public, no-cache', 'X-Robots-Tag': 'noindex, nofollow' };
  if (parts.length === 1) {
    const o = bucket && await bucket.get(`${KEY}index.html`);
    if (!o) return new Response('This sample is not available right now.', { status: 503 });
    return new Response(request.method === 'HEAD' ? null : packagePage(await o.text(), p), { headers: { ...h, 'Content-Type': 'text/html; charset=utf-8' } });
  }
  const rest = parts.slice(1).join('/');
  if (rest === 'gallery/gallery.json' && p !== 'experience') {      // night thermal photos come with Experience
    const o = bucket && await bucket.get(`${KEY}gallery/gallery.json`);
    if (!o) return new Response('{"groups":[]}', { headers: { ...h, 'Content-Type': 'application/json' } });
    const g = JSON.parse(await o.text());
    g.groups = (g.groups || []).filter((x) => !/thermal/i.test(`${x.id} ${x.title}`));
    return new Response(JSON.stringify(g), { headers: { ...h, 'Content-Type': 'application/json' } });
  }
  if (rest === 'js/tour.js' && p === 'see') {
    const o = bucket && await bucket.get(`${KEY}js/tour.js`);
    const t = o ? (await o.text()).replace(/^\s*\{ h: '(?:Quick Views|Map Layers|The Map|Measure|3D Model|Thermal Map[^']*)'.*\},?\s*$/gm, '') : '';
    return new Response(t, { headers: { ...h, 'Content-Type': 'text/javascript; charset=utf-8' } });
  }
  return go(SRC + parts.slice(1).map(encodeURIComponent).join('/') + url.search);      // photos and other files stay in one place
}
