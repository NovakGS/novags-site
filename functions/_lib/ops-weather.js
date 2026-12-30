// Weather for Go/No-Go (novakgs.com/ops, Dec 30 2026). Nothing here uses Microsoft 365, and every source is a free U.S.
// government feed whose terms allow business use. (The Power App's winds aloft came from Open-Meteo's free service, which
// is for non-commercial use only, so it isn't used here.)
//   - Station reports (METAR) and airport forecasts (TAF): Aviation Weather Center, aviationweather.gov
//   - Hourly forecast, including wind at 98 and 260 ft: NOAA National Blend of Models, version 5, from NOAA's open data
//     bucket (noaa-nbm-pds). Each file is one map of the U.S. for one reading and one hour; only the piece holding the
//     spot is downloaded. Units in these files: knots, statute miles, hundreds of feet, %, and °F.
//   - Kp, measured and forecast: NOAA Space Weather Prediction Center, its table and its written 3-day forecast
import { factors, verdict, windAt120 } from '../../ops/score.js';

const UA = 'NovakGS-Ops/2.0 (novakgs.com)';
const AWC = 'https://aviationweather.gov/api/data', NBM = 'https://noaa-nbm-pds.s3.amazonaws.com';
const KP = 'https://services.swpc.noaa.gov/products/noaa-planetary-k-index-forecast.json', KP_TEXT = 'https://services.swpc.noaa.gov/text/3-day-forecast.txt';
const HOUR = 36e5, STATION_MAX_MIN = 90, STATION_MAX_MI = 45, MODEL_MAX_H = 8;
export const BASE = { name: 'Cross Plains', lat: 43.114, lon: -89.657 };   // the village, not an address

const source = (url) => (url.startsWith(AWC) ? 'the Aviation Weather Center' : url === KP ? 'NOAA’s space weather feed' : 'NOAA’s forecast feed');
const get = async (url, headers = {}) => {
  const r = await fetch(url, { headers: { 'User-Agent': UA, ...headers }, signal: AbortSignal.timeout(9000) });
  if (r.status !== 200 && r.status !== 206) { const e = new Error(`${source(url)} isn’t answering (${r.status})`); e.status = r.status; throw e; }
  return r;
};
// a feed that stumbles is asked once more before the app calls it down
const list = async (url, again = true) => {
  let r;
  try { r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(again ? 5000 : 8000) }); }
  catch (e) { if (again) return list(url, false); throw e; }
  if (r.status === 204) return [];   // "no data" from the Aviation Weather Center
  if (!r.ok) { if (again && (r.status === 429 || r.status >= 500)) return list(url, false); throw new Error(`${source(url)} isn’t answering (${r.status})`); }
  const j = await r.json(); if (!Array.isArray(j)) throw new Error(`${source(url)} sent something the app can’t read`); return j;
};
const num = (v) => { if (v === null || v === undefined || v === '') return null; const n = Number(v); return Number.isFinite(n) ? n : null; };
// what went wrong, in words he can use; anything unplanned (no connection, a timeout) reads as the feed not answering
const why = (e, from) => { const m = String((e && e.message) || e); return /isn’t answering|can’t read|no forecast newer/.test(m) ? m : `${from} didn’t answer`; };

export function miles(a, b) {
  const r = Math.PI / 180, x = Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lon - a.lon) * r / 2) ** 2;
  return 7917.6 * Math.asin(Math.sqrt(x));
}

