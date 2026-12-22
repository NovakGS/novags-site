// Cloudflare Pages Function: /api/conditions?lat=..&lon=..
// Current wind and a 4-day outlook for a listing's own location, for the Thermals & Hunting Conditions section
// (listing-fixes/thermals.js). Source: National Weather Service API (api.weather.gov): free, no key, asks for a
// User-Agent that names the app. Answers are cached 20 minutes per location so visitors don't each call the NWS.
//
// GET -> { ok, source, updated, now:{dir_deg, speed_mph, gust_mph, temp_f, sky},
//          days:[{date:'YYYY-MM-DD', wind_dir_deg, wind_mph, hi_f, lo_f, pressure_trend:'rising'|'falling'|'steady'|null}],
//          front: text|null, pressure_from: 'forecast'|'station'|null }
// "now" is the NWS hourly forecast for the hour we're in, for the property's own forecast grid square.
// Pressure comes from the forecast grid when the NWS fills it in for that spot; otherwise from the nearest
// station's last 24 hours of readings (today's trend only). Sun and moon times are worked out in the browser.

const UA = '(novakgs.com, listing conditions)';
const TZ = 'America/Chicago';
const CACHE_SECONDS = 20 * 60;
const DIRS = { N: 0, NNE: 22.5, NE: 45, ENE: 67.5, E: 90, ESE: 112.5, SE: 135, SSE: 157.5, S: 180, SSW: 202.5, SW: 225, WSW: 247.5, W: 270, WNW: 292.5, NW: 315, NNW: 337.5 };

const json = (obj, status = 200, maxAge = CACHE_SECONDS) => new Response(JSON.stringify(obj), {
  status, headers: { 'Content-Type': 'application/json', 'Cache-Control': `public, max-age=${maxAge}` } });
async function nws(url) {
  const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/geo+json' } });
  if (!r.ok) throw new Error(`NWS ${r.status} ${url}`);
  return r.json();
}
const localDate = d => new Date(d).toLocaleDateString('en-CA', { timeZone: TZ });
// "10 mph" or "5 to 10 mph" -> the higher number
const mph = s => { const n = String(s || '').match(/\d+/g); return n ? Math.max(...n.map(Number)) : null; };
// NWS grid series: [{validTime:'2026-12-22T12:00:00+00:00/PT3H', value}] -> [{t:Date ms, v}] one per hour
function series(layer) {
  const out = [];
  for (const x of (layer && layer.values) || []) {
    if (x.value == null) continue;
    const [start, dur] = x.validTime.split('/'), h = Number((dur.match(/(\d+)H/) || [0, 1])[1]) + 24 * Number((dur.match(/(\d+)D/) || [0, 0])[1]);
    for (let i = 0; i < Math.max(1, h); i++) out.push({ t: Date.parse(start) + i * 3600e3, v: x.value });
  }
  return out;
}
function trend(points) { // hPa change over the day
  if (points.length < 2) return null;
  const d = points[points.length - 1].v - points[0].v;
  return Math.abs(d) < 1 ? 'steady' : d > 0 ? 'rising' : 'falling';
}
// A cold front is "likely" when pressure falls at least 3 hPa to a low and rises at least 2 hPa within 24 hours
// after it, while the wind turns at least 90 degrees across that low (Novak rule, Dec 22 2026; not an NWS product).
function front(press, hourly) {
  if (press.length < 12) return null;
  let lo = 0; press.forEach((p, i) => { if (p.v < press[lo].v) lo = i; });
  const before = Math.max(...press.slice(0, lo + 1).map(p => p.v)) - press[lo].v;
  const after = Math.max(...press.slice(lo).filter(p => p.t - press[lo].t <= 24 * 3600e3).map(p => p.v)) - press[lo].v;
  if (before < 3 || after < 2) return null;
  const tLo = press[lo].t, near = hourly.filter(h => Math.abs(Date.parse(h.startTime) - tLo) <= 9 * 3600e3);
  if (near.length < 2) return null;
  const a = DIRS[near[0].windDirection], b = DIRS[near[near.length - 1].windDirection];
  if (a == null || b == null) return null;
  const turn = Math.abs(((b - a + 540) % 360) - 180);
  if (turn < 90) return null;
  const when = new Date(tLo).toLocaleString('en-US', { timeZone: TZ, weekday: 'long', hour: 'numeric' });
  return `Cold front likely around ${when}: pressure falls, then rises as the wind swings from ${near[0].windDirection} to ${near[near.length - 1].windDirection}.`;
}

