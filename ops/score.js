// Go/No-Go scoring for the Novak|GS Ops app (novakgs.com/ops). One copy, used by the app's screen in the browser and by
// the site's functions (the deer and pet calendars' weather hold), so the two can never disagree about the same reading.
//
// Visibility and ceiling follow 14 CFR 107.51 (Gregg, Dec 30 2026: "my limits should be set to what's applicable for part
// 107 when it comes to visibility and ceiling"): at least 3 statute miles, and the aircraft at least 500 ft below clouds, so
// the lowest ceiling is the planned flight height plus 500 ft. The other limits, the caution bands' widths, and the
// precipitation steps are the Power App's own (novak-ops worker, Oct 27 2026), kept the same day.
export const LIMITS = {
  aloft: 20,       // kt, wind at about 260 and 390 ft above ground: above this is No-Go
  gust: 25,        // kt, surface wind or gust: above this is No-Go
  vis: 3,          // statute miles: below this is No-Go
  below: 500,      // ft to stay below clouds: a ceiling under flight height + this is No-Go
  kp: 5,           // planetary Kp: at or above this is No-Go
  temp: 14,        // °F: below this is No-Go
  precip: 40,      // % chance in the next 3 hours: at or above this is Caution
  precipNo: 70,    // and at or above this is No-Go
};
export const HEIGHT = 400;                                       // ft, the planned flight height unless he picks another
export const ceilingFor = (height) => height + LIMITS.below;     // 900 ft for a 400 ft flight
export const CAUTION = {
  aloft: LIMITS.aloft * 0.85, gust: LIMITS.gust * 0.85,   // from 17 kt and 21.25 kt up
  vis: LIMITS.vis * 1.5, ceilBy: 1.5,                     // below 4.5 SM, and below 1.5 times the lowest ceiling (1,350 ft at 400 ft)
  kp: LIMITS.kp - 1, temp: LIMITS.temp + 9,               // from Kp 4 up, below 23°F
};
export const MAX_AGE = { station: 90, model: 8 * 60, screen: 30 };   // minutes before a reading counts as too old to use

export const GO = 0, CAUTIOUS = 1, NOGO = 2, SPLIT = 'split';   // a factor's state; null = no usable reading. SPLIT: forecasts disagree about a limit
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const over = (v, no, near) => (!isNum(v) ? null : v > no ? NOGO : v >= near ? CAUTIOUS : GO);
const under = (v, no, near) => (!isNum(v) ? null : v < no ? NOGO : v < near ? CAUTIOUS : GO);
const ft = (n) => Math.round(n).toLocaleString('en-US');
const NONE = 'No Reading';