// ---------------------------------------------------------------------------------------------- station report (METAR)
const PTS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
export const compass = (d) => (num(d) === null ? '' : PTS[Math.round(((Number(d) % 360) + 360) % 360 / 22.5) % 16]);
// lowest broken or overcast layer in feet above ground, 'none' for no such layer, null when the station didn't report the sky
export function ceiling(m) {
  const raw = String(m.rawOb || '').split(' RMK')[0], layers = Array.isArray(m.clouds) ? m.clouds : [];
  const vv = /\bVV(\d{3})\b/.exec(raw);
  if (vv) return Number(vv[1]) * 100;
  const low = layers.filter((c) => ['BKN', 'OVC', 'OVX', 'VV'].includes(c.cover));
  if (low.length) { const b = low.map((c) => num(c.base)).filter((x) => x !== null); return b.length ? Math.min(...b) : null; }
  if (layers.length || /\b(CLR|SKC|NSC|NCD|CAVOK|FEW\d{3}|SCT\d{3})\b/.test(raw)) return 'none';
  return null;
}
// the lowest few or scattered layer: not a ceiling, but Part 107's distance below clouds counts it
export const scattered = (m) => { const b = (Array.isArray(m.clouds) ? m.clouds : []).filter((c) => c.cover === 'FEW' || c.cover === 'SCT').map((c) => num(c.base)).filter((x) => x !== null); return b.length ? Math.min(...b) : null; };

