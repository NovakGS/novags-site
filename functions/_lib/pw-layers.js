// Listing pages (first built for Peaceful Waters, Gregg, Dec 15): the public-record and stewardship features from the
// package reports, drawn as real layers on the 2D map. Built from the job's own GIS Layers download (the same data the
// reports use) plus WI DNR's Wetland Inventory, open water and roads, all converted to the map's own drawing units.
// Each listing's map fit (U, V), map size (W x H) and DNR search boxes come from its listing sheet (kit/sheets/listings).
const DNR = 'https://dnrmaps.wi.gov/arcgis/rest/services/';
const R = (v) => Math.round(v);
// lon/lat -> drawing units, and the two clip boxes (just past the map; far past it), for one listing's map
function geoOf({ U, V, W, H }) {
  return {
    P: (c) => [(U[0] * c[0] + U[1] * c[1] + U[2]) * W, (V[0] * c[0] + V[1] * c[1] + V[2]) * H],
    NEAR: [[-60, -60], [W + 60, -60], [W + 60, H + 60], [-60, H + 60]],
    WIDE: [[-5000, -6000], [W + 5000, -6000], [W + 5000, H + 6000], [-5000, H + 6000]],
  };
}

function clip(pts, E) {
  let out = pts;
  for (let e = 0; e < 4; e++) {
    const a = E[e], b = E[(e + 1) % 4], inp = out; out = [];
    if (!inp.length) break;
    const ins = (p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) >= 0;
    const X = (p, q) => {
      const A1 = q[1] - p[1], B1 = p[0] - q[0], C1 = A1 * p[0] + B1 * p[1];
      const A2 = b[1] - a[1], B2 = a[0] - b[0], C2 = A2 * a[0] + B2 * a[1], d = A1 * B2 - A2 * B1;
      return [(B2 * C1 - B1 * C2) / d, (A1 * C2 - A2 * C1) / d];
    };
    let s = inp[inp.length - 1];
    for (const p of inp) { if (ins(p)) { if (!ins(s)) out.push(X(s, p)); out.push(p); } else if (ins(s)) out.push(X(s, p)); s = p; }
  }
  return out;
}
function dp(pts, t) {
  if (pts.length < 3) return pts;
  const keep = new Array(pts.length).fill(false); keep[0] = keep[pts.length - 1] = true;
  const st = [[0, pts.length - 1]];
  while (st.length) {
    const [i0, i1] = st.pop(), a = pts[i0], b = pts[i1], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1;
    let md = 0, mi = -1;
    for (let i = i0 + 1; i < i1; i++) { const d = Math.abs(dy * pts[i][0] - dx * pts[i][1] + b[0] * a[1] - b[1] * a[0]) / L; if (d > md) { md = d; mi = i; } }
    if (md > t) { keep[mi] = true; st.push([i0, mi], [mi, i1]); }
  }
  return pts.filter((p, i) => keep[i]);
}
function dpRing(r, t) {
  if (r.length > 1 && r[0][0] === r[r.length - 1][0] && r[0][1] === r[r.length - 1][1]) r = r.slice(0, -1);
  if (r.length < 4) return r;
  const a = r[0]; let mi = 0, md = 0;
  r.forEach((p, i) => { const d = Math.hypot(p[0] - a[0], p[1] - a[1]); if (d > md) { md = d; mi = i; } });
  const h1 = dp(r.slice(0, mi + 1), t), h2 = dp(r.slice(mi).concat([r[0]]), t);
  return h1.concat(h2.slice(1, -1));
}
// polygon -> [svg path, label point, area in drawing units]
function poly(g, t, E, P) {
  const polys = !g ? [] : g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
  let s = '', best = null, ba = 0;
  for (const p of polys) p.forEach((ring, ri) => {
    const q = dpRing(clip(ring.map(P), E), t);
    if (q.length < 3) return;
    s += 'M' + q.map((v) => R(v[0]) + ' ' + R(v[1])).join('L') + 'Z';
    if (ri === 0) {
      let A = 0, cx = 0, cy = 0;
      for (let i = 0; i < q.length; i++) { const a = q[i], b = q[(i + 1) % q.length], c = a[0] * b[1] - b[0] * a[1]; A += c; cx += (a[0] + b[0]) * c; cy += (a[1] + b[1]) * c; }
      if (A && Math.abs(A) > ba) { ba = Math.abs(A); best = [R(cx / 3 / A), R(cy / 3 / A)]; }
    }
  });
  return [s, best, R(ba / 2)];
}
function line(g, t, P) {
  const ls = !g ? [] : g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : [];
  return ls.map((l) => 'M' + dp(l.map(P), t).map((v) => R(v[0]) + ' ' + R(v[1])).join('L')).join('');
}
const pt = (f, P) => { const p = P(f.geometry.coordinates); return [R(p[0]), R(p[1])]; };
const nm = (s) => String(s == null ? '' : s).trim();

