// Hosted Listing Sites: public, buyer-facing listing pages at /listings/<brand>/<property>/.
// Built per listing in the agent's own branding, and later shown at the agent's own web address with one DNS record.
// Files live in the private R2 bucket bound as CLIENT_DATA, under _listings/<brand>/<property>/ (the leading
// underscore keeps them out of the /clients/ admin list). No password; every response is noindex, nofollow,
// so nothing here shows up in search engines. Link-preview bots (Facebook, LinkedIn) can still read the pages.
import { buildPwLayers } from '../_lib/pw-layers.js';
import { forwardTo } from '../_lib/listing-hosts.js';
import { listingJob, listingGate, loadListings, PHONE_TAGS } from '../clients/[[path]].js';
const TYPES = {
  html: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8', js: 'text/javascript; charset=utf-8',
  json: 'application/json', geojson: 'application/geo+json', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg',
  webp: 'image/webp', svg: 'image/svg+xml', ico: 'image/x-icon', tif: 'image/tiff', tiff: 'image/tiff', pdf: 'application/pdf',
  csv: 'text/csv; charset=utf-8', kmz: 'application/vnd.google-earth.kmz', kml: 'application/vnd.google-earth.kml+xml',
  gpx: 'application/gpx+xml', zip: 'application/zip', dxf: 'application/dxf', gpkg: 'application/geopackage+sqlite3',
  mp4: 'video/mp4', mov: 'video/quicktime', glb: 'model/gltf-binary', gltf: 'model/gltf+json', b3dm: 'application/octet-stream',
  pnts: 'application/octet-stream', bin: 'application/octet-stream', las: 'application/octet-stream', laz: 'application/octet-stream',
  woff2: 'font/woff2', txt: 'text/plain; charset=utf-8',
};
const NOINDEX = 'noindex, nofollow, noarchive, nosnippet, noimageindex';
// Every listing (Gregg, Dec 16, a rule for all listing sites): on a computer, Call and Text links for the realtor open a
// QR code to scan with a phone (listing-fixes/contact-qr.js). Phones keep tap to call and tap to text.
const QR_TAGS = '<script src="/listing-fixes/vendor/qrcode-generator-1.4.4.js"></script><script src="/listing-fixes/contact-qr.js?v=2"></script>';
// Every listing (Gregg, Jan 1 2027, "Fix the phone label"): on a phone, map labels move out from behind the map's buttons.
const LABEL_TAG = '<script src="/listing-fixes/phone-labels.js?v=1"></script>';
const addQr = (t) => t.replace(/<\/body>(?![\s\S]*<\/body>)/i, `${QR_TAGS}${LABEL_TAG}</body>`);