// ---------------------------------------------------------------------------------------------- airport forecast (TAF)
// The forecast's text as pieces in time order: kind FM (from then on), BECMG (a change to what's in force), or TIMES
// (TEMPO and PROB: at times). ceil: ft, 'none', or null when the piece doesn't say. vis: SM, 10 for "more than 6". end: when the whole forecast ends.
export function readTaf(raw, issued) {
  const text = String(raw || ''), head = /\b(\d{2})(\d{2})\/(\d{2})(\d{2})\b/.exec(text);
  if (!head || !issued) return [];
  const when = (d, h, m = 0) => { const b = new Date(issued); let t = Date.UTC(b.getUTCFullYear(), b.getUTCMonth(), d, h, m); if (t < issued - 10 * 864e5) t = Date.UTC(b.getUTCFullYear(), b.getUTCMonth() + 1, d, h, m); return t; };
  const end = when(+head[3], +head[4]), out = [];
  const chunks = text.slice(head.index).split(/\s+(?=(?:FM\d{6}|BECMG|TEMPO|PROB\d{2})\b)/).reduce((a, c) => { if (/^PROB\d{2}$/.test(a[a.length - 1] || '')) a[a.length - 1] += ` ${c}`; else a.push(c); return a; }, []);
  for (const c of chunks) {
    const fm = /^FM(\d{2})(\d{2})(\d{2})/.exec(c), span = /\b(\d{2})(\d{2})\/(\d{2})(\d{2})\b/.exec(c), kind = /^(TEMPO|PROB)/.test(c) ? 'TIMES' : /^BECMG/.test(c) ? 'BECMG' : 'FM';
    const from = fm ? when(+fm[1], +fm[2], +fm[3]) : span ? when(+span[1], +span[2]) : null; if (from === null) continue;
    const sky = [...c.matchAll(/\b(FEW|SCT|BKN|OVC|VV)(\d{3})/g)].map((x) => ({ c: x[1], ft: +x[2] * 100 })), solid = sky.filter((x) => /BKN|OVC|VV/.test(x.c)), thin = sky.filter((x) => /FEW|SCT/.test(x.c));
    const v = /(?:^|\s)(P)?(?:(\d{1,2}) )?(?:(\d{1,2})|(\d)\/(\d{1,2}))SM\b/.exec(c), clear = /\b(SKC|CLR|NSC|CAVOK)\b/.test(c);
    out.push({ kind, from, to: kind === 'TIMES' && span ? when(+span[3], +span[4]) : end, end,
      ceil: solid.length ? Math.min(...solid.map((x) => x.ft)) : sky.length || clear ? 'none' : null, scat: thin.length ? Math.min(...thin.map((x) => x.ft)) : null,
      vis: v ? (v[1] ? 10 : (v[2] ? +v[2] : 0) + (v[3] ? +v[3] : +v[4] / +v[5])) : null });
  }
  return out;
}
const WX = { RA: 'Rain', DZ: 'Drizzle', SN: 'Snow', SG: 'Snow grains', PL: 'Ice pellets', GR: 'Hail', GS: 'Small hail', UP: 'Precipitation' };
// rain, snow, ice, or a thunderstorm in the report, in words; '' for none (fog and mist are already in the visibility)
export function precipNow(s) {
  for (const t of String(s || '').split(/\s+/)) {
    const m = /^([+-]?)(VC)?(MI|PR|BC|DR|BL|SH|TS|FZ)*((?:RA|DZ|SN|SG|PL|GR|GS|UP)*)/.exec(t);
    if (/TS/.test(t)) return 'Thunderstorm';
    if (!m || m[2] || !m[4] || /^[+-]?(BL|DR)/.test(t)) continue;
    const kind = WX[m[4].slice(0, 2)], pre = /FZ/.test(t) ? 'freezing ' : '', how = m[1] === '-' ? 'light ' : m[1] === '+' ? 'heavy ' : '';
    const w = `${how}${pre}${kind.toLowerCase()}`;
    return w[0].toUpperCase() + w.slice(1);
  }
  return '';
}
const toF = (c) => (num(c) === null ? null : Math.round(Number(c) * 9 / 5 + 32));
const SKY = { FEW: 'few clouds', SCT: 'scattered clouds', BKN: 'broken clouds', OVC: 'overcast', OVX: 'sky hidden', VV: 'sky hidden' };
export function plainReport(m) {
  const out = [], w = num(m.wspd), g = num(m.wgst);
  if (w === 0) out.push('Wind calm'); else if (w !== null) out.push(`Wind ${m.wdir === 'VRB' || num(m.wdir) === null ? 'variable' : `from the ${compass(m.wdir)}`} at ${w} kt${g ? `, gusting ${g}` : ''}`);
  if (m.visib !== null && m.visib !== undefined && m.visib !== '') out.push(`visibility ${m.visib} miles`);
  const c = (m.clouds || []).filter((x) => SKY[x.cover]);
  if (c.length) out.push(c.map((x) => `${SKY[x.cover]}${num(x.base) !== null ? ` at ${Number(x.base).toLocaleString('en-US')} ft` : ''}`).join(', ')); else if (ceiling(m) === 'none') out.push('sky clear');
  if (num(m.temp) !== null) out.push(`${toF(m.temp)}°F${num(m.dewp) !== null ? `, dew point ${toF(m.dewp)}°F` : ''}`);
  return out.length ? `${out.join('; ')}.` : '';
}
export function readStation(m, here) {
  const visText = String(m.visib ?? ''), vis = visText === '' ? null : num(visText.replace('+', ''));
  return {
    id: String(m.icaoId || ''), name: String(m.name || '').split(',')[0].replace(/\b(Arpt|Muni|Rgnl)\b/g, (w) => ({ Arpt: 'Airport', Muni: 'Municipal', Rgnl: 'Regional' }[w])),
    mi: Math.round(miles(here, { lat: Number(m.lat), lon: Number(m.lon) }) * 10) / 10,
    obs: num(m.obsTime) === null ? null : Number(m.obsTime) * 1000,
    wind: num(m.wspd), gust: num(m.wgst), dir: num(m.wdir), vis, visPlus: visText.includes('+'), ceil: ceiling(m), scat: scattered(m), temp: toF(m.temp), wx: precipNow(m.wxString),
    raw: String(m.rawOb || ''), plain: plainReport(m),
  };
}
// The nearest station whose latest report is fresh and complete; if none is complete, the nearest fresh one
export function pickStation(metars, here, now) {
  const all = metars.filter((m) => m && num(m.lat) !== null && num(m.lon) !== null).map((m) => readStation(m, here)).filter((s) => s.obs && s.mi <= STATION_MAX_MI)
    .sort((a, b) => a.mi - b.mi || b.obs - a.obs);
  const fresh = all.filter((s) => now - s.obs <= STATION_MAX_MIN * 60e3 && s.obs - now < 10 * 60e3);
  const full = fresh.find((s) => s.wind !== null && s.vis !== null && s.ceil !== null && s.temp !== null);
  return { station: full || fresh[0] || null, nearest: all[0] || null, skipped: full && all[0] && full.id !== all[0].id ? all[0] : null };
}