// c: { gust, wind, w120, w80, vis, visPlus, ceil (ft, or 'none' for no ceiling), precip, wx, temp, kp, windText, src: {key: text} }
// scat: the lowest few or scattered layer in ft, or null. force: { key: { st, val, note } } from blend() below.
// Every value may be null when there is no usable reading. A factor with no reading never counts as fine.
export function factors(c, height = HEIGHT) {
  const src = c.src || {}, L = LIMITS, least = ceilingFor(height), force = c.force || {};
  // Part 107's 500 ft applies to any cloud, so a few or scattered low clouds are a caution, though they aren't a ceiling
  const scat = isNum(c.scat) && c.scat < least && !(isNum(c.ceil) && c.ceil < least) ? c.scat : null, base = c.ceil === 'none' ? GO : under(c.ceil, least, least * CAUTION.ceilBy);
  const surf = isNum(c.wind) || isNum(c.gust) ? Math.max(isNum(c.gust) ? c.gust : 0, isNum(c.wind) ? c.wind : 0) : null;
  const wind = surf === null ? NONE : c.windText || (surf === 0 ? 'Calm' : `${Math.round(surf)} kt`);
  const rows = [
    { key: 'ceil', label: 'Ceiling', val: c.ceil === 'none' ? 'None' : isNum(c.ceil) ? `${ft(c.ceil)} ft` : NONE, limit: `Min ${ft(least)} ft`,
      st: base === GO && scat !== null ? CAUTIOUS : base, use: isNum(c.ceil) ? least / Math.max(c.ceil, 1) : 0 },
    { key: 'vis', label: 'Visibility', val: isNum(c.vis) ? `${visText(c.vis)}${c.visPlus ? '+' : ''} SM` : NONE, limit: `Min ${L.vis} SM`,
      st: under(c.vis, L.vis, CAUTION.vis), use: isNum(c.vis) ? L.vis / Math.max(c.vis, 0.05) : 0 },
    { key: 'surface', label: 'Surface Wind', val: wind, limit: `Max ${L.gust} kt gust`,
      st: over(surf, L.gust, CAUTION.gust), use: isNum(surf) ? surf / L.gust : 0 },
    { key: 'w80', label: 'Wind at 260 ft', val: isNum(c.w80) ? `${Math.round(c.w80)} kt` : NONE, limit: `Max ${L.aloft} kt`,
      st: over(c.w80, L.aloft, CAUTION.aloft), use: isNum(c.w80) ? c.w80 / L.aloft : 0 },
    { key: 'w120', label: 'Wind at 390 ft', val: isNum(c.w120) ? `${Math.round(c.w120)} kt` : NONE, limit: `Max ${L.aloft} kt`,
      st: over(isNum(c.w120) ? Math.round(c.w120) : null, L.aloft, CAUTION.aloft), use: isNum(c.w120) ? c.w120 / L.aloft : 0 },
    { key: 'precip', label: 'Precipitation', val: isNum(c.precip) ? `${Math.round(c.precip)}%` : NONE, limit: `Under ${L.precip}%`,
      st: !isNum(c.precip) ? null : c.precip >= L.precipNo ? NOGO : c.precip >= L.precip || c.wx ? CAUTIOUS : GO, use: isNum(c.precip) ? c.precip / L.precipNo : 0 },
    { key: 'temp', label: 'Temperature', val: isNum(c.temp) ? `${Math.round(c.temp)}°F` : NONE, limit: `Min ${L.temp}°F`,
      st: under(isNum(c.temp) ? Math.round(c.temp) : null, L.temp, CAUTION.temp), use: isNum(c.temp) ? Math.min(1.25, Math.max(0, 1 - (c.temp - L.temp) / 60)) : 0 },
    { key: 'kp', label: 'Geomagnetic Kp', val: isNum(c.kp) ? c.kp.toFixed(1) : NONE, limit: `Under ${L.kp}`,
      st: !isNum(c.kp) ? null : c.kp >= L.kp ? NOGO : c.kp >= CAUTION.kp ? CAUTIOUS : GO, use: isNum(c.kp) ? c.kp / L.kp : 0 },
  ];
  // the 14°F minimum always shows; the battery note is extra, and never replaces it
  const note = { ceil: scat !== null ? `Some clouds at ${ft(scat)} ft` : '', precip: c.wx ? `${c.wx} reported now` : '', temp: isNum(c.temp) && c.temp < 50 ? 'Pre-warm the batteries' : '', kp: 'Affects GNSS and RTK' };
  return rows.map((r) => ({ ...r, ...(force[r.key] || {}) })).map((r) => ({ ...r, use: Math.round(Math.min(1.25, Math.max(0, r.use)) * 100) / 100, note: r.note || note[r.key] || '', src: src[r.key] || '' }));
}
const visText = (v) => (v >= 10 ? '10' : v >= 3 ? String(Math.round(v * 10) / 10) : ({ 0.25: '1/4', 0.5: '1/2', 0.75: '3/4', 1.25: '1 1/4', 1.5: '1 1/2', 1.75: '1 3/4', 2.5: '2 1/2' }[v] || String(Math.round(v * 100) / 100)));

// The verdict over a set of factors. One reading past a limit is No-Go whatever else is missing. Otherwise a missing
// reading means no verdict at all: 'NONE' never shows as Go or Caution. Then forecasts that disagree about a limit: 'SPLIT'
// is its own answer too, never a Go and never part of the best window.
export function verdict(list) {
  const is = (s) => list.filter((f) => f.st === s), no = is(NOGO), near = is(CAUTIOUS), missing = is(null), split = is(SPLIT);
  return { code: no.length ? 'NOGO' : missing.length ? 'NONE' : split.length ? 'SPLIT' : near.length ? 'CAUTION' : 'GO', no, near, missing, split };
}
export const WORD = { GO: 'Go', CAUTION: 'Caution', NOGO: 'No-Go', NONE: 'No Verdict', SPLIT: 'Mixed' };

