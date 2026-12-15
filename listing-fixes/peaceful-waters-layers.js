/* Peaceful Waters listing (Gregg, Dec 15): features from the package reports, built as real map layers.
   Data: layers.json (the job's GIS Layers download plus WI DNR wetlands, open water and roads), loaded the first
   time one of these layers is turned on. Layers on the property are clipped to the boundary like the page's own;
   "nearby" layers draw past it. */
(function () {
  'use strict';
  var grps = document.querySelector('.panel .grps'), stack = document.getElementById('stack');
  if (!grps || !stack || grps.querySelector('.pw-ly')) return;
  var NS = 'http://www.w3.org/2000/svg';
  var FX = 1 / (3600 * 77.09324146597072) * 111320 * Math.cos(43.516 * Math.PI / 180) * 3.28084; // ft per unit across
  var FY = 1 / (6770 * 56.33310716293911) * 110574 * 3.28084;                                    // ft per unit down
  var L = [
    // [key, group, name, key style, clipped to the property]
    ['fema', 'Water', 'FEMA Flood Zones', 'background:linear-gradient(90deg,#d9412b 50%,#3b7dd8 50%)', true],
    ['wet', 'Water', 'Mapped Wetlands (WI DNR)', 'background:linear-gradient(90deg,#2e7d32 33%,#7cb342 33% 66%,#26a69a 66%)', true],
    ['pond', 'Water', 'Ponds and Open Water', 'background:#1e88e5', true],
    ['dims', 'Public Records', 'Boundary Dimensions', 'background:#fff;outline:1px solid #333;height:3px', false],
    ['roads', 'Public Records', 'Roads', 'background:#f6c343;outline:1px solid #555;height:4px', false],
    ['tp', 'Public Records', 'Assessment Records', 'background:transparent;outline:2px solid #ffe14d', false],
    ['zone', 'Public Records', 'County Zoning', 'background:repeating-linear-gradient(135deg,#a1887f 0 3px,#efebe9 3px 6px)', false],
    ['rock', 'Public Records', 'Depth to Bedrock', 'background:#8d6e63;border-radius:50%', false],
    ['wells', 'Public Records', 'Well Records (Nearby)', 'background:#29b6f6;border-radius:50%;outline:1px solid #01579b', false],
    ['pland', 'Public Records', 'Public Land and DNR Records Nearby', 'background:rgba(76,175,80,.6);outline:1px solid #1b5e20', false],
    ['rpp', 'Baselines', 'Repeat Photo Points', 'background:#ff8a1f;border-radius:50%;outline:1px solid #fff', true]
  ];
  var css = document.createElement('style');
  css.textContent =
    '.pw-ly-svg{position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;display:none;z-index:107}' +
    '.pw-ly-svg.pw-near{overflow:visible}.pw-ly-svg.on{display:block}' +
    '.pw-ly-svg text{font-family:"Open Sans",Arial,sans-serif;font-weight:700;paint-order:stroke;stroke:rgba(0,0,0,.75);stroke-linejoin:round;fill:#fff}' +
    '.row.pw-ly .key{display:inline-block}.row.pw-ly.loading span:after{content:" (loading)";font-weight:400;opacity:.6}';
  document.head.appendChild(css);

  function groupFor(name) {
    var gs = grps.querySelectorAll('.grp');
    for (var i = 0; i < gs.length; i++) { var h = gs[i].querySelector('h4'); if (h && h.textContent.trim().toLowerCase() === name.toLowerCase()) return gs[i]; }
    var g = document.createElement('div'); g.className = 'grp'; g.innerHTML = '<h4></h4>'; g.querySelector('h4').textContent = name;
    var before = null;
    for (var k = 0; k < gs.length; k++) if (/reference/i.test((gs[k].querySelector('h4') || {}).textContent || '')) { before = gs[k]; break; }
    grps.insertBefore(g, before); return g;
  }
  function el(tag, at, parent) { var e = document.createElementNS(NS, tag); for (var k in at) e.setAttribute(k, at[k]); if (parent) parent.appendChild(e); return e; }
  function txt(parent, x, y, s, size, extra) {
    var t = el('text', Object.assign({ x: x, y: y, 'font-size': size, 'stroke-width': size / 5, 'text-anchor': 'middle' }, extra || {}), parent);
    t.textContent = s; return t;
  }
  var money = function (v) { return v == null || v === '' ? '' : '$' + Math.round(+v).toLocaleString('en-US'); };

  var data = null, loading = null, svgs = {};
  function load() {
    if (!loading) loading = fetch('layers.json').then(function (r) { return r.json(); }).then(function (j) { data = j; return j; });
    return loading;
  }
  function clipFrom() { var v = stack.querySelector('svg.vl'); return v ? getComputedStyle(v).clipPath : 'none'; }
  function boundaryPts() {
    var b = window.__pwVec && window.__pwVec.boundary;
    return b ? Promise.resolve(b) : fetch('img/vec.json').then(function (r) { return r.json(); }).then(function (j) { window.__pwVec = j; return j.boundary; });
  }
  function dp(pts, t) {
    if (pts.length < 3) return pts; var keep = pts.map(function () { return false; }); keep[0] = keep[pts.length - 1] = true;
    var st = [[0, pts.length - 1]];
    while (st.length) { var r = st.pop(), a = pts[r[0]], b = pts[r[1]], dx = b[0] - a[0], dy = b[1] - a[1], Ln = Math.hypot(dx, dy) || 1, md = 0, mi = -1;
      for (var i = r[0] + 1; i < r[1]; i++) { var d = Math.abs(dy * pts[i][0] - dx * pts[i][1] + b[0] * a[1] - b[1] * a[0]) / Ln; if (d > md) { md = d; mi = i; } }
      if (md > t) { keep[mi] = true; st.push([r[0], mi], [mi, r[1]]); } }
    return pts.filter(function (p, i) { return keep[i]; });
  }

  function draw(k, s) {
    var d = data;
    if (k === 'fema') {
      if (d.fema.fw) el('path', { d: d.fema.fw, fill: 'rgba(217,65,43,.38)', stroke: '#d9412b', 'stroke-width': 6, 'fill-rule': 'evenodd' }, s);
      if (d.fema.ae) el('path', { d: d.fema.ae, fill: 'rgba(59,125,216,.38)', stroke: '#3b7dd8', 'stroke-width': 6, 'fill-rule': 'evenodd' }, s);
      txt(s, 1500, 3600, 'Zone AE Floodway', 90); txt(s, 1700, 380, 'Zone AE', 90);
    } else if (k === 'wet') {
      var C = { EM: ['#7cb342', 'Emergent (Marsh, Wet Meadow)'], FO: ['#2e7d32', 'Forested'], SS: ['#26a69a', 'Scrub-Shrub'], Pf: ['#c0ca33', 'Farmed Wetland'], UB: ['#1e88e5', 'Open Water'] };
      Object.keys(d.wet || {}).forEach(function (c) { var col = (C[c] || ['#2e7d32'])[0];
        el('path', { d: d.wet[c], fill: col, 'fill-opacity': .4, stroke: col, 'stroke-width': 4, 'fill-rule': 'evenodd' }, s).appendChild(document.createElementNS(NS, 'title')).textContent = (C[c] || ['', 'Wetland'])[1]; });
    } else if (k === 'pond') {
      el('path', { d: d.pond || '', fill: 'rgba(30,136,229,.55)', stroke: '#90caf9', 'stroke-width': 5, 'fill-rule': 'evenodd' }, s);
    } else if (k === 'roads') {
      var Wd = { motorway: 34, motorway_link: 16, primary: 26, secondary: 20 };
      (d.roads || []).forEach(function (r) { el('path', { d: r[2], fill: 'none', stroke: '#333', 'stroke-width': (Wd[r[0]] || 12) + 10, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: .55 }, s); });
      (d.roads || []).forEach(function (r) { el('path', { d: r[2], fill: 'none', stroke: /motorway|primary/.test(r[0]) ? '#f6c343' : '#fff', 'stroke-width': Wd[r[0]] || 12, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, s); });
      txt(s, 3330, 2700, 'I-39', 110); txt(s, 1500, 250, 'State Hwy 33', 100);
    } else if (k === 'tp') {
      (d.tp || []).forEach(function (p) {
        el('path', { d: p[1], fill: 'rgba(255,225,77,.08)', stroke: '#ffe14d', 'stroke-width': 8 }, s);
        if (!p[2]) return;
        var g = el('g', {}, s), y = p[2][1] - 70;
        txt(g, p[2][0], y, 'Parcel ' + p[0], 62);
        txt(g, p[2][0], y + 75, (p[4] ? p[4] + ' Assessed Ac.' : '') + (p[5] != null ? '  ' + money(p[5]) : ''), 54);
        if (p[3]) txt(g, p[2][0], y + 145, p[3], 50);
      });
    } else if (k === 'zone') {
      var ZC = { 'A-1': '#a1887f', 'RR-1': '#ffb74d' };
      (d.zone || []).forEach(function (z) { var c = ZC[(z[0] || '').split(' ')[0]] || '#9e9e9e';
        el('path', { d: z[1], fill: c, 'fill-opacity': .22, stroke: c, 'stroke-width': 8, 'stroke-dasharray': '30 14' }, s);
        if (z[2] && z[3] > 60000) txt(s, z[2][0], z[2][1], z[0], 70); });
    } else if (k === 'wells' || k === 'rock') {
      (d.wells || []).forEach(function (w) {
        var g = el('g', {}, s);
        if (k === 'wells') { el('circle', { cx: w[0], cy: w[1], r: 34, fill: '#29b6f6', stroke: '#01579b', 'stroke-width': 10 }, g);
          txt(g, w[0], w[1] - 60, 'Well ' + w[3] + ' ft Deep', 58); }
        else { el('circle', { cx: w[0], cy: w[1], r: 30, fill: '#8d6e63', stroke: '#fff', 'stroke-width': 8 }, g);
          txt(g, w[0], w[1] - 58, 'Bedrock at ' + w[4] + ' ft', 62); }
      });
    } else if (k === 'pland') {
      (d.pland || []).forEach(function (p) { el('path', { d: p[1], fill: 'rgba(76,175,80,.3)', stroke: '#1b5e20', 'stroke-width': 10, 'fill-rule': 'evenodd' }, s);
        if (p[2] && p[3] > 200000) txt(s, p[2][0], p[2][1], p[0], 90); });
      (d.cs || []).forEach(function (c) { el('rect', { x: c[0] - 30, y: c[1] - 30, width: 60, height: 60, fill: '#e53935', stroke: '#fff', 'stroke-width': 8 }, s);
        txt(s, c[0], c[1] - 60, 'DNR Record: ' + c[2] + (c[3] ? ' (' + c[3] + ')' : ''), 56); });
    } else if (k === 'rpp') {
      (d.rpp || []).forEach(function (p, i) { el('circle', { cx: p[0], cy: p[1], r: 40, fill: '#ff8a1f', stroke: '#fff', 'stroke-width': 10 }, s);
        txt(s, p[0], p[1] + 20, String(i + 1), 56, { stroke: 'none' }); txt(s, p[0], p[1] - 62, p[2], 54); });
    }
  }
  function drawDims(s) {
    return boundaryPts().then(function (b) {
      var nums = (b.match(/-?\d+(\.\d+)?/g) || []).map(Number), pts = [];
      for (var i = 0; i + 1 < nums.length; i += 2) pts.push([nums[i], nums[i + 1]]);
      if (pts.length < 3) return;
      pts.push(pts[0]); var q = dp(pts, 12), tot = 0;
      el('path', { d: 'M' + q.map(function (p) { return p.join(' '); }).join('L') + 'Z', fill: 'none', stroke: '#fff', 'stroke-width': 7 }, s);
      for (var j = 0; j + 1 < q.length; j++) {
        var a = q[j], c = q[j + 1], ft = Math.hypot((c[0] - a[0]) * FX, (c[1] - a[1]) * FY); tot += ft;
        el('circle', { cx: a[0], cy: a[1], r: 16, fill: '#fff', stroke: '#333', 'stroke-width': 5 }, s);
        if (ft < 220) continue;
        var ang = Math.atan2(c[1] - a[1], c[0] - a[0]) * 180 / Math.PI; if (ang > 90) ang -= 180; if (ang < -90) ang += 180;
        var mx = (a[0] + c[0]) / 2, my = (a[1] + c[1]) / 2;
        txt(s, mx, my - 22, Math.round(ft).toLocaleString('en-US') + ' ft', 64, { transform: 'rotate(' + ang.toFixed(1) + ' ' + mx + ' ' + my + ')' });
      }
      txt(s, 1800, 6560, 'Perimeter ≈ ' + Math.round(tot).toLocaleString('en-US') + ' ft (Approx., from the Mapped Boundary)', 70);
    });
  }
  function show(k, on, row) {
    var s = svgs[k];
    if (!on) { if (s) s.classList.remove('on'); return; }
    if (s) { s.classList.add('on'); return; }
    row.classList.add('loading');
    var near = !L.filter(function (x) { return x[0] === k; })[0][4];
    s = svgs[k] = el('svg', { viewBox: '0 0 3600 6770', class: 'pw-ly-svg' + (near ? ' pw-near' : '') });
    if (!near) s.style.clipPath = clipFrom();
    stack.appendChild(s);
    var p = k === 'dims' ? drawDims(s) : load().then(function () { draw(k, s); });
    p.then(function () { row.classList.remove('loading'); if (row.querySelector('input').checked) s.classList.add('on'); })
      .catch(function () { row.classList.remove('loading'); row.querySelector('input').checked = false; delete svgs[k]; s.remove(); });
  }
  L.forEach(function (x) {
    var g = groupFor(x[1]), lb = document.createElement('label');
    lb.className = 'row pw-ly'; lb.setAttribute('data-ly', x[0]);
    lb.innerHTML = '<input type="checkbox"><i class="key"></i><span></span>';
    lb.querySelector('i').setAttribute('style', x[3]); lb.querySelector('span').textContent = x[2];
    var rows = g.querySelectorAll('.row:not(.pw-nf)'), last = rows[rows.length - 1];
    if (last) g.insertBefore(lb, last.nextSibling); else g.appendChild(lb);
    lb.querySelector('input').addEventListener('change', function (e) { show(x[0], e.target.checked, lb); });
  });
})();
