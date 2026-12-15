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
    ['pland', 'Public Records', 'Public Land and DNR Records Nearby', 'background:rgba(76,175,80,.6);outline:1px solid #1b5e20', false]
    // Gregg, Dec 15: Repeat Photo Points "doesn't exist anymore", so it and the Baselines group come off
  ];
  var ON = ['dims', 'roads', 'rock', 'wells', 'pland'];
  var css = document.createElement('style');
  css.textContent =
    '.pw-ly-svg{position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;display:none;z-index:107}' +
    '.pw-ly-svg.pw-near{overflow:visible}.pw-ly-svg.on{display:block}' +
    '.pw-ly-svg text{font-family:"Open Sans",Arial,sans-serif;font-weight:700;paint-order:stroke;stroke:rgba(0,0,0,.75);stroke-linejoin:round;fill:#fff}' +
    '.pw-wleg{margin:2px 0 6px 26px;font-size:11px;line-height:1.35;opacity:.8}.pw-wleg[hidden]{display:none}' +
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
      for (var i = r[0] + 1; i < r[1]; i++) { var d = (dx || dy) ? Math.abs(dy * pts[i][0] - dx * pts[i][1] + b[0] * a[1] - b[1] * a[0]) / Ln : Math.hypot(pts[i][0] - a[0], pts[i][1] - a[1]); if (d > md) { md = d; mi = i; } }
      if (md > t) { keep[mi] = true; st.push([r[0], mi], [mi, r[1]]); } }
    return pts.filter(function (p, i) { return keep[i]; });
  }

  var BP = null;
  function inView(x, y) { return x > 60 && x < 3540 && y > 60 && y < 6710; }
  function compass(dx, dy) { var b = (Math.atan2(dx * FX, -dy * FY) * 180 / Math.PI + 360) % 360; return ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(b / 45) % 8]; }
  function away(x, y) {
    var m = Infinity; (BP || []).forEach(function (p) { var f = Math.hypot((x - p[0]) * FX, (y - p[1]) * FY); if (f < m) m = f; });
    return fmt(m);
  }
  function fmt(m) { return !isFinite(m) ? '' : m < 1000 ? Math.round(m / 50) * 50 + ' ft' : (m / 5280).toFixed(1) + ' mi'; }
  // Closest approach (ft) of a mapped area to the property boundary, from their vertices.
  function nearest(d) {
    var n = (d.match(/-?\d+(\.\d+)?/g) || []).map(Number), m = Infinity;
    for (var i = 0; i + 1 < n.length; i += 2) (BP || []).forEach(function (p) { var f = Math.hypot((n[i] - p[0]) * FX, (n[i + 1] - p[1]) * FY); if (f < m) m = f; });
    return m;
  }
  // Records off the mapped area: an arrow at the map edge pointing to each one, with what it is, how far and which way.
  function callouts(s, items, color, reserve) {
    var cx = 1800, cy = 3385, out = [];
    items.forEach(function (it) {
      if (inView(it[0], it[1])) { el('circle', { cx: it[0], cy: it[1], r: 32, fill: it[3] || color, stroke: '#fff', 'stroke-width': 9 }, s); txt(s, it[0], it[1] - 58, it[2], 60); return; }
      var dx = it[0] - cx, dy = it[1] - cy, tx = dx ? ((dx > 0 ? 3480 : 120) - cx) / dx : Infinity, ty = dy ? ((dy > 0 ? 6650 : 120) - cy) / dy : Infinity, t = Math.min(tx, ty);
      out.push({ x: cx + dx * t, y: cy + dy * t, side: tx < ty ? (dx > 0 ? 'r' : 'l') : (dy > 0 ? 'b' : 't'), a: Math.atan2(dy, dx), c: it[3] || color,
        label: it[2], sub: it[4] != null && it[4] < 150 ? 'Adjoins the Property' : [it[4] != null ? fmt(it[4]) : away(it[0], it[1]), compass(dx, dy)].filter(Boolean).join(' ') });
    });
    // Every label and arrow gets a box; a label moves inward (top and bottom edges) or along the edge (sides) until
    // its box touches nothing already placed, so labels from different edges and layers never overlap.
    var boxes = (reserve || []).slice(), hit = function (q) { return boxes.some(function (z) {
      if (!z.hw) return q[0] < z[2] && q[2] > z[0] && q[1] < z[3] && q[3] > z[1];
      // box against a turned box: no overlap if they separate along any of the four edge directions
      var c = Math.cos(z.a), sn = Math.sin(z.a), P = [[q[0], q[1]], [q[2], q[1]], [q[0], q[3]], [q[2], q[3]]];
      var R = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(function (k) { return [z.cx + k[0] * z.hw * c - k[1] * z.hh * sn, z.cy + k[0] * z.hw * sn + k[1] * z.hh * c]; });
      return ![[1, 0], [0, 1], [c, sn], [-sn, c]].some(function (ax) {
        var pa = P.map(function (p) { return p[0] * ax[0] + p[1] * ax[1]; }), pb = R.map(function (p) { return p[0] * ax[0] + p[1] * ax[1]; });
        return Math.max.apply(null, pa) < Math.min.apply(null, pb) || Math.max.apply(null, pb) < Math.min.apply(null, pa);
      });
    }); };
    out.forEach(function (o) { boxes.push([o.x - 48, o.y - 48, o.x + 48, o.y + 48]); });
    // Gregg, Dec 15: "why are the labels so far away from the markers?" Each label now starts right beside its own
    // arrow, on the arrow's line, running inward. Only if that spot is taken does it move a row away, and then a thin
    // line ties it back to its arrow.
    // Arrows close together on the same edge share one label block, one line per record, placed right beside them.
    var tb = function (o) { return o.side === 't' || o.side === 'b'; }, pos = function (o) { return tb(o) ? o.x : o.y; }, groups = [];
    out.sort(function (p, q) { return p.side < q.side ? -1 : p.side > q.side ? 1 : pos(p) - pos(q); }).forEach(function (o) {
      var last = groups[groups.length - 1], prev = last && last[last.length - 1];
      if (prev && prev.side === o.side && pos(o) - pos(prev) < 200) last.push(o); else groups.push([o]);
      var g = el('g', {}, s);
      el('path', { d: 'M60 0L-30 -42L-30 42Z', fill: o.c, stroke: '#fff', 'stroke-width': 9, transform: 'translate(' + o.x + ' ' + o.y + ') rotate(' + o.a * 180 / Math.PI + ')' }, g);
    });
    var LH = 136;   // each record: its name, then a smaller line with how far and which way
    groups.sort(function (p, q) { return q.length - p.length; }).forEach(function (gr) {
      var side = gr[0].side, w = Math.max.apply(null, gr.map(function (o) { return Math.max(o.label.length * 60 * 0.6, o.sub.length * 50 * 0.6); })), hgt = gr.length * LH;
      var first = gr[0], last = gr[gr.length - 1], cands = [];
      // candidate spots: beside the group, then sliding along the edge or a row further in, nearest first
      for (var n = 0; n < 24; n++) for (var k = 0; k < 30; k++) {
        if (tb(first)) {
          var top = side === 't' ? first.y - 40 + n * 80 : first.y + 40 - hgt - n * 80;
          cands.push({ anc: 'start', x: last.x + 64 + k * 80, top: top, d: n * 80 + k * 80 * 0.7 });
          cands.push({ anc: 'end', x: first.x - 64 - k * 80, top: top, d: n * 80 + k * 80 * 0.7 });
        } else if (k === 0) {
          var mid = (first.y + last.y) / 2, off = (n % 2 ? -1 : 1) * Math.ceil(n / 2) * 80;
          cands.push({ anc: side === 'l' ? 'start' : 'end', x: side === 'l' ? first.x + 64 : first.x - 64, top: mid - hgt / 2 + off, d: Math.abs(off) });
        }
      }
      cands.sort(function (p, q) { return p.d - q.d; });
      var c = cands.filter(function (c) {
        var x0 = c.anc === 'start' ? c.x : c.x - w, bx = [x0 - 6, c.top, x0 + w + 6, c.top + hgt];
        c.bx = bx; return x0 > 30 && x0 + w < 3570 && !hit(bx);
      })[0] || cands[0];
      boxes.push(c.bx);
      var g = el('g', {}, s);
      gr.forEach(function (o, i) {
        var ly = c.top + 58 + i * LH, cy = c.top + i * LH + LH / 2;
        if (Math.abs(cy - o.y) > 70 || Math.abs(c.x - o.x) > 130)
          el('path', { d: 'M' + o.x + ' ' + o.y + 'L' + (c.anc === 'start' ? c.x - 10 : c.x + 10) + ' ' + cy, fill: 'none', stroke: '#fff', 'stroke-width': 5, opacity: .85 }, g);
        txt(g, c.x, ly, o.label, 60, { 'text-anchor': c.anc });
        txt(g, c.x, ly + 60, o.sub, 50, { 'text-anchor': c.anc });
      });
    });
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
      var ZC = { 'A-1': '#a1887f', 'RR-1': '#ffb74d' }, big = {};
      (d.zone || []).forEach(function (z) { var c = ZC[(z[0] || '').split(' ')[0]] || '#9e9e9e';
        el('path', { d: z[1], fill: c, 'fill-opacity': .22, stroke: c, 'stroke-width': 8, 'stroke-dasharray': '30 14' }, s);
        if (z[2] && inView(z[2][0], z[2][1]) && (!big[z[0]] || z[3] > big[z[0]][3])) big[z[0]] = z; });
      Object.keys(big).forEach(function (n) { var z = big[n]; txt(s, z[2][0], z[2][1], 'Zoned ' + n, 80); });
    } else if (k === 'wells' || k === 'rock') {
      CI[k] = 1; // drawn together by drawWells(), one dot and label per record, so wells and bedrock never sit on top of each other
    } else if (k === 'pland') {
      var pi = [];
      (d.pland || []).forEach(function (p) { el('path', { d: p[1], fill: 'rgba(76,175,80,.3)', stroke: '#1b5e20', 'stroke-width': 10, 'fill-rule': 'evenodd' }, s);
        if (p[2] && p[3] > 200000) { if (inView(p[2][0], p[2][1])) txt(s, p[2][0], p[2][1], p[0], 90); else pi.push([p[2][0], p[2][1], p[0], '#4caf50', nearest(p[1])]); } });
      (d.cs || []).forEach(function (c) { pi.push([c[0], c[1], 'DNR Site Record: ' + c[2] + (c[3] ? ' (' + c[3] + ')' : ''), '#e53935']); });
      var sn = {}; CI.pland = pi.filter(function (x) { var q = x[2]; if (sn[q]) return false; sn[q] = 1; return true; });
    } else if (k === 'rpp') {
      var boxes = [];
      (d.rpp || []).forEach(function (p) { el('circle', { cx: p[0], cy: p[1], r: 40, fill: '#ff8a1f', stroke: '#fff', 'stroke-width': 10 }, s); boxes.push([p[0] - 45, p[1] - 45, p[0] + 45, p[1] + 45]); });
      (d.rpp || []).forEach(function (p, i) {
        var m = /^P?0*(\d+)\s*(.*)$/i.exec(p[2] || '') || [0, String(i + 1), p[2] || ''], no = m[1];
        txt(s, p[0], p[1] + 20, no, 54, { stroke: 'none' });
        var lab = 'Photo Point ' + no + (m[2] ? ': ' + m[2].replace(/\b\w/g, function (c) { return c.toUpperCase(); }) : ''), w = lab.length * 54 * 0.56;
        [[0, -64, 'middle'], [0, 104, 'middle'], [58, 20, 'start'], [-58, 20, 'end'], [50, -54, 'start'], [-50, -54, 'end'], [50, 96, 'start'], [-50, 96, 'end'], [0, -134, 'middle'], [0, 174, 'middle']].some(function (o) {
          var x0 = o[2] === 'middle' ? p[0] - w / 2 : o[2] === 'start' ? p[0] + o[0] : p[0] + o[0] - w, y0 = p[1] + o[1] - 50, bx = [x0, y0, x0 + w, y0 + 62];
          if (boxes.some(function (q) { return bx[0] < q[2] && bx[2] > q[0] && bx[1] < q[3] && bx[3] > q[1]; })) return false;
          boxes.push(bx); txt(s, p[0] + o[0], p[1] + o[1], lab, 54, { 'text-anchor': o[2] }); return true;
        });
      });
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
        // the label's own turned box (center, half width, half height, angle), checked exactly by the callout layout
        var lw = (Math.round(ft).toLocaleString('en-US') + ' ft').length * 64 * 0.58, ra = ang * Math.PI / 180;
        DIMB.push({ cx: mx + Math.sin(ra) * 42, cy: my - Math.cos(ra) * 42, hw: lw / 2 + 8, hh: 34, a: ra });
      }
      txt(s, 1800, 6280, 'Perimeter ≈ ' + Math.round(tot).toLocaleString('en-US') + ' ft (Approx., from the Mapped Boundary)', 70);
    });
  }
  // Gregg, Dec 15: "wells and bedrock overlap". Every edge callout (wells, bedrock, public land) is laid out in one layer
  // with shared lanes; with both wells and bedrock on, each record gets one label: "Well 120 ft Deep, Bedrock at 40 ft".
  var CI = {}, co = null, DIMB = [], wleg = null;
  function isOn(k) { var r = grps.querySelector('.pw-ly[data-ly="' + k + '"] input'); return !!(r && r.checked && svgs[k] && CI[k]); }
  function isOnRow(k) { var r = grps.querySelector('.pw-ly[data-ly="' + k + '"] input'); return !!(r && r.checked); }
  function redraw() {
    if (!co) { co = el('svg', { viewBox: '0 0 3600 6770', class: 'pw-ly-svg pw-near on' }); stack.appendChild(co); }
    while (co.firstChild) co.removeChild(co.firstChild);
    if (!data) { drawWells(); return; }
    var items = [];
    if (isOn('pland')) items = items.concat(CI.pland);
    // keep clear of the perimeter line when Boundary Dimensions is on
    var rs = isOnRow('dims') ? [[1800 - 1500, 6280 - 60, 1800 + 1500, 6280 + 20]].concat(DIMB) : [];
    if (items.length) callouts(co, items, '#4caf50', rs);
    drawWells();
  }
  // Gregg, Dec 15: the edge arrows for wells and bedrock "are not explained, nor precise", so "Plot actual wells":
  // a dot at each well where its record places it (outside the photo too; zoom out to see them), with its label right
  // beside it. Dot and text keep the same size on screen at any zoom, so the layer is redrawn when the zoom changes.
  var cw = null, lastU = 0;
  function unitsPerPx() { return parseFloat(getComputedStyle(stack).getPropertyValue('--u')) || 3600 / Math.max(1, stack.clientWidth); }
  function inside(x, y) {
    var c = false, P = BP || [];
    for (var i = 0, j = P.length - 1; i < P.length; j = i++)
      if ((P[i][1] > y) !== (P[j][1] > y) && x < (P[j][0] - P[i][0]) * (y - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c;
    return c;
  }
  function drawWells() {
    if (!cw) { cw = el('svg', { viewBox: '0 0 3600 6770', class: 'pw-ly-svg pw-near on' }); stack.appendChild(cw); }
    while (cw.firstChild) cw.removeChild(cw.firstChild);
    var w = isOn('wells'), r = isOn('rock');
    if (wleg) wleg.hidden = !(w || r);
    if (!data || !(w || r)) return;
    var u = unitsPerPx(); lastU = u;
    var recs = [], seen = {};
    (data.wells || []).forEach(function (x) {
      var wd = x[3] != null && x[3] !== '' ? x[3] : null, bd = x[4] != null && x[4] !== '' ? x[4] : null;
      var t = w && r ? [wd != null ? 'Well ' + wd + ' ft' : '', bd != null ? 'Bedrock ' + bd + ' ft' : ''].filter(Boolean).join(', ')
        : w ? (wd != null ? 'Well ' + wd + ' ft Deep' : '') : (bd != null ? 'Bedrock at ' + bd + ' ft' : '');
      if (!t) return;
      var key = Math.round(x[0]) + ',' + Math.round(x[1]) + t; if (seen[key]) return; seen[key] = 1;
      recs.push({ x: x[0], y: x[1], t: t });
    });
    // records whose dots would touch on screen share one dot and one label, a line per record
    var R = 9 * u, groups = [];
    recs.forEach(function (q) {
      var g = groups.filter(function (g) { return Math.hypot(g.x - q.x, g.y - q.y) < 2.2 * R; })[0];
      if (g) { g.list.push(q.t); g.x = (g.x * (g.list.length - 1) + q.x) / g.list.length; g.y = (g.y * (g.list.length - 1) + q.y) / g.list.length; }
      else groups.push({ x: q.x, y: q.y, list: [q.t] });
    });
    var col = w ? '#29b6f6' : '#8d6e63', F1 = 12.5 * u, F2 = 11 * u, LH = 15 * u, boxes = [];
    groups.forEach(function (g) { boxes.push([g.x - R, g.y - R, g.x + R, g.y + R]); });
    var hit = function (b) { return boxes.some(function (z) { return b[0] < z[2] && b[2] > z[0] && b[1] < z[3] && b[3] > z[1]; }); };
    groups.forEach(function (g) {
      el('circle', { cx: g.x, cy: g.y, r: 6.5 * u, fill: col, stroke: '#fff', 'stroke-width': 2.2 * u }, cw);
      el('circle', { cx: g.x, cy: g.y, r: 8 * u, fill: 'none', stroke: 'rgba(0,0,0,.55)', 'stroke-width': 1 * u }, cw);
    });
    groups.forEach(function (g) {
      var sub = inside(g.x, g.y) ? 'On the Property' : [away(g.x, g.y), compass(g.x - 1800, g.y - 3385)].filter(Boolean).join(' ') + ' of the Property';
      var lines = g.list.length > 4 ? g.list.slice(0, 3).concat(['+' + (g.list.length - 3) + ' More Records Here']) : g.list;
      var wd = Math.max.apply(null, lines.map(function (t) { return t.length * F1 * 0.6; }).concat([sub.length * F2 * 0.58])), ht = lines.length * LH + 14 * u;
      // right, left, above, below the dot, then the same a step further out
      var spots = [], gap = R + 4 * u;
      for (var k = 0; k < 4; k++) {
        var o = k * 16 * u;
        spots.push([g.x + gap + o, g.y - ht / 2, 'start'], [g.x - gap - o, g.y - ht / 2, 'end'],
          [g.x, g.y - gap - o - ht, 'middle'], [g.x, g.y + gap + o, 'middle'],
          [g.x + gap + o, g.y - gap - o - ht + 4 * u, 'start'], [g.x - gap - o, g.y + gap + o - 4 * u, 'end']);
      }
      var box = function (s) { var x0 = s[2] === 'start' ? s[0] : s[2] === 'end' ? s[0] - wd : s[0] - wd / 2; return [x0 - 3 * u, s[1] - 2 * u, x0 + wd + 3 * u, s[1] + ht + 2 * u]; };
      var sp = spots.filter(function (s) { return !hit(box(s)); })[0] || spots[0];
      boxes.push(box(sp));
      var gg = el('g', {}, cw), bx = box(sp);
      if (Math.hypot((bx[0] + bx[2]) / 2 - g.x, (bx[1] + bx[3]) / 2 - g.y) > gap + wd / 2 + ht + 10 * u)
        el('line', { x1: g.x, y1: g.y, x2: Math.max(bx[0], Math.min(bx[2], g.x)), y2: Math.max(bx[1], Math.min(bx[3], g.y)), stroke: '#fff', 'stroke-width': 1.5 * u }, gg);
      lines.forEach(function (t, i) { txt(gg, sp[0], sp[1] + F1 + i * LH, t, F1, { 'text-anchor': sp[2], 'stroke-width': F1 / 4.5 }); });
      txt(gg, sp[0], sp[1] + F1 + lines.length * LH, sub, F2, { 'text-anchor': sp[2], 'stroke-width': F2 / 4.5, fill: '#e3f2fd' });
    });
  }
  var wpend = 0;
  new MutationObserver(function () {
    if (wpend || !cw || !cw.firstChild) return;
    wpend = requestAnimationFrame(function () { wpend = 0; if (Math.abs(unitsPerPx() - lastU) > lastU * 0.03) drawWells(); });
  }).observe(stack, { attributes: true, attributeFilter: ['style'] });
  function show(k, on, row) {
    var s = svgs[k];
    if (!on) { if (s) s.classList.remove('on'); redraw(); return; }
    if (s) { s.classList.add('on'); redraw(); return; }
    row.classList.add('loading');
    var near = !L.filter(function (x) { return x[0] === k; })[0][4];
    s = svgs[k] = el('svg', { viewBox: '0 0 3600 6770', class: 'pw-ly-svg' + (near ? ' pw-near' : '') });
    if (!near) s.style.clipPath = clipFrom();
    stack.appendChild(s);
    var p = k === 'dims' ? drawDims(s) : Promise.all([load(), boundaryPts()]).then(function (r) {
      if (!BP) { var n = (r[1].match(/-?\d+(\.\d+)?/g) || []).map(Number); BP = []; for (var i = 0; i + 1 < n.length; i += 2) BP.push([n[i], n[i + 1]]); }
      draw(k, s); });
    p.then(function () { row.classList.remove('loading'); if (row.querySelector('input').checked) s.classList.add('on'); redraw(); })
      .catch(function () { row.classList.remove('loading'); row.querySelector('input').checked = false; delete svgs[k]; s.remove(); });
  }
  L.forEach(function (x) {
    var g = groupFor(x[1]), lb = document.createElement('label');
    lb.className = 'row pw-ly'; lb.setAttribute('data-ly', x[0]);
    lb.innerHTML = '<input type="checkbox"><i class="key"></i><span></span>';
    lb.querySelector('i').setAttribute('style', x[3]); lb.querySelector('span').textContent = x[2];
    var rows = g.querySelectorAll('.row:not(.pw-nf)'), last = rows[rows.length - 1];
    if (last) g.insertBefore(lb, last.nextSibling); else g.appendChild(lb);
    if (x[0] === 'wells') {
      wleg = document.createElement('p'); wleg.className = 'pw-wleg'; wleg.hidden = true;
      wleg.textContent = 'Dots: wells within 1 mile, placed where the state\u2019s well records put them, with each well\u2019s depth and the depth to bedrock on record. ' +
        'Older records are often placed by survey section rather than GPS, so a dot can be a few hundred feet off. Zoom out to see them all.';
    }
    lb.querySelector('input').addEventListener('change', function (e) { show(x[0], e.target.checked, lb); });
    // Gregg, Dec 15: "default these on"
    if (ON.indexOf(x[0]) >= 0) { lb.querySelector('input').checked = true; show(x[0], true, lb); }
  });
  // the wells legend sits right under the Well Records row
  var wr = grps.querySelector('.pw-ly[data-ly="wells"]'); if (wleg && wr) wr.parentNode.insertBefore(wleg, wr.nextSibling);
  // Gregg, Dec 15: no Repeat Photo Points row anywhere, and no Baselines heading left empty
  Array.prototype.forEach.call(grps.querySelectorAll('.row'), function (r) { if (/repeat photo points/i.test(r.textContent)) r.remove(); });
  Array.prototype.forEach.call(grps.querySelectorAll('.grp'), function (g) {
    var h = g.querySelector('h4'); if (h && /^\s*baselines\s*$/i.test(h.textContent) && !g.querySelector('.row')) g.remove(); });
})();