// ---------------------------------------------------------------------------------------------- forecast maps (NBM GeoTIFF)
// Where a spot falls on the maps' Lambert grid (sphere of 6,371,200 m, 25°N, 95°W)
export function project(lat, lon) {
  const R = 6371200, r = Math.PI / 180, p1 = 25 * r, n = Math.sin(p1), t = (a) => Math.tan(Math.PI / 4 + a / 2);
  const F = Math.cos(p1) * t(p1) ** n / n, rho = R * F / t(lat * r) ** n, rho0 = R * F / t(p1) ** n, th = n * (lon + 95) * r;
  return [rho * Math.sin(th), rho0 - rho * Math.cos(th)];
}
// TIFF LZW, stopping once `need` bytes are out (the spot's own row is as far as it has to go)
export function lzw(src, need) {
  const out = new Uint8Array(need), pre = new Uint16Array(4097), len = new Uint16Array(4097), ch = new Uint8Array(4097), first = new Uint8Array(4097);
  for (let i = 0; i < 256; i++) { len[i] = 1; ch[i] = i; first[i] = i; }
  let o = 0, bits = 0, buf = 0, p = 0, w = 9, next = 258, prev = -1;
  const put = (code, end) => { let q = end, k = code; for (let n = len[code]; n > 0; n--) { if (q < need) out[q] = ch[k]; k = pre[k]; q--; } };
  while (o < need) {
    while (bits < w) { if (p >= src.length) throw new Error('map piece cut short'); buf = ((buf << 8) | src[p++]) >>> 0; bits += 8; }
    const c = (buf >>> (bits - w)) & ((1 << w) - 1); bits -= w; buf &= (1 << bits) - 1;
    if (c === 256) { w = 9; next = 258; prev = -1; continue; }
    if (c === 257) throw new Error('map piece cut short');
    if (prev === -1) { out[o++] = c; prev = c; continue; }
    if (c > next) throw new Error('map piece damaged');
    if (next < 4096) { pre[next] = prev; len[next] = len[prev] + 1; first[next] = first[prev]; ch[next] = c < next ? first[c] : first[prev]; next++; }
    put(c, o + len[c] - 1); o += len[c];
    if (next === 511 || next === 1023 || next === 2047) w++;
    prev = c;
  }
  return out;
}
const bytes = async (url, a, b) => new Uint8Array(await (await get(url, { Range: `bytes=${a}-${b}` })).arrayBuffer());
export async function mapValue(url, here, read = bytes) {
  const h = await read(url, 0, 4095), d = new DataView(h.buffer, h.byteOffset, h.byteLength);
  if (d.getUint16(0, true) !== 0x4949 || d.getUint16(2, true) !== 42) throw new Error('not a map file');
  const T = {}, n = d.getUint16(8, true);
  for (let i = 0; i < n; i++) { const o = 10 + 12 * i; T[d.getUint16(o, true)] = { type: d.getUint16(o + 2, true), n: d.getUint32(o + 4, true), at: o + 8 }; }
  const one = (t, dflt) => (!T[t] ? dflt : T[t].type === 3 ? d.getUint16(T[t].at, true) : d.getUint32(T[t].at, true));
  const nth = (t, i) => d.getUint32(d.getUint32(T[t].at, true) + 4 * i, true), dbl = (t, i) => d.getFloat64(d.getUint32(T[t].at, true) + 8 * i, true);
  if (one(259) !== 5) throw new Error('map file packed a new way');
  const W = one(256), H = one(257), tw = one(322), th = one(323), [x, y] = project(here.lat, here.lon);
  const col = Math.floor((x - dbl(33922, 3)) / dbl(33550, 0)), row = Math.floor((dbl(33922, 4) - y) / dbl(33550, 1));
  if (!(col >= 0 && row >= 0 && col < W && row < H)) throw new Error('outside the forecast map');
  const tile = Math.floor(row / th) * Math.ceil(W / tw) + Math.floor(col / tw), at = nth(324, tile), size = nth(325, tile);
  const by = one(258) / 8, r = row % th, k = col % tw, raw = lzw(await read(url, at, at + size - 1), (r * tw + k + 1) * by), v = new DataView(raw.buffer);
  const isF = one(339, 1) === 3, pred = one(317, 1);
  if ((isF && (by !== 4 || pred !== 1)) || (!isF && by !== 2)) throw new Error('map file packed a new way');
  let z = 0;
  if (isF) z = v.getFloat32((r * tw + k) * 4, true);
  else if (pred === 2) for (let j = 0; j <= k; j++) z = (z + v.getInt16((r * tw + j) * 2, true)) << 16 >> 16;
  else z = v.getInt16((r * tw + k) * 2, true);
  if (z <= -9998 || !Number.isFinite(z)) throw new Error('no value at this spot');
  return z;
}
const p2 = (n) => String(n).padStart(2, '0');
const stamp = (t) => { const d = new Date(t); return `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}T${p2(d.getUTCHours())}:00`; };
// run: 'v5.1/<ms>' names the model version and the hour it was made
export const RUN_RE = /^v\d{1,2}\.\d{1,2}\/\d{13}$/;
export const runTime = (run) => Number(run.split('/')[1]);
export function mapUrl(run, what, t) {
  const [v, ms] = run.split('/'), d = new Date(Number(ms));
  return `${NBM}/blend${v}/conus/${d.getUTCFullYear()}/${p2(d.getUTCMonth() + 1)}/${p2(d.getUTCDate())}/${p2(d.getUTCHours())}00/${what}/blend${v}_conus_${what}_${stamp(d)}_${stamp(t)}.tif`;
}
// The newest forecast that is fully up. A run lands about 55 minutes after its hour. If NOAA moves to a new version
// number, the folder list at the top of the bucket shows it.
const there = async (url) => { try { await bytes(url, 0, 3); return true; } catch (e) { if (e.status === 404 || e.status === 403) return false; throw e; } };
let version = 'v5.1';
export async function newestRun(now, need) {
  const tryRuns = async (v, back) => {
    for (let i = 0; i <= back; i++) { const run = `${v}/${Math.floor((now - 50 * 60e3) / HOUR) * HOUR - i * HOUR}`; if (await there(mapUrl(run, 'windspd80', need))) return run; }
    return null;
  };
  const known = await tryRuns(version, 3);
  if (known) return known;
  const xml = await (await get(`${NBM}/?list-type=2&delimiter=/`)).text();
  const vs = [...xml.matchAll(/<Prefix>blend(v\d+\.\d+)\/<\/Prefix>/g)].map((m) => m[1]).sort((a, b) => b.localeCompare(a, 'en', { numeric: true }));
  for (const v of vs.slice(0, 2)) { const run = await tryRuns(v, v === version ? MODEL_MAX_H : 3); if (run) { version = v; return run; } }
  throw new Error('no forecast newer than 8 hours is up');
}
const NO_CEILING = 1000;   // hundreds of feet: the maps use a very large number for "no ceiling"
// One forecast hour: readings at the start of the hour, and the chance of precipitation during it
export async function forecastHour(run, t, here, read = bytes) {
  const what = { w30: ['windspd30', t], w80: ['windspd80', t], gust: ['windgust', t], dir: ['winddir', t], vis: ['vis', t], ceil: ['ceil', t], temp: ['temp', t], precip: ['pop01', t + HOUR],
    sky: ['sky', t], cover: ['awccldlayer1c', t] };   // how much of the sky is covered, and by the layer the ceiling comes from
  const keys = Object.keys(what), got = await Promise.allSettled(keys.map((k) => mapValue(mapUrl(run, what[k][0], what[k][1]), here, read)));
  const v = {}; got.forEach((g, i) => { v[keys[i]] = g.status === 'fulfilled' ? g.value : null; });
  return { t, gust: v.gust, dir: v.dir, vis: v.vis === null ? null : Math.round(v.vis * 10) / 10, ceil: v.ceil === null ? null : v.ceil >= NO_CEILING ? 'none' : v.ceil * 100,
    temp: v.temp, precip: v.precip, w80: v.w80, w120: windAt120(v.w30, v.w80), sky: v.sky, cover: v.cover, failed: keys.filter((k) => v[k] === null) };
}