export async function onRequestGet({ request, waitUntil }) {
  const u = new URL(request.url);
  const lat = Number(u.searchParams.get('lat')), lon = Number(u.searchParams.get('lon'));
  if (!(lat > 24 && lat < 50 && lon > -125 && lon < -66)) return json({ ok: false, error: 'lat and lon for a US location are needed' }, 400, 60);
  const key = new Request(`${u.origin}/api/conditions?lat=${lat.toFixed(3)}&lon=${lon.toFixed(3)}`);
  const cache = caches.default, hit = await cache.match(key);
  if (hit) return hit;
  try {
    const pt = (await nws(`https://api.weather.gov/points/${lat.toFixed(4)},${lon.toFixed(4)}`)).properties;
    const [hourly, grid] = await Promise.all([nws(pt.forecastHourly), nws(pt.forecastGridData).catch(() => null)]);
    const hrs = hourly.properties.periods || [];
    const nowMs = Date.now(), cur = hrs.find(h => Date.parse(h.startTime) <= nowMs && Date.parse(h.endTime) > nowMs) || hrs[0];
    const gusts = series(grid && grid.properties.windGust); // km/h
    const g = gusts.find(x => Math.abs(x.t - Date.parse(cur.startTime)) < 3600e3);
    const now = { dir_deg: DIRS[cur.windDirection] ?? null, speed_mph: mph(cur.windSpeed), gust_mph: g ? Math.round(g.v * 0.621371) : null,
      temp_f: cur.temperatureUnit === 'C' ? cur.temperature * 9 / 5 + 32 : cur.temperature, sky: cur.shortForecast };
    // pressure: forecast grid if filled in (Pa or hPa), else the nearest station
    let press = series(grid && grid.properties.pressure).map(p => ({ t: p.t, v: p.v > 2000 ? p.v / 100 : p.v })), from = press.length ? 'forecast' : null;
    if (!press.length && pt.observationStations) {
      try {
        const sts = await nws(pt.observationStations), sid = sts.features[0].properties.stationIdentifier;
        const obs = await nws(`https://api.weather.gov/stations/${sid}/observations?limit=30`);
        press = obs.features.map(f => ({ t: Date.parse(f.properties.timestamp), v: (f.properties.barometricPressure || {}).value }))
          .filter(p => p.v != null).map(p => ({ t: p.t, v: p.v / 100 })).sort((a, b) => a.t - b.t);
        from = press.length ? 'station' : null;
      } catch (e) { /* no pressure */ }
    }
    const days = [];
    for (let i = 0; i < 4; i++) {
      const key = localDate(nowMs + i * 24 * 3600e3), hs = hrs.filter(h => localDate(h.startTime) === key);
      if (!hs.length) { days.push({ date: key }); continue; }
      const noon = hs.find(h => new Date(h.startTime).toLocaleString('en-US', { timeZone: TZ, hour: 'numeric', hour12: false }) === '12') || hs[Math.floor(hs.length / 2)];
      const temps = hs.map(h => h.temperature), pd = press.filter(p => localDate(p.t) === key);
      days.push({ date: key, wind_dir_deg: DIRS[noon.windDirection] ?? null, wind_mph: mph(noon.windSpeed),
        hi_f: Math.max(...temps), lo_f: Math.min(...temps), pressure_trend: from === 'station' && i > 0 ? null : trend(pd) });
    }
    const body = { ok: true, source: 'National Weather Service', updated: new Date().toISOString(), now, days,
      front: from === 'forecast' ? front(press.filter(p => p.t >= nowMs - 6 * 3600e3), hrs) : null, pressure_from: from };
    const res = json(body);
    waitUntil(cache.put(key, res.clone()));
    return res;
  } catch (e) {
    return json({ ok: false, error: 'The weather service did not answer. Try again in a few minutes.' }, 502, 60);
  }
}
