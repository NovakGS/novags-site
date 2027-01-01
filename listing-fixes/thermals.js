/* Novak Geospatial Solutions™ listing section: Thermals & Hunting Conditions (v1.2, Dec 30 2026: a drop-down card on the map; also draws the 3D map's arrows)
   Needs SunCalc (listing-fixes/vendor/suncalc-1.9.0.js) loaded first.
   Use: NovakThermals.mount(el, { data: <thermals.json object or URL>, conditionsUrl: '/api/conditions' })
   or pass { conditions: <object> } to show a fixed reading (previews).
   The arrows are LIKELY air movement from terrain and the sun on calm, clear days. Not a prediction. */
(function () {
  const TZ = 'America/Chicago';
  const DIRS = ['N','NNE','NE','ENE','E','ESE','SE','SSE','S','SSW','SW','WSW','W','WNW','NW','NNW'];
  const dirName = d => d == null ? 'Variable' : DIRS[Math.round(((d % 360) + 360) % 360 / 22.5) % 16];
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmtT = d => d ? d.toLocaleTimeString('en-US', { timeZone: TZ, hour: 'numeric', minute: '2-digit' }) : 'none';
  const fmtDay = d => d.toLocaleDateString('en-US', { timeZone: TZ, weekday: 'short' }) + ' ' + d.toLocaleDateString('en-US', { timeZone: TZ, day: 'numeric' });
  const rad = Math.PI / 180;

  // midnight (local) for the day that contains date d
  function localMidnight(d) {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: TZ, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', hour12: false })
      .formatToParts(d).map(x => [x.type, x.value]));
    const asUTC = Date.UTC(+p.year, +p.month - 1, +p.day, (+p.hour) % 24, +p.minute);
    const off = asUTC - Math.floor(d.getTime() / 60000) * 60000;
    return new Date(Date.UTC(+p.year, +p.month - 1, +p.day) - off);
  }
  function sunAt(date, lat, lon) {
    const p = SunCalc.getPosition(date, lat, lon);
    return { az: (p.azimuth / rad + 180) % 360, alt: p.altitude / rad };
  }
  function horizonAt(h, az) { // h: 16 horizon angles starting north, clockwise
    const f = az / 22.5, i = Math.floor(f) % 16, j = (i + 1) % 16, t = f - Math.floor(f);
    return h[i] * (1 - t) + h[j] * t;
  }
  function illum(aspect, slope, horizon, sun) {
    if (sun.alt <= 0 || sun.alt <= horizonAt(horizon, sun.az)) return 0;
    const s = slope * rad, al = sun.alt * rad;
    return Math.max(0, Math.sin(al) * Math.cos(s) + Math.cos(al) * Math.sin(s) * Math.cos((sun.az - aspect) * rad));
  }
  function times(day, lat, lon) {
    const t = SunCalc.getTimes(new Date(localMidnight(day).getTime() + 12 * 3600e3), lat, lon);
    return {
      morning: new Date(t.sunrise.getTime() + 60 * 60e3),
      midday: t.solarNoon,
      evening: new Date(t.sunset.getTime() - 30 * 60e3),
      sunrise: t.sunrise, sunset: t.sunset
    };
  }
  function moonDay(day, lat, lon) {
    const m0 = localMidnight(day).getTime(); let hi = null, lo = null, prev = [];
    for (let k = 0; k <= 24 * 12; k++) {
      const d = new Date(m0 + k * 5 * 60e3), a = SunCalc.getMoonPosition(d, lat, lon).altitude;
      prev.push([d, a]);
    }
    for (let k = 1; k < prev.length - 1; k++) {
      const [d, a] = prev[k];
      if (a > prev[k - 1][1] && a >= prev[k + 1][1]) hi = d;
      if (a < prev[k - 1][1] && a <= prev[k + 1][1]) lo = d;
    }
    const il = SunCalc.getMoonIllumination(new Date(m0 + 12 * 3600e3)), ph = il.phase, fr = Math.round(il.fraction * 100);
    const name = ph < .03 || ph > .97 ? 'New' : ph < .22 ? 'Waxing crescent' : ph < .28 ? 'First quarter' : ph < .47 ? 'Waxing gibbous'
      : ph < .53 ? 'Full' : ph < .72 ? 'Waning gibbous' : ph < .78 ? 'Last quarter' : 'Waning crescent';
    return { name, fr, over: hi, under: lo };
  }
  function windState(mph) {
    if (mph == null) return null;
    if (mph < 5) return { cls: 'calm', head: 'Thermals likely rule', text: 'Light wind. Expect air to follow the arrows on the map.' };
    if (mph <= 15) return { cls: '', head: 'Mixed: wind and thermals both at work', text: 'Trust the wind on high, open ground; thermals may still hold in sheltered draws.' };
    return { cls: 'strong', head: 'Wind likely overrides thermals', text: 'Strong wind usually sets scent direction today; the arrows matter less.' };
  }
  const arrowSvg = deg => `<svg viewBox="-16 -16 32 32" aria-hidden="true"><g transform="rotate(${deg})"><path d="M0 13V-9M-7-2L0-12 7-2" fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></g></svg>`;

  function mount(el, opt) {
    const st = { mode: 'morning', data: null, cond: null, t0: performance.now() };
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.classList.add('nv-th');
    // a drop-down card on the map (Gregg, Dec 30, 2026); the LIVE tag shows only while a current reading is loaded
    const sec = (id, name, body) => `<details class="th-sec ${id}"><summary>${name}</summary><div class="th-in">${body}</div></details>`;
    el.innerHTML = `
      <button type="button" class="th-head" aria-expanded="false"><span class="th-ti">Thermals &amp; Hunting Conditions</span><span class="th-live" hidden>LIVE</span><svg class="th-ch" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 6l5 5 5-5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
      <div class="th-body" hidden>` +
      sec('th-air', 'Likely Air Movement', `<div class="th-tabs" role="group" aria-label="Time of day">
        <button type="button" data-m="morning">Morning</button><button type="button" data-m="midday">Midday</button><button type="button" data-m="evening">Evening</button>
        <span class="th-when"></span></div><div><div class="th-map"><canvas aria-label="Map of likely air movement on the property"></canvas><div class="th-wchip" hidden></div></div>
          <p class="th-line"></p>
          <ul class="th-legend">
            <li><svg width="26" height="12" viewBox="0 0 26 12" aria-hidden="true"><path d="M2 6h18M15 1l7 5-7 5" fill="none" stroke="#7fc8ff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg> Cool air, downhill</li>
            <li><svg width="26" height="12" viewBox="0 0 26 12" aria-hidden="true"><path d="M2 6h18M15 1l7 5-7 5" fill="none" stroke="#f2994a" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg> Warm air, uphill</li>
            <li><i style="background:#3d8bff"></i>Likely cold-air pooling</li>
            <li><i style="background:#ffb347"></i>Slopes the sun is warming</li>
            <li><i style="border-top:3px dashed #f2994a;height:0;border-radius:0"></i>Property boundary</li></ul><p class="th-note">Modeled from terrain and sun, not measured.</p></div>`) +
      sec('th-now', 'At the Property Now', `<div class="th-wind"><p class="th-note th-src">Loading the current wind…</p></div>`) +
      sec('th-cond', 'Hunting Conditions', `<p class="th-sub">Today and the next 3 days at this property</p><div class="th-tbl"></div>`) +
      sec('th-how', 'How This Works', `<p class="th-sub">The arrows come from this property's lidar terrain and where the sun sits at each time of day. On calm, clear days, cool air slides down draws and settles in low spots in the morning and evening, and sun-warmed slopes pull air uphill midday. The live wind tells you how much of that holds right now. Clouds, rain and strong wind change it, so treat it as likely, not certain.</p>
            <p class="th-sub" style="margin-top:10px">Tap Morning, Midday or Evening to see how the likely air movement shifts through the day. The wind arrow on the map always shows the current wind at this property.</p>`) + `</div>`;
    const head = el.querySelector('.th-head'), body = el.querySelector('.th-body');
    const open = v => { body.hidden = !v; el.classList.toggle('open', v); head.setAttribute('aria-expanded', v); };
    head.addEventListener('click', () => open(body.hidden));
    const heard = [];
    const cv = el.querySelector('canvas'), ctx = cv.getContext('2d'), img = new Image();
    el.querySelectorAll('.th-tabs button').forEach(b => b.addEventListener('click', () => { st.mode = b.dataset.m; ui(); }));

    function ui() {
      el.querySelectorAll('.th-tabs button').forEach(b => b.setAttribute('aria-pressed', b.dataset.m === st.mode));
      if (!st.data) return;
      const d = st.data, T = times(new Date(), d.lat, d.lon), when = T[st.mode];
      st.sun = sunAt(when, d.lat, d.lon);
      el.querySelector('.th-when').textContent = `Today at ${fmtT(when)}`;
      const lines = { morning: 'Cool air is likely still sliding downhill; slopes the sun reaches first turn uphill first.',
        midday: 'Sun-warmed slopes likely pull air uphill, strongest on ground facing the sun.',
        evening: 'Shaded slopes cool first; air likely drains down the draws and settles in low spots.' };
      el.querySelector('.th-line').textContent = lines[st.mode];
      // per-point sun strength for this time
      // a slope counts as sun-warmed when it gets at least 1.25x the sun a flat field gets (and at least 0.2)
      st.flat = Math.max(0, Math.sin(st.sun.alt * rad)); st.lim = Math.max(0.2, 1.25 * st.flat);
      st.sh = d.shade.map(c => illum(c[2], c[3], c.slice(4), st.sun));
      st.ar = d.arrows.map(a => illum(a[2], a[3], a.slice(4), st.sun));
      if (still) draw(0);
      heard.forEach(f => f(st.mode));
    }
    function size() {
      const d = st.data; if (!d) return;
      const w = cv.parentElement.clientWidth, dpr = Math.min(2, devicePixelRatio || 1);
      cv.width = Math.round(w * dpr); cv.height = Math.round(w * d.h / d.w * dpr);
      if (still) draw(0);
    }
    // one slope arrow at this time of day: [direction, warm air?, strength]. The 3D map draws its arrows from this too.
    function way(m, i) {
      const v = st.ar[i], dir = st.data.arrows[i][2];
      if (m === 'midday') return [dir + 180, true, .3 + .7 * Math.min(1, v / (1.5 * st.flat || 1))];
      if (m === 'morning' && v >= st.lim) return [dir + 180, true, .85];
      return [dir, false, m === 'evening' ? (v === 0 ? .95 : .55) : .85];
    }
    // the likely air movement at one moment, in grid cells. part: 'still' (sunny slopes and pooling), 'move' (draws and arrows) or both. The 3D map uses it too (thermals-3d.js).
    function paint(ctx, m, ms, strong, part) {
      const d = st.data;
      ctx.globalAlpha = strong ? 0.4 : 1;
      if (part !== 'move') {
      // sun-warmed slopes
      if (m !== 'evening') {
        const lim = st.lim, s = d.shade_step;
        ctx.fillStyle = '#ffb347';
        d.shade.forEach((c, i) => { const v = st.sh[i]; if (v >= lim) { ctx.globalAlpha = (strong ? .4 : 1) * Math.min(.38, .14 + (v - lim) * 1.5); ctx.fillRect(c[0] - s / 2, c[1] - s / 2, s, s); } });
        ctx.globalAlpha = strong ? 0.4 : 1;
      }
      // cold-air pooling
      if (m !== 'midday') {
        ctx.fillStyle = 'rgba(61,139,255,.55)'; ctx.strokeStyle = '#3d8bff'; ctx.lineWidth = 1;
        d.pools.forEach(p => { ctx.beginPath(); p.forEach((q, i) => i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])); ctx.closePath(); ctx.fill(); ctx.stroke(); });
      }
      }
      if (part !== 'still') {
      // draws: moving dashes, downhill in morning/evening, uphill midday
      const up = m === 'midday', col = up ? '#f2994a' : '#7fc8ff';
      ctx.strokeStyle = col; ctx.lineWidth = 2.2; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.setLineDash([7, 6]); ctx.lineDashOffset = (up ? 1 : -1) * ms / 90;
      d.lines.forEach(l => { ctx.beginPath(); l.forEach((q, i) => i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])); ctx.stroke(); });
      ctx.setLineDash([]);
      // slope arrows drifting in the likely direction
      d.arrows.forEach((a, i) => {
        const [dir, warm, al] = way(m, i), c2 = warm ? '#f2994a' : '#7fc8ff';
        const ph = still ? .5 : ((ms / 2600 + (i * .618) % 1) % 1), L = 7, off = (ph - .5) * L;
        const ex = Math.sin(dir * rad), ey = -Math.cos(dir * rad), cx = a[0] + ex * off, cy = a[1] + ey * off;
        ctx.globalAlpha = (strong ? .4 : 1) * al * (still ? 1 : Math.sin(ph * Math.PI));
        ctx.strokeStyle = ctx.fillStyle = c2; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(cx - ex * 3.5, cy - ey * 3.5); ctx.lineTo(cx + ex * 2, cy + ey * 2); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(cx + ex * 4.5, cy + ey * 4.5);
        ctx.lineTo(cx + ex * 1 - ey * 2.4, cy + ey * 1 + ex * 2.4); ctx.lineTo(cx + ex * 1 + ey * 2.4, cy + ey * 1 - ex * 2.4); ctx.fill();
      });
      ctx.globalAlpha = 1;
      }
    }
    function draw(ms) {
      const d = st.data; if (!d || !img.complete || !st.sh) return;
      const k = cv.width / d.w, m = st.mode, strong = st.cond && st.cond.now && st.cond.now.speed_mph > 15;
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height);
      ctx.drawImage(img, 0, 0, cv.width, cv.height);
      ctx.setTransform(k, 0, 0, k, 0, 0);
      paint(ctx, m, ms, strong);
      // dim everything outside the property so the eye stays on it
      ctx.fillStyle = 'rgba(11,15,20,.45)'; ctx.beginPath(); ctx.rect(0, 0, d.w, d.h);
      d.boundary.forEach((q, i) => i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])); ctx.closePath(); ctx.fill('evenodd');
      // boundary
      ctx.strokeStyle = '#f2994a'; ctx.lineWidth = 2.6; ctx.setLineDash([9, 5]);
      ctx.beginPath(); d.boundary.forEach((q, i) => i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])); ctx.closePath(); ctx.stroke(); ctx.setLineDash([]);
      // north arrow + 200 ft scale
      ctx.setTransform(1, 0, 0, 1, 0, 0); const dpr = cv.width / cv.clientWidth;
      ctx.fillStyle = '#fff'; ctx.font = `700 ${13 * dpr}px Inter,sans-serif`; ctx.textAlign = 'center'; ctx.fillText('N', cv.width - 18 * dpr, 24 * dpr);
      const sb = 200 / d.cell_ft * k, x1 = cv.width - 14 * dpr, y = cv.height - 14 * dpr;
      ctx.fillRect(x1 - sb, y, sb, 3 * dpr); ctx.font = `${11 * dpr}px Inter,sans-serif`; ctx.fillText('200 ft', x1 - sb / 2, y - 5 * dpr);
    }
    // takes up at most a fifth of the time, so the page stays quick on a slow computer: every screen refresh where a picture is fast to draw, fewer where it isn't
    let next = 0;
    function loop(ms) { if (cv.clientWidth && ms >= next) { const a = performance.now(); draw(ms); next = ms + 4 * (performance.now() - a); } requestAnimationFrame(loop); }

    function wind() {
      live();
      const c = st.cond, box = el.querySelector('.th-wind'), chip = el.querySelector('.th-wchip');
      if (!c || !c.now || c.now.speed_mph == null) { box.querySelector('.th-src').textContent = 'The current wind is not available right now.'; chip.hidden = true; return; }
      const n = c.now, ws = windState(n.speed_mph);
      box.innerHTML = `
        <p class="th-note">${esc(c.source || 'National Weather Service')}, for this property's location${c.updated ? ', updated ' + esc(fmtT(new Date(c.updated))) : ''}</p>
        <p class="th-big">${esc(dirName(n.dir_deg))}&nbsp; ${Math.round(n.speed_mph)} mph</p>
        <p class="th-sub">${n.gust_mph ? 'Gusts ' + Math.round(n.gust_mph) + ' mph · ' : ''}${n.temp_f != null ? Math.round(n.temp_f) + '°F' : ''}${n.sky ? ' · ' + esc(n.sky) : ''}</p>
        <div class="th-state ${ws.cls}"><b>${ws.head}</b><br><span class="th-sub" style="color:inherit">${ws.text}</span></div>
        <ul class="th-tiers"><li>Under 5 mph: thermals likely rule.</li><li>5 to 15 mph: mixed.</li><li>Over 15 mph: wind likely overrides thermals.</li></ul>
        `;
      chip.hidden = false;
      chip.innerHTML = `${n.dir_deg == null ? '' : arrowSvg((n.dir_deg + 180) % 360)}<span><span class="th-sub" style="font-size:12px">Wind now</span><b>${esc(dirName(n.dir_deg))} ${Math.round(n.speed_mph)} mph</b></span>`;
    }
    function table() {
      const d = st.data, c = st.cond || {}, rows = [], today = localMidnight(new Date());
      for (let i = 0; i < 4; i++) {
        const day = new Date(today.getTime() + (i * 24 + 12) * 3600e3), key = day.toLocaleDateString('en-CA', { timeZone: TZ });
        const w = (c.days || []).find(x => x.date === key) || {}, T = times(day, d.lat, d.lon), mo = moonDay(day, d.lat, d.lon);
        const pr = w.pressure_trend, prTxt = pr === 'rising' ? '<span class="up">↑ Rising</span>' : pr === 'falling' ? '<span class="down">↓ Falling</span>' : pr === 'steady' ? '→ Steady' : '–';
        rows.push(`<tr><td data-l="Day">${esc(fmtDay(day))}</td>
          <td data-l="Wind">${w.wind_mph != null ? esc(dirName(w.wind_dir_deg)) + ' ' + Math.round(w.wind_mph) : '–'}</td>
          <td data-l="High / Low">${w.hi_f != null ? Math.round(w.hi_f) + '° / ' + Math.round(w.lo_f) + '°' : '–'}</td>
          <td data-l="Pressure">${prTxt}</td>
          <td data-l="Moon">${esc(mo.name)} ${mo.fr}%<br><span class="th-sub" style="font-size:13px">Overhead ${mo.over ? esc(fmtT(mo.over)) : 'none today'} · Underfoot ${mo.under ? esc(fmtT(mo.under)) : 'none today'}</span></td>
          <td data-l="Sunrise / Sunset">${esc(fmtT(T.sunrise))} / ${esc(fmtT(T.sunset))}</td>
          <td data-l="Legal Light">${esc(fmtT(new Date(T.sunrise - 30 * 60e3)))} to ${esc(fmtT(new Date(T.sunset.getTime() + 20 * 60e3)))}</td></tr>`);
      }
      el.querySelector('.th-tbl').innerHTML = `<table><thead><tr><th>Day</th><th>Wind</th><th>High / Low</th><th>Pressure</th><th>Moon</th><th>Sunrise / Sunset</th><th>Legal Light</th></tr></thead><tbody>${rows.join('')}</tbody></table>
        ${c.front ? `<div class="th-front">${esc(c.front)}</div>` : ''}
        <p class="th-note">Moon times are a factor hunters watch, not a prediction; research on moon effects is mixed. Legal light here is 30 minutes before sunrise to 20 minutes after sunset at this property (Wis. Admin. Code NR 10.06); the DNR's shooting-hours table for your zone is the legal source.</p>`;
    }

    // LIVE: only with a current wind reading, and not once it is more than 2 hours old
    function live() { const c = st.cond, u = c && c.updated ? new Date(c.updated).getTime() : NaN; el.querySelector('.th-live').hidden = !(c && c.now && c.now.speed_mph != null && Date.now() - u < 2 * 3600e3); }
    const getJSON = u => fetch(u).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); });
    Promise.resolve(typeof opt.data === 'string' ? getJSON(opt.data) : opt.data).then(d => {
      st.data = d; img.onload = () => { size(); ui(); if (!still) requestAnimationFrame(loop); }; img.src = d.bg;
      new ResizeObserver(() => requestAnimationFrame(size)).observe(cv.parentElement);
      ui(); table();
      if (window.NovakThermals3D && d.geo) window.NovakThermals3D.start({ data: d, still, paint, way, mode: () => st.mode, setMode: m => { st.mode = m; ui(); }, onMode: f => heard.push(f), when: () => el.querySelector('.th-when').textContent, strong: () => !!(st.cond && st.cond.now && st.cond.now.speed_mph > 15) });
      const c = opt.conditions ? Promise.resolve(opt.conditions)
        : getJSON(`${opt.conditionsUrl || '/api/conditions'}?lat=${d.lat}&lon=${d.lon}`);
      const got = x => { st.cond = x; wind(); table(); }, lost = () => { st.cond = null; wind(); };
      if (!opt.conditions) setInterval(() => { if (!document.hidden) getJSON(`${opt.conditionsUrl || '/api/conditions'}?lat=${d.lat}&lon=${d.lon}`).then(got, lost); }, 15 * 60e3);
      return c.then(got, lost);
    });
    return { close: () => open(false), isOpen: () => !body.hidden, onSize: f => { new ResizeObserver(f).observe(el); } };
  }
  window.NovakThermals = { mount, _test: { localMidnight, windState, dirName, illum, horizonAt, times, moonDay, sunAt } };
})();