// ---------------------------------------------------------------------------------------------- forecast hours, more than one source
// The airport forecast in force at a moment. parts: readTaf() in functions/_lib/ops-weather.js.
// { ceil, vis, scat } for what it calls for, low: the worst it says could happen at times. null outside its hours.
export function tafAt(parts, t) {
  let now = null, times = [];
  for (const p of parts || []) {
    if (t < p.from) continue;
    if (p.kind === 'FM') now = { ...p }; else if (p.kind === 'BECMG' && now) now = { ...now, ...Object.fromEntries(['ceil', 'vis', 'scat'].filter((k) => p[k] !== null).map((k) => [k, p[k]])) };
    else if (p.kind === 'TIMES' && t < p.to) times.push(p);
  }
  if (!now || t >= Math.max(...parts.map((p) => p.end))) return null;
  const worst = (k) => { const v = times.map((p) => p[k]).filter(isNum); return v.length ? Math.min(...v) : null; };
  return { ceil: now.ceil, vis: now.vis, scat: now.scat, low: { ceil: worst('ceil'), vis: worst('vis') } };
}
// NOAA's hourly blend gives a low ceiling height even for hours that its own cloud cover calls mostly clear. Over December
// 2026 at 40 Midwest airports, a forecast ceiling under 900 ft came true about two times in three, down to 30% cloud cover.
// Under 30%, with the layer rated barely broken, it was real about one time in ten. So:
//   - low in the blend and in the airport forecast: No-Go
//   - low in only one of them: the forecasts disagree, and the hour says so
//   - low in the blend, but barely broken with under 30% cover: Caution when the airport forecast sees no low ceiling
//     either, and otherwise a disagreement within the blend itself
// h: one hour from /ops/api/hours. taf: tafAt() or null. tafId: 'KMSN'. kp: { kp, alt } (alt: NOAA's written forecast)
export function blend(h, taf, tafId, kp, height = HEIGHT) {
  const least = ceilingFor(height), out = {}, one = (c) => (c === 'none' ? 'no ceiling' : `${ft(c)} ft`);
  const low = isNum(h.ceil) && h.ceil < least, thin = low && isNum(h.sky) && isNum(h.cover) && h.sky < 30 && h.cover <= 60;
  const tLow = taf && isNum(taf.ceil) && taf.ceil < least, sky = `${Math.round(h.sky)}% cloud cover`;
  const lower = (a, b) => (isNum(a) && isNum(b) ? Math.min(a, b) : isNum(a) ? a : b);
  let ceil = h.ceil;
  if (low && taf && !tLow) out.ceil = thin ? { st: CAUTIOUS, val: taf.ceil === 'none' ? 'None' : one(taf.ceil), note: `A low layer at ${one(h.ceil)} is possible, with ${sky}` }
    : { st: SPLIT, val: `${ft(h.ceil)} ft or ${taf.ceil === 'none' ? 'none' : `${ft(taf.ceil)} ft`}`, note: `NOAA’s hourly forecast says ${one(h.ceil)}. ${tafId}’s airport forecast says ${one(taf.ceil)}` };
  else if (low && !taf && thin) out.ceil = { st: SPLIT, val: `${ft(h.ceil)} ft or none`, note: `NOAA’s hourly forecast says ${one(h.ceil)}, but only ${sky}` };
  else if (!low && h.ceil !== null && tLow) out.ceil = { st: SPLIT, val: `${ft(taf.ceil)} ft or ${h.ceil === 'none' ? 'none' : one(h.ceil)}`, note: `${tafId}’s airport forecast says ${one(taf.ceil)}. NOAA’s hourly forecast says ${one(h.ceil)}` };
  else if (taf && taf.ceil !== null && ceil !== null) ceil = lower(h.ceil, taf.ceil);
  else if (tLow) ceil = taf.ceil;
  const at = (k, v) => ({ st: CAUTIOUS, note: `${tafId}’s airport forecast has ${v} at times` });
  if (!out.ceil && ceil !== null && !(isNum(ceil) && ceil < least) && taf && isNum(taf.low.ceil) && taf.low.ceil < least) out.ceil = at('ceil', one(taf.low.ceil));
  let vis = h.vis;
  if (taf && isNum(taf.vis) && isNum(h.vis)) {
    const a = h.vis < LIMITS.vis, b = taf.vis < LIMITS.vis;
    if (a !== b) out.vis = { st: SPLIT, val: `${visText(Math.min(h.vis, taf.vis))} or ${visText(Math.max(h.vis, taf.vis))} SM`, note: `NOAA’s hourly forecast says ${visText(h.vis)} SM. ${tafId}’s airport forecast says ${visText(taf.vis)} SM` };
    else { vis = Math.min(h.vis, taf.vis); if (!b && isNum(taf.low.vis) && taf.low.vis < LIMITS.vis) out.vis = at('vis', `${visText(taf.low.vis)} SM`); }
  }
  if (kp && isNum(kp.alt) && isNum(kp.kp) && (kp.kp >= LIMITS.kp) !== (kp.alt >= LIMITS.kp)) out.kp = { st: SPLIT, val: `${kp.kp.toFixed(1)} or ${kp.alt.toFixed(1)}`, note: `NOAA’s Kp table says ${kp.kp.toFixed(1)}. Its written forecast says ${kp.alt.toFixed(1)}` };
  return { ceil, vis, scat: taf ? taf.scat : null, force: out };
}