async function unzip(buf) {
  const u8 = new Uint8Array(buf), dv = new DataView(buf);
  let e = u8.length - 22; while (e > 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
  const n = dv.getUint16(e + 10, true); let off = dv.getUint32(e + 16, true); const files = {};
  for (let i = 0; i < n; i++) {
    const m = dv.getUint16(off + 10, true), cs = dv.getUint32(off + 20, true), nl = dv.getUint16(off + 28, true);
    const xl = dv.getUint16(off + 30, true), cl = dv.getUint16(off + 32, true), lo = dv.getUint32(off + 42, true);
    files[new TextDecoder().decode(u8.subarray(off + 46, off + 46 + nl))] = { m, cs, lo };
    off += 46 + nl + xl + cl;
  }
  return async (name) => {
    const f = files[name]; if (!f) return null;
    const nl = dv.getUint16(f.lo + 26, true), xl = dv.getUint16(f.lo + 28, true);
    const d = u8.subarray(f.lo + 30 + nl + xl, f.lo + 30 + nl + xl + f.cs);
    if (f.m === 0) return new TextDecoder().decode(d);
    return new Response(new Blob([d]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
  };
}
async function dnr(path, layer, bbox, fields) {
  const q = new URLSearchParams({ geometry: bbox, geometryType: 'esriGeometryEnvelope', inSR: '4326', outSR: '4326',
    spatialRel: 'esriSpatialRelIntersects', outFields: fields || '*', returnGeometry: 'true', f: 'geojson' });
  try {
    const r = await fetch(`${DNR}${path}/MapServer/${layer}/query?${q}`, { cf: { cacheTtl: 86400 } });
    const j = await r.json();
    return j.features || [];
  } catch (e) { return []; }
}

export async function buildPwLayers(bucket, zipKey, geo) {
  const { P, NEAR, WIDE } = geoOf(geo);
  const out = { v: 1 };
  const obj = await bucket.get(zipKey);
  if (obj) {
    const read = await unzip(await obj.arrayBuffer());
    // the GIS Layers download was regrouped Dec 16 (Essentials and Due Diligence folders became Water and Public Records);
    // the old names still work, so the map reads either copy
    const ALT = { 'Essentials/fema_flood_zones.geojson': 'Water/fema_flood_zones.geojson', 'Due Diligence/zoning.geojson': 'Public Records/zoning.geojson',
      'Due Diligence/public_land.geojson': 'Public Records/public_land.geojson', 'Due Diligence/wells_bedrock_depth.geojson': 'Public Records/wells_bedrock_depth.geojson',
      'Due Diligence/contaminated_site_records.geojson': 'Public Records/dnr_site_records.geojson', 'Essentials/tax_parcels.geojson': 'Public Records/tax_parcels.geojson' };
    const gj = async (n) => { const t = (await read(n)) || (ALT[n] ? await read(ALT[n]) : null); return t ? JSON.parse(t).features || [] : []; };
    const fema = {};
    for (const f of await gj('Essentials/fema_flood_zones.geojson')) {
      const p = f.properties, k = p.ZONE_SUBTY === 'FLOODWAY' ? 'fw' : p.FLD_ZONE === 'AE' ? 'ae' : null;
      if (k) fema[k] = (fema[k] || '') + poly(f.geometry, 2, NEAR, P)[0];
    }
    out.fema = fema;
    out.zone = (await gj('Due Diligence/zoning.geojson')).map((f) => { const r = poly(f.geometry, 3, WIDE, P); return [nm(f.properties.ZONING_DISTRICT), r[0], r[1], r[2]]; }).filter((z) => z[1]);
    out.pland = (await gj('Due Diligence/public_land.geojson')).map((f) => { const r = poly(f.geometry, 5, WIDE, P); return [nm(f.properties.name), r[0], r[1], r[2]]; }).filter((z) => z[1]);
    out.wells = (await gj('Due Diligence/wells_bedrock_depth.geojson')).map((f) => pt(f, P).concat([nm(f.properties.ID), f.properties['Well depth (ft)'], f.properties['Depth to bedrock (ft)']]));
    out.cs = (await gj('Due Diligence/contaminated_site_records.geojson')).map((f) => pt(f, P).concat([nm(f.properties.name), nm(f.properties.status)]));
    out.rpp = (await gj('Stewardship/repeat_photo_points.geojson')).map((f) => pt(f, P).concat([nm(f.properties.name)]));
    out.tp = (await gj('Essentials/tax_parcels.geojson')).map((f) => {
      const q = f.properties, r = poly(f.geometry, 2, WIDE, P);
      return [nm(q.PARCELID), r[0], r[1], nm(q.property_class || q.PROPCLASS), q.ASSDACRES, q.CNTASSDVALUE, q.ESTFMKVALUE, q.TAXROLLYEAR, q.acres_in_boundary, q.LNDVALUE, q.IMPVALUE];
    });
  }
  const bb = geo.bb, big = geo.big;
  const wwi = 'DW_Map_Dynamic/WT_Wisconsin_Wetland_Inventory_NWI_WTM_Ext_Dynamic_L16';
  const [wet, ponds, roads] = await Promise.all([dnr(wwi, 2, bb, 'WWI_ATTRIBUTE'), dnr(wwi, 12, bb, 'WWI_ATTRIBUTE'), dnr('DW_Map_Dynamic/EN_Query_Layers_WTM_Ext', 6, big, 'NAME,REF,TYPE')]);
  const w = {};
  for (const f of wet) {
    const a = f.properties.WWI_ATTRIBUTE || '', m = a.match(/^P(EM|FO|SS|AB|UB|US|ML)/);
    let k = m ? m[1] : 'Pf'; if (k === 'ML') k = 'EM'; if (k === 'US' || k === 'AB') k = 'UB';
    w[k] = (w[k] || '') + poly(f.geometry, 4, NEAR, P)[0];
  }
  out.wet = w;
  out.pond = ponds.map((f) => poly(f.geometry, 3, NEAR, P)[0]).join('');
  const rd = {};
  for (const f of roads) {
    const p = f.properties, n = nm(p.NAME) || nm(p.REF), k = (p.TYPE || '') + '|' + n;
    rd[k] = (rd[k] || '') + line(f.geometry, 3, P);
  }
  out.roads = Object.keys(rd).map((k) => [k.split('|')[0], k.split('|')[1], rd[k]]);
  return out;
}