function plain(status, text) {
  return new Response(text, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': NOINDEX } });
}
function parseRange(header, size) {
  const m = /^bytes=(\d*)-(\d*)$/.exec((header || '').trim());
  if (!m || (m[1] === '' && m[2] === '')) return null;
  let start, end;
  if (m[1] === '') { const n = Number(m[2]); start = Math.max(0, size - n); end = size - 1; }
  else { start = Number(m[1]); end = m[2] === '' ? size - 1 : Math.min(Number(m[2]), size - 1); }
  if (start > end || start >= size) return 'bad';
  return { offset: start, length: end - start + 1 };
}

// site: set when the page is opened on a client's own address (functions/_lib/listing-site.js): { base, company, test ... }
export async function onRequest({ request, env, params, waitUntil, site }) {
  // once a company's own address is live, its novakgs.com listing pages forward there (functions/_lib/listing-hosts.js)
  const to = site || request.headers.get('x-novak-sample-route') ? '' : forwardTo(request);
  if (to) return new Response(null, { status: 302, headers: { Location: to, 'Cache-Control': 'no-store', 'X-Robots-Tag': NOINDEX } });
  // The Land Intelligence sample now lives at /samples/land-intel-listing/ (Gregg, Dec 21 2026); its old address
  // redirects there. functions/samples/land-intel-listing serves it through this code and marks its own requests.
  {
    const u = new URL(request.url);
    if (/^\/listings\/SAMPLE\/sample-property(\/|$)/.test(u.pathname) && !request.headers.get('x-novak-sample-route') && !site) {
      return Response.redirect(`${u.origin}/samples/land-intel-listing/${u.pathname.replace(/^\/listings\/SAMPLE\/sample-property\/?/, '')}${u.search}`, 301);
    }
  }
  const bucket = env.CLIENT_DATA;
  if (!bucket) return plain(503, 'This listing is not available right now.');
  await loadListings(bucket);
  // A listing with its own login (LISTINGS in functions/clients): password, sign-in and tracking come from there.
  let gate = null;
  {
    const p0 = (Array.isArray(params.path) ? params.path : [params.path || '']).filter(Boolean).map(decodeURIComponent);
    const lj = p0.length >= 2 && new URL(request.url).pathname.startsWith(`/listings/${p0[0]}/${p0[1]}/`) ? listingJob(`/listings/${p0[0]}/${p0[1]}/`) : '';
    if (lj) {
      gate = await listingGate({ request, env, waitUntil, site }, lj, p0.slice(2));
      if (gate.res) return gate.res;
    }
  }
  if (request.method !== 'GET' && request.method !== 'HEAD') return plain(405, 'Not allowed.');
  const url = new URL(request.url);
  const parts = (Array.isArray(params.path) ? params.path : [params.path || '']).filter(Boolean).map(decodeURIComponent);
  if (parts.length < 2) return plain(404, 'Not found.');
  if (parts.some((p) => p.startsWith('_') || p.startsWith('.') || p === '..' || p.includes('\\'))) return plain(404, 'Not found.');
  if (parts.length === 2 && !url.pathname.endsWith('/')) return Response.redirect(`${url.origin}${url.pathname}/${url.search}`, 301);

  const dir = url.pathname.endsWith('/');
  let key = `_listings/${parts.join('/')}${dir ? '/index.html' : ''}`;
  // Peaceful Waters (Gregg, Dec 15): the map plays the MLS-ready videos from Travis's package (job hamele-26-244),
  // so they are kept in one place. videos.json lists them; mls-video/<group>/<file>.mp4 streams one.
  const PW_JOB = parts[0] === 'UCHP' && parts[1] === 'peaceful-waters' ? 'hamele-26-244' : null;
  const PW_GROUPS = ['videos', 'videos-parcel'];
  let inline = false;
  if (PW_JOB && parts.length === 3 && parts[2] === 'videos.json') {
    const out = [];
    for (const g of PW_GROUPS) {
      const ls = await bucket.list({ prefix: `${PW_JOB}/downloads/mls/${g}/`, limit: 200 });
      for (const o of ls.objects) { const name = o.key.split('/').pop(); if (/\.mp4$/i.test(name)) out.push({ g, name, b: o.size }); }
    }
    return new Response(JSON.stringify({ videos: out }), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, no-cache', 'X-Robots-Tag': NOINDEX } });
  }
  // layers.json: the report features drawn as map layers (built from the GIS Layers download + WI DNR, cached a day)
  if (PW_JOB && parts.length === 3 && parts[2] === 'layers.json') {
    const cache = caches.default, ck = new Request(`${url.origin}/listings/UCHP/peaceful-waters/layers.json?v=2`);
    let hit = await cache.match(ck);
    if (!hit) {
      const body = JSON.stringify(await buildPwLayers(bucket, '_listings/UCHP/peaceful-waters/files/26-244-gis-layers.zip'));
      hit = new Response(body, { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=86400', 'X-Robots-Tag': NOINDEX } });
      await cache.put(ck, hit.clone());
    }
    return new Response(hit.body, { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=3600', 'X-Robots-Tag': NOINDEX } });
  }
  // agent-photo: Travis's headshot for the Contact tab (listing-fixes/peaceful-waters-contact.js). Copied once from
  // his United Country Midwest Lifestyle Auctions agent page (fixed address below) into R2, then served from there.
  if (PW_JOB && parts.length === 3 && parts[2] === 'agent-photo') {
    const ak = '_listings/UCHP/peaceful-waters/img/agent-travis-hamele-headshot.png';
    const ah = { 'Content-Type': 'image/png', 'Cache-Control': 'private, max-age=86400', 'X-Robots-Tag': NOINDEX };
    const saved = await bucket.get(ak);
    if (saved) return new Response(saved.body, { headers: { ...ah, 'Content-Type': saved.httpMetadata?.contentType || 'image/png' } });
    const r = await fetch('https://midwestlifestyleauctions.com/wp-content/uploads/2017/02/Travis-Head-Shot-1.png');
    if (!r.ok || !/^image\/(png|jpe?g)/i.test(r.headers.get('Content-Type') || '')) return plain(404, 'Not found.');
    const buf = await r.arrayBuffer();
    if (buf.byteLength < 2000 || buf.byteLength > 2000000) return plain(404, 'Not found.');
    await bucket.put(ak, buf, { httpMetadata: { contentType: r.headers.get('Content-Type') } });
    return new Response(buf, { headers: { ...ah, 'Content-Type': r.headers.get('Content-Type') } });
  }
  if (PW_JOB && parts.length === 5 && parts[2] === 'mls-video') {
    if (!PW_GROUPS.includes(parts[3]) || !/^[^/]+\.mp4$/i.test(parts[4])) return plain(404, 'Not found.');
    key = `${PW_JOB}/downloads/mls/${parts[3]}/${parts[4]}`; inline = true;
  }
  const head = await bucket.head(key);
  if (!head) return plain(404, 'Not found.');
  const ext = (key.split('.').pop() || '').toLowerCase();
  const size = head.size;
  const h = new Headers();
  head.writeHttpMetadata(h);
  if (!h.get('Content-Type')) h.set('Content-Type', TYPES[ext] || 'application/octet-stream');
  if (inline) h.set('Content-Disposition', 'inline');
  h.set('ETag', head.httpEtag);
  h.set('Accept-Ranges', 'bytes');
  h.set('X-Robots-Tag', NOINDEX);
  h.set('Cache-Control', ['html', 'json'].includes(ext) ? 'public, no-cache' : 'public, max-age=86400');
  if (gate && gate.gated) h.set('Cache-Control', ['html', 'json'].includes(ext) ? 'private, no-cache' : 'private, max-age=86400');
  // downloads (the Downloads tab's files) are logged for the admin page; a resumed download counts once
  if (gate && parts.length === 4 && parts[2] === 'files' && request.method === 'GET') {
    const r0 = request.headers.get('Range'), m0 = /^bytes=(\d*)-/.exec(r0 || '');
    if (!r0 || (m0 && Number(m0[1] || 0) === 0)) gate.download(parts[3]);
  }

  // Per-listing script added after the page was built (Peaceful Waters: 3D shows the Drone Model only, #3d opens it).
  // Peaceful Waters also gets the photo gallery (Parcel/Clean switch, north arrows) and the map's photo pins and video flight paths.
  const EXTRA = { '_listings/UCHP/peaceful-waters/index.html': ['/listing-fixes/peaceful-waters-3d.js?v=3', '/listing-fixes/peaceful-waters-gallery.js?v=8', '/listing-fixes/peaceful-waters-photo-map.js?v=16', '/listing-fixes/peaceful-waters-thermal.js?v=2', '/listing-fixes/peaceful-waters-3d-pins.js?v=11', '/listing-fixes/peaceful-waters-inlay.js?v=8', '/listing-fixes/peaceful-waters-panel.js?v=15', '/listing-fixes/peaceful-waters-gps.js?v=4', '/listing-fixes/peaceful-waters-layers.js?v=15', '/listing-fixes/peaceful-waters-zoom.js?v=1', '/listing-fixes/peaceful-waters-counts.js?v=2', '/listing-fixes/peaceful-waters-contact.js?v=1', '/listing-fixes/peaceful-waters-tour.js?v=1', '/listing-fixes/peaceful-waters-measure.js?v=3'],
    // York (Gregg, Dec 22): Thermals & Hunting Conditions section, live wind from /api/conditions
    '_listings/EXIT/town-of-york-23ac/index.html': ['/listing-fixes/york-thermals.js?v=6'] };
  if (EXTRA[key]) {
    const obj = await bucket.get(key);
    if (!obj) return plain(404, 'Not found.');
    let t = await obj.text();
    if (key === '_listings/UCHP/peaceful-waters/index.html') t = pwContact(pwDownloads(pwFooter(pwPropFacts(pwZoomOut(t)))));
    // phone layout (phone/v1), the same as client pages: phones get it by themselves, desktops are left as they are
    t = t.replace(/<\/head>/i, `${PHONE_TAGS}</head>`);
    const beacon = gate && request.method === 'GET' ? gate.view(h) : '';
    t = t.replace(/<\/body>(?![\s\S]*<\/body>)/i, `${[].concat(EXTRA[key]).map((u) => `<script src="${u}"></script>`).join('')}${beacon}</body>`);
    t = addQr(t);
    h.delete('ETag'); h.delete('Accept-Ranges'); h.delete('Content-Length');
    return new Response(request.method === 'HEAD' ? null : t, { status: 200, headers: h });
  }
  // every other listing's own pages get the phone layout too (Gregg, Dec 17: "Yes, every listing"), so a new listing
  // needs no change here. Only the page itself is read and changed; photos, video and downloads are served as before.
  if (ext === 'html' && !inline && request.method === 'GET' && !request.headers.get('Range')) {
    const obj = await bucket.get(key);
    if (!obj) return plain(404, 'Not found.');
    const t = addQr((await obj.text()).replace(/<\/head>/i, `${PHONE_TAGS}</head>`));
    h.delete('ETag'); h.delete('Accept-Ranges'); h.delete('Content-Length');
    return new Response(t, { status: 200, headers: h });
  }
  const range = parseRange(request.headers.get('Range'), size);
  if (range === 'bad') { h.set('Content-Range', `bytes */${size}`); return new Response(null, { status: 416, headers: h }); }
  if (request.method === 'HEAD') { h.set('Content-Length', String(size)); return new Response(null, { status: 200, headers: h }); }
  if (range) {
    const obj = await bucket.get(key, { range });
    if (!obj) return plain(404, 'Not found.');
    h.set('Content-Range', `bytes ${range.offset}-${range.offset + range.length - 1}/${size}`);
    h.set('Content-Length', String(range.length));
    return new Response(obj.body, { status: 206, headers: h });
  }
  const obj = await bucket.get(key);
  if (!obj) return plain(404, 'Not found.');
  h.set('Content-Length', String(size));
  return new Response(obj.body, { status: 200, headers: h });
}

// Peaceful Waters (Gregg, Dec 15): "allow the entire map to zoom out more to a radius of 5 miles".
// The page's own zoom code is in the built HTML in R2, so it is widened here as it is served:
// - zoom floor: 10 miles fit in the view (the property is ~0.65 mi across, ~1.23 mi tall)
// - pan limit: about 5 miles past the property each way (7.2 widths across, 3.6 heights down)
// - fully zoomed out, the property stays centered instead of pinned to one side
// The imagery out there comes from listing-fixes/peaceful-waters-zoom.js. Each change applies only if the page's
// code still reads as expected; otherwise the page is served unchanged.
function pwZoomOut(t) {
  const swaps = [
    ['MINS=0.2;', 'MINS=Math.min(0.2,W/(SW*15.37),H/(SH*8.16));'],
    ['PAD=2.05;', 'PAD=7.2,PADY=3.6;'],
    ['function cl(v,view,len){var p=len*PAD;', 'function cl(v,view,len,pd){var p=len*(pd||PAD);if(view-len-p>p)return (view-len)/2;'],
    ['y=cl(y,wrap.clientHeight,SH*s);', 'y=cl(y,wrap.clientHeight,SH*s,PADY);'],
  ];
  if (!swaps.every(([a]) => t.split(a).length === 2)) return t;
  for (const [a, b] of swaps) t = t.replace(a, () => b);
  return t;
}


// Peaceful Waters Property tab (Gregg, Dec 15, "Take them off"): the stand-site and pinch-point counts come off,
// since those layers are no longer on the map. The hunting button shows the layers that are on it, and the note
// drops the stand-site sentence. Each swap applies only where its text is found once.
function pwPropFacts(t) {
  const swaps = [
    ['<dt>Stand and camera sites</dt><dd>15, each with its best winds and a walk-in route that stays off open ground</dd><dt>Cover pinch points</dt><dd>12</dd>', ''],
    ['data-show="aerial,bedding,stands,routes,pinch,deer,boundary"', 'data-show="aerial,bedding,corners,edges,deer,boundary"'],
    [' Check stand sites on the ground before hanging a stand.</p>', '</p>'],
  ];
  for (const [a, b] of swaps) if (t.split(a).length === 2) t = t.replace(a, () => b);
  return t;
}


// Peaceful Waters footer (Gregg, Dec 16, "Add my line"): the brokerage line stays as it is, and the Novak|GS
// credit beside it now states the copyright on the maps, imagery and video. Applies only where the credit is found once.
function pwFooter(t) {
  const a = '<span>Mapping by <b>Novak Geospatial Solutions&trade;</b>, a BUCK2NINETY LLC company</span>';
  const b = '<span>Maps, imagery and video &copy; 2026 <b>Novak Geospatial Solutions&trade;</b>, a BUCK2NINETY LLC company</span>';
  return t.split(a).length === 2 ? t.replace(a, () => b) : t;
}

// Peaceful Waters, Contact (Gregg, Dec 16): "remove this number from travis' listing page, and replace the address
// with 1225 Wauona Trail, Portage, WI 53901". The office phone link comes off wherever it appears (Travis's own
// number and the Call, Email, and Text buttons stay), and the office address is swapped everywhere it appears.
function pwContact(t) {
  t = t.replace(/<a\b[^>]*href="tel:\+?1?6087425000"[^>]*>[\s\S]*?<\/a>/gi, '');
  t = t.replace(/,\s*"telephone"\s*:\s*"[^"]*742[^"]*5000[^"]*"/g, '').replace(/"telephone"\s*:\s*"[^"]*742[^"]*5000[^"]*"\s*,?/g, '');
  t = t.replace(/1325 W\.? Wisconsin (Street|St\.?)/g, '1225 Wauona Trail');
  return t;
}

// Peaceful Waters Downloads tab (Gregg, Dec 16, "Swap them in"): the 4 rebuilt files went live, so each card
// says what is in it now. Each swap applies only where its text is found once.
function pwDownloads(t) {
  const swaps = [
    ['<span>Every map layer on 8.5 x 11, one map per page: both aerials, night thermal, elevation and 2 ft contours, shaded relief and drainage, raw LiDAR, canopy height, cover and field edges, landforms, water and floodplain, soils, and tax parcels, plus the stewardship baseline and the 1902 and 1984 USGS topos. 17 pages. 16.1 MB.</span>',
      '<span>Every working layer of the 2D map (32 layers) on 8.5 x 11, one map per page: both aerials, night thermal and the December 7 deer detections, photo and video locations, elevation and 2 ft contours, shaded relief and drainage, raw LiDAR, canopy height, FEMA flood zones, wetlands, ponds, and hydric soils, cover types, field edges, and inside corners, landforms, likely bedding, soils, tax parcels, boundary dimensions and roads, zoning, wells and bedrock, public land and DNR records nearby, and the 1902 and 1984 USGS topos. 24 pages. 25.9 MB.</span>'],
    ['<span>The aerial, thermal, boundary, parcels, contours, terrain, cover, and the deer, in one file for Google Earth. 93.1 MB.</span>',
      '<span>The aerial, thermal, boundary, parcels, contours, terrain, cover, and the deer, in one file for Google Earth. 90.8 MB.</span>'],
    ['<span>Boundary, parcels, contours, ridgelines, drainage, edges, inside corners, and the hunting strategy as KML and GPX for onX, Gaia GPS, Google My Maps, and other apps. 1.6 MB.</span>',
      '<span>Boundary, tax and adjoining parcels, 2 ft contours, drainage paths, field edges, inside corners, likely bedding, and the December 7 deer sightings as KML and GPX for onX, Gaia GPS, Google My Maps, and other apps. 0.6 MB.</span>'],
    ['<span>Bedding, pinch points, travel hubs, and the night thermal deer on one 8.5 x 11 map, with the bedding table on page 2. 1.3 MB.</span>',
      '<span>Likely bedding, inside corners, field edges, and the night thermal deer on one 8.5 x 11 map, with the bedding and inside corner GPS tables on page 2. 1.3 MB.</span>'],
    ['<span>GeoJSON layers and CSV tables for surveyors, builders, and mapping software, including the cover types, field edges, and inside corners, with a READ ME. 1.7 MB.</span>',
      '<span>GeoJSON layers and CSV tables for surveyors, builders, and mapping software: boundary, water and wetlands, cover types, field edges, and inside corners, landforms and likely bedding, the December 7 deer sightings, photo and video locations, and public records, with a READ ME. 2.1 MB.</span>'],
  ];
  for (const [a, b] of swaps) if (t.split(a).length === 2) t = t.replace(a, () => b);
  return t;
}