// The longest run of Go hours; if there is none, the longest run of Go and Caution hours
export function bestWindow(hours) {
  const run = (ok) => {
    let best = null, cur = null;
    for (const h of hours) {
      if (ok(h.code)) { cur = cur && cur.end === h.t ? { ...cur, end: h.t + 36e5 } : { start: h.t, end: h.t + 36e5 }; if (!best || cur.end - cur.start > best.end - best.start) best = cur; }
      else cur = null;
    }
    return best;
  };
  const go = run((c) => c === 'GO');
  if (go) return { ...go, code: 'GO' };
  const near = run((c) => c === 'GO' || c === 'CAUTION');
  return near ? { ...near, code: 'CAUTION' } : null;
}

// Wind at 390 ft (120 m) from the forecast's 98 ft (30 m) and 260 ft (80 m) winds, carrying the same rise on up (power law)
export function windAt120(w30, w80) {
  if (!isNum(w80)) return null;
  if (!isNum(w30) || w30 < 1 || w80 < 1) return w80;
  const a = Math.min(0.6, Math.max(0, Math.log(w80 / w30) / Math.log(80 / 30)));
  return w80 * Math.pow(1.5, a);
}

// ---------------------------------------------------------------------------------------------- sun
export function sunElevation(ms, lat, lon) {   // degrees above the horizon (suncalc / NOAA)
  const r = Math.PI / 180, e = r * 23.4397, d = ms / 864e5 - 0.5 + 2440588 - 2451545;
  const M = r * (357.5291 + 0.98560028 * d);
  const L = M + r * (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M)) + r * 102.9372 + Math.PI;
  const dec = Math.asin(Math.sin(e) * Math.sin(L)), ra = Math.atan2(Math.sin(L) * Math.cos(e), Math.cos(L));
  const H = r * (280.16 + 360.9856235 * d) + r * lon - ra;
  return Math.asin(Math.sin(r * lat) * Math.sin(dec) + Math.cos(r * lat) * Math.cos(dec) * Math.cos(H)) / r;
}
// the last and next sunrise and sunset around a moment
export function sunTimes(now, lat, lon) {
  const out = { lastRise: null, lastSet: null, nextRise: null, nextSet: null }, step = 60e3;
  let prev = sunElevation(now - 24 * 36e5, lat, lon) >= -0.833;
  for (let t = now - 24 * 36e5 + step; t <= now + 24 * 36e5; t += step) {
    const up = sunElevation(t, lat, lon) >= -0.833;
    if (up !== prev) { const k = up ? 'Rise' : 'Set'; if (t <= now) out['last' + k] = t; else if (!out['next' + k]) out['next' + k] = t; }
    prev = up;
  }
  return out;
}
// 14 CFR 107.29: civil twilight is the 30 minutes before sunrise and after sunset; it and night both need the light
export function light(ms, lat, lon) {
  if (sunElevation(ms, lat, lon) >= -0.833) return 'day';
  const near = sunElevation(ms - 30 * 60e3, lat, lon) >= -0.833 || sunElevation(ms + 30 * 60e3, lat, lon) >= -0.833;
  return near ? 'twilight' : 'night';
}
