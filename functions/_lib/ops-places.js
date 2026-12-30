// Places for the Ops app: looking one up, and the list Gregg saves. Saved places are in D1 (NOVAK_DB, table ops_places).
const UA = 'NovakGS-Ops/2.0 (novakgs.com)';
const okSpot = (lat, lon) => Number.isFinite(lat) && Number.isFinite(lon) && lat > 24 && lat < 50 && lon > -125 && lon < -66;

let ready = false;
async function db(env) {
  if (!env.NOVAK_DB) throw new Error('no database');
  if (!ready) { await env.NOVAK_DB.prepare('CREATE TABLE IF NOT EXISTS ops_places (id INTEGER PRIMARY KEY, name TEXT NOT NULL, lat REAL NOT NULL, lon REAL NOT NULL, created INTEGER)').run(); ready = true; }
  return env.NOVAK_DB;
}
export async function listPlaces(env) {
  return (await (await db(env)).prepare('SELECT id, name, lat, lon FROM ops_places ORDER BY name COLLATE NOCASE').all()).results || [];
}
export async function savePlace(env, b) {
  const name = String(b.name || '').replace(/\s+/g, ' ').trim().slice(0, 60), lat = Number(b.lat), lon = Number(b.lon);
  if (!name) return { error: 'Give the place a name.' };
  if (!okSpot(lat, lon)) return { error: 'That spot is outside the lower 48 states.' };
  const d = await db(env);
  if (((await d.prepare('SELECT COUNT(*) AS n FROM ops_places').first()) || {}).n >= 200) return { error: 'You have 200 saved places. Remove one first.' };
  const r = await d.prepare('INSERT INTO ops_places (name, lat, lon, created) VALUES (?, ?, ?, ?) RETURNING id, name, lat, lon').bind(name, lat, lon, Date.now()).first();
  return { place: r };
}
export async function removePlace(env, id) { await (await db(env)).prepare('DELETE FROM ops_places WHERE id = ?').bind(Number(id) || 0).run(); }

// An address (U.S. Census geocoder), then a town, road, or landmark (OpenStreetMap), or a typed latitude and longitude
export async function findPlace(q) {
  const m = /^(-?\d{1,2}(?:\.\d+)?)\s*[, ]\s*(-?\d{1,3}(?:\.\d+)?)$/.exec(q);
  if (m) { const lat = Number(m[1]), lon = Number(m[2]); return okSpot(lat, lon) ? { name: `${lat.toFixed(4)}, ${lon.toFixed(4)}`, lat, lon } : null; }
  const ask = async (u, h = {}) => { const r = await fetch(u, { headers: { 'User-Agent': UA, ...h }, signal: AbortSignal.timeout(7000) }); return r.ok ? r.json() : null; };
  if (/\d/.test(q)) {
    try {
      const a = (await ask(`https://geocoding.geo.census.gov/geocoder/locations/onelineaddress?benchmark=Public_AR_Current&format=json&address=${encodeURIComponent(q)}`))?.result?.addressMatches?.[0];
      if (a && okSpot(a.coordinates.y, a.coordinates.x)) return { name: caps(a.matchedAddress), lat: a.coordinates.y, lon: a.coordinates.x };
    } catch {}
  }
  try {   // the box makes a town name mean the Wisconsin one first; other states still match when they're typed
    const o = (await ask(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=us&viewbox=-93,47.2,-86.8,42.4&q=${encodeURIComponent(q)}`, { 'Accept-Language': 'en' }))?.[0];
    if (o && okSpot(Number(o.lat), Number(o.lon))) return { name: o.display_name.split(', ').filter((x) => !/^(United States|\d{5}|.* County)$/.test(x)).slice(0, 3).join(', '), lat: Number(o.lat), lon: Number(o.lon) };
  } catch {}
  return null;
}
// the Census answers in capitals: "1234 MAIN ST, CROSS PLAINS, WI, 53528"
const caps = (s) => String(s).toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase()).replace(/, ([A-Z][a-z]), (\d{5})$/, (x, st, z) => `, ${st.toUpperCase()} ${z}`);