// ---------------------------------------------------------------------------------------------- Kp
// [{ t, kp, kind: 'observed' | 'estimated' | 'predicted' }], one for each 3 hours; t is when the 3 hours start (UTC)
export function readKp(rows, now) {
  return rows.map((r) => ({ t: Date.parse(`${r.time_tag}Z`), kp: num(r.kp), kind: String(r.observed || '') })).filter((r) => r.t && r.kp !== null && r.t > now - 6 * HOUR && r.t < now + 48 * HOUR);
}
// NOAA's written 3-day forecast has its own Kp for each 3 hours, by a forecaster. { start (ms): kp }
export function readKpText(text) {
  const y = /:Issued:\s*(\d{4}) (\w{3}) (\d{1,2})/.exec(text), out = {}, M = 'JanFebMarAprMayJunJulAugSepOctNovDec';
  const at = String(text).indexOf('NOAA Kp index breakdown'), days = at < 0 ? null : /\n\s+((?:[A-Z][a-z]{2} \d{2}\s*){3})\n/.exec(String(text).slice(at));
  if (!y || !days) return out;
  const list = [...days[1].matchAll(/([A-Z][a-z]{2}) (\d{2})/g)].map((d) => { const m = M.indexOf(d[1]) / 3; return Date.UTC(+y[1] + (m === 0 && y[2] === 'Dec' ? 1 : 0), m, +d[2]); });
  for (const r of String(text).slice(at).matchAll(/^(\d{2})-\d{2}UT\s+(.+)$/gm)) [...r[2].matchAll(/(\d+\.\d+)(?:\s*\(G\d\))?/g)].slice(0, 3).forEach((v, i) => { out[list[i] + +r[1] * HOUR] = +v[1]; });
  return out;
}
export const kpAt = (kp, t) => { const r = (kp || []).find((x) => t >= x.t && t < x.t + 3 * HOUR); return r || null; };

