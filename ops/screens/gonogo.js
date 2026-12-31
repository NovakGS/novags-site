// Go/No-Go Flight Conditions. Scoring is in ops/score.js; the readings come from /ops/api/now and /ops/api/hours.
import { api, esc } from '../app.js';
import { compassCard, point, startCompass } from '../compass.js';
import { factors, verdict, bestWindow, sunTimes, light, tafAt, blend, WORD, MAX_AGE, HEIGHT, GO, CAUTIOUS, SPLIT } from '../score.js';

const BASE = { name: 'Cross Plains', lat: 43.114, lon: -89.657 };   // the same spot the website's calendars use
const HOUR = 36e5, MIN = 6e4, AHEAD = 24, STORE = 'novak-ops-place';
const time = (t) => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
const hourName = (t) => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric' });
const day = (t) => { const d = new Date(t).toDateString(); return d === new Date().toDateString() ? 'Today' : d === new Date(Date.now() + 864e5).toDateString() ? 'Tomorrow' : new Date(t).toLocaleDateString('en-US', { weekday: 'long' }); };
const ago = (t) => { const m = Math.max(0, Math.round((Date.now() - t) / MIN)); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 120 ? `1 hr ${m % 60} min ago` : `${Math.round(m / 60)} hr ago`; };
const I = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const ICON = { GO: I('M5 12.5l4.5 4.5L19 7.5'), CAUTION: I('M12 6v7.5M12 17.6v.4'), NOGO: I('M7 7l10 10M17 7L7 17'), SPLIT: I('M6 9.500h12M6 14.500h12M15 5.500l-6 13'), NONE: I('M9.3 9.2a2.8 2.8 0 1 1 4 2.6c-.9.5-1.3 1-1.3 2M12 17.6v.4'),
  pin: I('M12 21s6.5-5.6 6.5-11A6.5 6.5 0 0 0 5.5 10C5.5 15.400 12 21 12 21zM12 12.300a2.300 2.300 0 1 0 0-4.600 2.300 2.300 0 0 0 0 4.600z'), turn: I('M20 5v5h-5M19.500 10A8 8 0 1 0 20 13.500'), down: I('M6 9l6 6 6-6'),
  moon: I('M19 14.500A7.500 7.500 0 0 1 9.500 5 7.500 7.500 0 1 0 19 14.500z'), locate: I('M12 3v3M12 18v3M3 12h3M18 12h3M12 16.500a4.500 4.500 0 1 0 0-9 4.500 4.500 0 0 0 0 9z'), x: I('M7 7l10 10M17 7L7 17') };
const HEIGHTS = [100, 150, 200, 250, 300, 350, 400];   // ft; the pick lasts until the app is closed, then it's 400 again
const CODE = (st) => (st === null ? 'NONE' : st === SPLIT ? 'SPLIT' : st === GO ? 'GO' : st === CAUTIOUS ? 'CAUTION' : 'NOGO');
const LIGHT = { twilight: 'Civil Twilight', night: 'Night' };