// ---------------------------------------------------------------------------------------------- everything for "now"
export async function conditionsNow(here, now = Date.now()) {
  const box = (lat, lon) => { const k = Math.cos(here.lat * Math.PI / 180); return [here.lat - lat, here.lon - lon / k, here.lat + lat, here.lon + lon / k].map((x) => x.toFixed(1)).join(','); };
  const soon = Math.round(now / HOUR) * HOUR, floor = Math.floor(now / HOUR) * HOUR, errors = {};
  const names = { station: 'the Aviation Weather Center', taf: 'the Aviation Weather Center', kp: 'NOAA’s space weather feed', model: 'NOAA’s forecast feed' };
  const keep = (k, p) => p.catch((e) => { errors[k] = why(e, names[k]); return null; });
  const [metars, tafs, kpRows, kpText, model] = await Promise.all([
    keep('station', list(`${AWC}/metar?bbox=${box(0.7, 0.7)}&format=json`)),
    keep('taf', list(`${AWC}/taf?bbox=${box(1.1, 1.1)}&format=json`)),
    keep('kp', list(KP)),
    fetch(KP_TEXT, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(6000) }).then((r) => (r.ok ? r.text() : '')).then(readKpText).catch(() => ({})),   // a second opinion: fine without it
    keep('model', (async () => {
      const run = await newestRun(now, soon);
      const of = (w, t) => mapValue(mapUrl(run, w, t), here).catch((e) => { errors[w] = why(e, 'part of NOAA’s forecast'); return null; });
      const [w30, w80, p1, p2_, p3] = await Promise.all([of('windspd30', soon), of('windspd80', soon), ...[1, 2, 3].map((i) => of('pop01', floor + i * HOUR))]);
      return { run, w30, w80, precip: [p1, p2_, p3].some((x) => x === null) ? null : Math.max(p1, p2_, p3) };
    })()),
  ]);
  const { station: s, nearest, skipped } = metars ? pickStation(metars, here, now) : { station: null, nearest: null, skipped: null };
  if (metars && !s) errors.station = nearest ? `the nearest report (${nearest.id}) is ${Math.round((now - nearest.obs) / 60e3)} minutes old` : `no station within ${STATION_MAX_MI} miles has reported`;
  const kp = (kpRows ? readKp(kpRows, now) : []).map((x) => (kpText[x.t] !== undefined && x.kind !== 'observed' ? { ...x, alt: kpText[x.t] } : x)), k = kpAt(kp, now);
  if (kpRows && !k) errors.kp = 'no reading for this hour';
  const taf = (tafs || []).filter((t) => t && t.rawTAF && num(t.lat) !== null).map((t) => ({ id: t.icaoId, raw: String(t.rawTAF), issued: Date.parse(t.issueTime) || null, until: (num(t.validTimeTo) || 0) * 1000, mi: Math.round(miles(here, { lat: Number(t.lat), lon: Number(t.lon) })) }))
    .map((t) => ({ ...t, parts: readTaf(t.raw, t.issued) })).filter((t) => t.until > now).sort((a, b) => a.mi - b.mi)[0] || null;
  const windText = !s || s.wind === null ? '' : s.wind === 0 && !s.gust ? 'Calm' : `${s.wind} kt${s.gust ? `, gusts ${s.gust}` : ''}`;
  const cond = { wind: s && s.wind, gust: s && s.gust, windText, vis: s && s.vis, visPlus: !!(s && s.visPlus), ceil: s && s.ceil, scat: s && s.scat, temp: s && s.temp, wx: s ? s.wx : '',
    w80: model && model.w80, w120: model ? windAt120(model.w30, model.w80) : null, precip: model && model.precip, kp: k && k.kp };
  return { at: now, lat: here.lat, lon: here.lon, cond, station: s, skipped: skipped ? { id: skipped.id, mi: skipped.mi, obs: skipped.obs } : null, taf, kp, kpKind: k ? k.kind : '', run: model ? model.run : null, errors };
}