export default {
  id: 'go-no-go', title: 'Go/No-Go', icon: I('M4 18a8 8 0 1 1 16 0M12 18l4-6'),
  mount(el) {
    const compass = startCompass(el);
    let place = null, now = null, hours = [], sel = 0, busy = false, problem = '', loaded = 0, turn = 0, places = null, loadingHours = false, height = HEIGHT;
    try { place = JSON.parse(localStorage.getItem(STORE)); } catch {}
    if (!place || (!place.gps && !Number.isFinite(place.lat))) place = BASE;

    // ------------------------------------------------------------------ readings
    // "Right now" readings, with anything that has since become too old taken out
    function current() {
      const c = { ...now.cond }, s = now.station, bad = { ...now.errors }, old = s && Date.now() - s.obs > MAX_AGE.station * MIN;
      if (old) { Object.assign(c, { wind: null, gust: null, windText: '', vis: null, ceil: null, scat: null, temp: null, wx: '' }); bad.station = `${s.id}’s report is ${ago(s.obs).replace(' ago', '')} old`; }
      const run = now.run && Number(now.run.split('/')[1]);
      if (run && Date.now() - run > MAX_AGE.model * MIN) { Object.assign(c, { w80: null, w120: null, precip: null }); bad.model = 'the forecast is more than 8 hours old'; }
      const st = s ? `${s.id}, ${ago(s.obs)}` : '', f = run ? `Forecast made ${hourName(run)}` : '';
      c.src = { ceil: st, vis: st, surface: st, temp: st, w80: f, w120: f && 'Worked out from the 98 and 260 ft winds', precip: f && 'Highest chance in the next 3 hours', kp: now.kpKind ? `NOAA, ${now.kpKind}` : '' };
      const list = factors(c, height);
      let v = verdict(list);
      const stale = Date.now() - now.at > MAX_AGE.screen * MIN;
      if (stale) v = { ...v, code: 'NONE', stale: true };
      return { t: Date.now(), list, v, bad, light: light(Date.now(), now.lat, now.lon) };
    }
    const kpAt = (t) => (now.kp || []).find((x) => t >= x.t && t < x.t + 3 * HOUR);
    const DIR = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    function ahead(h) {
      const k = kpAt(h.t), dir = Number.isFinite(h.dir) && h.gust >= 3 ? ` from the ${DIR[Math.round(h.dir / 45) % 8]}` : '';
      const m = blend(h, now.taf && tafAt(now.taf.parts, h.t), now.taf && now.taf.id, k, height);
      const c = { ...h, ...m, wind: null, windText: Number.isFinite(h.gust) ? `${Math.round(h.gust)} kt gust${dir}` : '', visPlus: m.vis >= 10, kp: k ? k.kp : null, wx: '',
        src: { w120: 'Worked out from the 98 and 260 ft winds', precip: 'Chance during this hour', kp: k ? `NOAA, ${k.kind}` : '' } };
      const list = factors(c, height);
      return { t: h.t, list, v: verdict(list), bad: {}, light: light(h.t, now.lat, now.lon) };
    }

    async function load(freshly) {
      const mine = ++turn; busy = true; problem = ''; sel = 0; draw();
      try {
        if (place.gps) {
          const p = await new Promise((ok, no) => navigator.geolocation ? navigator.geolocation.getCurrentPosition(ok, no, { enableHighAccuracy: false, timeout: 15000, maximumAge: 5 * MIN }) : no())
            .catch((e) => { throw new Error(e && e.code === 1 ? 'Location is turned off for this app. Turn it on in your phone or browser settings, or pick a place.' : 'Your location didn’t come through. Try again, or pick a place.'); });
          place = { ...place, lat: p.coords.latitude, lon: p.coords.longitude };
        }
        const at = `lat=${place.lat.toFixed(3)}&lon=${place.lon.toFixed(3)}`, got = await api(`now?${at}${freshly ? '&fresh=1' : ''}`);
        if (mine !== turn) return;
        now = got; loaded = Date.now(); hours = hours.filter((h) => h.t > Date.now()); busy = false; loadingHours = !!now.run && !hours.length; draw();
        if (!now.run) { hours = []; return draw(); }
        const first = Math.floor(Date.now() / HOUR) * HOUR + HOUR, starts = Array.from({ length: AHEAD }, (x, i) => first + i * HOUR);
        const part = (t) => api(`hours?${at}&run=${encodeURIComponent(now.run)}&t=${t}&n=1`);
        const each = await Promise.all(starts.map((t) => part(t).catch(() => part(t)).then((r) => r.hours).catch(() => [{ t, gust: null, vis: null, ceil: null, temp: null, precip: null, w80: null, w120: null, sky: null, cover: null }])));
        if (mine !== turn) return;
        hours = each.flat(); loadingHours = false; draw();
      } catch (e) { if (mine === turn) { busy = false; loadingHours = false; problem = e.message; draw(); } }
    }

    // ------------------------------------------------------------------ drawing
    // precipitation can be a caution because it's falling at the station, whatever the forecast chance is
    const reason = (f) => (f.key === 'precip' && f.note ? `<li><b>${esc(f.label)}</b> ${esc(f.note)}</li>`
      : `<li><b>${esc(f.label)}</b> ${esc(f.val)}<span>${esc(f.limit)}</span>${f.st === CAUTIOUS && (f.key === 'ceil' || f.key === 'vis') && f.note ? `<small>${esc(f.note)}</small>` : ''}</li>`);
    function why(x) {
      const { v, bad } = x, out = [];
      if (v.stale) return `<p>This check is from ${time(now.at)}. Refresh for a verdict.</p>`;
      if (v.code === 'GO') out.push('<p>Every reading is inside your limits.</p>');
      if (v.no.length) out.push(`<ul>${v.no.map(reason).join('')}</ul>`);
      else if (v.code === 'SPLIT') out.push(`<p>The forecasts disagree. Check again closer to the time:</p><ul>${v.split.map((f) => `<li><b>${esc(f.label)}</b> ${esc(f.note)}</li>`).join('')}</ul>`);
      else if (v.code === 'CAUTION') out.push(`<p>Close to a limit:</p><ul>${v.near.map(reason).join('')}</ul>`);
      if (v.missing.length) {
        const causes = [...new Set(Object.entries(bad).filter(([k]) => k !== 'taf').map(([, m]) => m))];
        out.push(`<p class="miss"><b>Missing:</b> ${v.missing.map((f) => esc(f.label)).join(', ')}.${causes.length ? ` ${esc(causes.map((c) => c[0].toUpperCase() + c.slice(1)).join('. '))}.` : ''}</p>`);
      }
      return out.join('');
    }
    const factor = (f) => `<li class="f ${CODE(f.st)}"><i class="mark">${ICON[CODE(f.st)]}</i><div class="f-name"><b>${esc(f.label)}</b><small>${esc([f.note, f.st === SPLIT ? '' : f.src].filter(Boolean).join('. '))}</small></div>
      <div class="f-val"><b>${esc(f.val)}</b><small>${esc(f.limit)}</small></div><div class="bar" aria-hidden="true"><s style="width:${f.st === null ? 0 : Math.min(100, f.use * 80)}%"></s></div></li>`;
    function strip(all) {
      const cells = all.map((x, i) => `${i > 1 && new Date(x.t).getHours() === 0 ? `<span class="day">${day(x.t)}</span>` : ''}<button type="button" class="cell ${x.v.code}${x.light !== 'day' ? ' dark' : ''}" data-i="${i}" aria-pressed="${i === sel}" aria-label="${i ? `${day(x.t)} ${hourName(x.t)}` : 'Now'}: ${WORD[x.v.code]}${x.light !== 'day' ? `, ${LIGHT[x.light]}` : ''}">
        <span>${i ? hourName(x.t).replace(' ', '<br>') : 'Now'}</span><i>${ICON[x.v.code]}</i><em>${x.light !== 'day' ? ICON.moon : ''}</em></button>`);
      if (loadingHours) cells.push(...Array.from({ length: 12 }, () => '<div class="cell wait"><span>&nbsp;<br>&nbsp;</span><i></i><em></em></div>'));
      return cells.join('');
    }
    function windowLine(list) {
      if (loadingHours) return 'Loading the hourly forecast.';
      if (!list.length) return 'The hourly forecast didn’t load.';
      const w = bestWindow(list.map((x) => ({ t: x.t, code: x.v.code })));
      if (!w) return 'No hours inside your limits in the next 24.';
      const at = (t) => hourName(t).replace(' ', '\u00a0'), whole = w.end - w.start >= AHEAD * HOUR;
      const span = whole ? 'all 24 hours' : day(w.end) === day(w.start) ? `${at(w.start)} to ${at(w.end)} ${day(w.start).toLowerCase()}` : `${at(w.start)} ${day(w.start).toLowerCase()} to ${at(w.end)} ${day(w.end).toLowerCase()}`;
      return w.code === 'GO' ? `Best window: <b>${span}</b>` : `No clear Go hours. Best with caution: <b>${span}</b>`;
    }
    function lightCard(x) {
      const s = sunTimes(x.t, now.lat, now.lon), ev = x.light === 'day' ? [['Sunrise', s.lastRise], ['Sunset', s.nextSet]] : [['Sunset', s.lastSet], ['Sunrise', s.nextRise]];
      const morning = x.light === 'twilight' && s.nextRise && s.nextRise - x.t <= 30 * MIN;
      const row = (k, t) => `<div><dt>${k}</dt><dd>${t ? time(t) : 'None'}</dd></div>`;
      const say = x.light === 'day' ? `Anti-collision light on from sunset. Civil twilight ends at ${s.nextSet ? time(s.nextSet + 30 * MIN) : 'a later hour'}.`
        : `${LIGHT[x.light]}${morning ? ', before sunrise' : ''}. Keep the anti-collision light on, visible for 3 statute miles (14 CFR 107.29). Darkness doesn’t change the verdict.`;
      return `<section class="card daylight"><h2>Daylight</h2><dl class="sun">${ev.map(([k, t]) => row(k, t)).join('')}</dl><p>${say}</p></section>`;
    }
    const tafLines = (raw) => esc(raw).replace(/ (FM\d{6}|TEMPO|BECMG|PROB\d\d)/g, '\n  $1');
    function reports() {
      const s = now.station, t = now.taf;
      return `<section class="card"><h2>Station Reports</h2>
        ${s ? `<h3>${esc(s.id)} METAR<span>${esc(s.name)}, ${s.mi} mi away, ${time(s.obs)}</span></h3><p>${esc(s.plain)}</p><pre>${esc(s.raw)}</pre>${now.skipped ? `<p class="hint">${esc(now.skipped.id)} is closer (${now.skipped.mi} mi), but its last report was old or incomplete.</p>` : ''}` : `<p class="miss">No usable station report: ${esc(now.errors.station || 'none came back')}.</p>`}
        ${t ? `<h3>${esc(t.id)} TAF<span>Airport forecast, ${t.mi} mi away${t.issued ? `, issued ${time(t.issued)}` : ''}</span></h3><pre>${tafLines(t.raw)}</pre>` : '<p class="miss">No airport forecast came back.</p>'}</section>`;
    }
    // the wind for the hour in view: the station's report now, or the forecast's strongest gust later
    function wind(x) {
      if (!sel) {
        const s = now.station;
        if (!s || x.bad.station || s.wind === null) return { dir: null, main: 'No Wind Report', sub: '', src: 'No usable station report right now.' };
        const src = `${s.id}, ${s.mi} mi away, ${ago(s.obs)}`, gust = s.gust ? `Gusts ${s.gust} kt` : '';
        if (!s.wind && !s.gust) return { dir: null, main: 'Calm', sub: '', src };
        return { dir: s.dir, main: `${s.wind} kt`, sub: [s.dir === null ? 'Direction shifting' : `From the ${point(s.dir)} (${s.dir}°)`, gust].filter(Boolean).join('. '), src };
      }
      const h = hours[sel - 1];
      if (!Number.isFinite(h.gust)) return { dir: null, main: 'No Forecast', sub: '', src: 'The wind forecast didn’t load for this hour.' };
      const dir = Number.isFinite(h.dir) && h.gust >= 3 ? Math.round(h.dir / 10) * 10 % 360 : null;
      return { dir, main: `${Math.round(h.gust)} kt Gusts`, sub: dir === null ? '' : `From the ${point(dir)} (${dir}°)`, src: `Forecast for ${hourName(h.t)}, near the ground` };
    }
    function draw() {
      const head = `<div class="bar-top"><h1>Go/No-Go</h1><label class="height"><span>Flight Height</span><select id="height">${HEIGHTS.map((h) => `<option value="${h}"${h === height ? ' selected' : ''}>${h} ft</option>`).join('')}</select></label><button type="button" class="place" id="place">${ICON.pin}<span>${esc(place.gps ? 'My Location' : place.name)}</span>${ICON.down}</button>
        <button type="button" class="icon${busy ? ' spin' : ''}" id="again" aria-label="Refresh"${busy ? ' disabled' : ''}>${ICON.turn}</button></div>`;
      const note = problem ? `<p class="alert" role="alert">${esc(problem)}</p>` : '';
      if (!now) { el.innerHTML = `${head}${note}${busy ? '<section class="verdict wait" aria-busy="true"><p class="when">Checking conditions</p><h2>&nbsp;</h2></section>' : ''}`; return wire(); }
      const all = [current(), ...hours.map(ahead)]; if (sel >= all.length) sel = 0;
      const x = all[sel], keep = el.querySelector('.strip') ? el.querySelector('.strip').scrollLeft : 0;
      el.innerHTML = `${head}${note}<div class="cols">
        <section class="verdict ${x.v.code}" aria-live="polite"><p class="when">${sel ? `Forecast for ${day(x.t)}, ${hourName(x.t)}` : `Right Now<span>Checked ${time(now.at)}</span>`}</p>
          <h2>${ICON[x.v.code]}${WORD[x.v.code]}</h2><div class="why">${why(x)}</div>
          ${x.light !== 'day' ? `<p class="night">${ICON.moon}${LIGHT[x.light]}: anti-collision light on</p>` : ''}</section>
        <section class="card hours"><h2>Next 24 Hours</h2><p>${windowLine(all.slice(1))}</p><div class="strip">${strip(all)}</div></section>
        ${compassCard(wind(x), sel ? `Wind, ${hourName(x.t)}` : 'Wind Now')}
        <section class="card readings"><h2>${sel ? `Forecast Readings, ${hourName(x.t)}` : 'Readings Now'}</h2><ul class="factors">${x.list.map(factor).join('')}</ul></section>
        <div class="side">${lightCard(x)}${reports()}
        <section class="card"><h2>What This Covers</h2><p><b>Weather only.</b> It doesn’t check airspace, TFRs, or LAANC.</p>
          <p>The lowest ceiling is your flight height plus 500 ft (14 CFR 107.51). Ceiling and visibility are measured at the airport, so the 3 miles of visibility and the 2,000 ft to the side of any cloud are yours to judge where you fly.</p>
          <p class="hint">Station reports and airport forecast: Aviation Weather Center. Hourly forecast and winds aloft: NOAA National Blend of Models${now.run ? `, made ${hourName(Number(now.run.split('/')[1]))}` : ''}. Kp: NOAA Space Weather Prediction Center.</p></section></div></div>`;
      const s = el.querySelector('.strip'); s.scrollLeft = keep;
      compass.paint();
      wire();
    }
    function wire() {
      el.querySelector('#again').onclick = () => load(true);
      el.querySelector('#place').onclick = openPlaces;
      el.querySelector('#height').onchange = (e) => { height = Number(e.target.value); draw(); el.querySelector('#height').focus({ preventScroll: true }); };
      el.querySelectorAll('.cell[data-i]').forEach((b) => { b.onclick = () => { sel = Number(b.dataset.i); draw(); const c = el.querySelector(`.cell[data-i="${sel}"]`); if (c) c.focus({ preventScroll: true }); }; });
    }

    // ------------------------------------------------------------------ choosing a place
    const dlg = document.createElement('dialog'); dlg.className = 'sheet'; dlg.setAttribute('aria-label', 'Choose a Place'); document.body.append(dlg);
    let found = null, say = '';
    const pick = (p) => { place = p; now = null; hours = []; try { localStorage.setItem(STORE, JSON.stringify(p.gps ? { gps: true } : p)); } catch {} dlg.close(); load(); };
    function drawPlaces() {
      const q = dlg.querySelector('#find') ? dlg.querySelector('#find').value : '';
      dlg.innerHTML = `<div class="sheet-head"><h2>Choose a Place</h2><button type="button" class="icon" data-close aria-label="Close">${ICON.x}</button></div>
        <button type="button" class="row" data-gps>${ICON.locate}My Location</button><button type="button" class="row" data-base>${ICON.pin}Cross Plains</button>
        ${(places || []).map((p, i) => `<div class="saved"><button type="button" class="row" data-saved="${i}">${ICON.pin}${esc(p.name)}</button><button type="button" class="icon" data-remove="${i}" aria-label="Remove ${esc(p.name)}">${ICON.x}</button></div>`).join('')}
        <form id="find-form"><label for="find">Address, Town, or Coordinates</label><div class="line"><input id="find" value="${esc(q)}" autocomplete="off" enterkeyhint="search"><button type="submit">Find</button></div></form>
        ${say ? `<p class="hint" role="status">${esc(say)}</p>` : ''}
        ${found ? `<div class="found"><p>${esc(found.name)}</p><div class="line"><button type="button" data-use>Check Here</button><button type="button" class="line-btn" data-save>Save</button></div></div>` : ''}`;
      const on = (s, f) => dlg.querySelectorAll(s).forEach((b) => { b.onclick = () => f(b); });
      on('[data-gps]', () => pick({ gps: true })); on('[data-base]', () => pick(BASE));
      on('[data-saved]', (b) => { const p = places[b.dataset.saved]; pick({ name: p.name, lat: p.lat, lon: p.lon }); });
      on('[data-remove]', async (b) => { const p = places[b.dataset.remove]; if (!confirm(`Remove ${p.name}?`)) return; try { await api(`places?id=${p.id}`, { method: 'DELETE' }); places = places.filter((x) => x !== p); say = ''; } catch (e) { say = e.message; } drawPlaces(); });
      on('[data-use]', () => pick(found));
      on('[data-save]', async () => { const name = window.prompt('Name this place', found.name.split(',')[0]); if (!name) return; try { const r = await api('places', { method: 'POST', body: JSON.stringify({ ...found, name }) }); places = [...(places || []), r.place].sort((a, b) => a.name.localeCompare(b.name)); found = null; say = `Saved ${r.place.name}.`; } catch (e) { say = e.message; } drawPlaces(); });
      dlg.querySelector('#find-form').onsubmit = async (e) => {
        e.preventDefault(); say = 'Looking.'; found = null; const t = dlg.querySelector('#find').value; drawPlaces();
        try { found = (await api(`find?q=${encodeURIComponent(t)}`)).place; say = ''; } catch (x) { say = x.message; } drawPlaces();
      };
    }
    async function openPlaces() {
      found = null; say = ''; drawPlaces(); dlg.showModal();
      if (!places) try { places = (await api('places')).places; drawPlaces(); } catch (e) { say = `Your saved places didn’t load. ${e.message}`; drawPlaces(); }
    }

    // ------------------------------------------------------------------ staying current
    // redraw each minute so ages and verdicts are true; check again every 10 minutes while open, and on coming back to it
    const tick = setInterval(() => { if (document.hidden || busy || dlg.open) return; if (now && Date.now() - loaded > 10 * MIN && !sel) load(); else if (now) draw(); }, MIN);
    const back = () => { if (!document.hidden && !busy && (!now || Date.now() - loaded > 4 * MIN)) load(); };
    document.addEventListener('visibilitychange', back); addEventListener('online', back);
    load();
    return () => { turn++; compass.stop(); clearInterval(tick); document.removeEventListener('visibilitychange', back); removeEventListener('online', back); dlg.remove(); };
  },
};