// Answers kept for a few minutes, so opening the app again (or a page full of visitors on a calendar) doesn't ask NOAA for
// the same thing. An answer with a failure in it is never kept.
export async function kept(origin, waitUntil, key, seconds, make, skip = false) {
  const cache = caches.default, id = new Request(`${origin}/ops/_kept/${key}`);
  const hit = skip ? null : await cache.match(id).catch(() => null);
  if (hit) return hit.json();
  const { body, ok } = await make();
  if (ok) waitUntil(cache.put(id, new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json', 'Cache-Control': `public, max-age=${seconds}` } })).catch(() => {}));
  return body;
}
export const keptNow = (origin, waitUntil, here, skip) => kept(origin, waitUntil, `now/${here.lat},${here.lon}`, 240,
  async () => { const body = await conditionsNow(here); return { body, ok: !Object.keys(body.errors).length }; }, skip);

// What the deer and pet calendars hold for (functions/api/availability.js): the readings past a limit in Cross Plains
// right now, from the same kept check the app shows, scored by the same code. Returns null when a reading is missing and
// nothing else is past a limit, so the calendar can fall back to the Power App's weather row.
export async function baseHold(origin, waitUntil) {
  const c = await keptNow(origin, waitUntil, BASE), v = verdict(factors(c.cond));
  if (v.code === 'NONE') return null;
  return { updatedAt: new Date(c.at).toISOString(), nogo: v.no.map((f) => ({ label: f.label, val: f.val, note: f.limit })) };
}
