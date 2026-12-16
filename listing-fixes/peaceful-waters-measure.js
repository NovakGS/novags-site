/* Peaceful Waters listing (Gregg, Dec 16): measuring works exactly like the silo project's map
   (maps.novakgs.com/sample-inspection-c6e208e675b9): Distance, Area and Ellipse; click adds a point, double-click
   finishes (and closes an area), right-click removes the last point. Every finished shape gets an elevation chart
   (a profile along a line; a histogram, high and low spots and the volume above the low point for an area), a row
   in the Measurements list on the map (rename, show, delete), and the list exports as CSV or as a branded PDF.
   Elevations: USGS 3DEP LiDAR (bare earth), resampled to the map every 4 ft (peaceful-waters-dem.bin, loaded the
   first time a tool is turned on). 2D map and thermal map (they share #stack): the page's own Distance, Area and
   Clear buttons are taken over (clones drop the old listeners, so the old tool stays idle).
   3D map: the viewer already measures this way; the browser's right-click menu is kept off the model while measuring. */
(function () {
  'use strict';
  var stack = document.getElementById('stack'), wrap = stack && (stack.closest('.mapwrap') || stack.parentElement);
  var NS = 'http://www.w3.org/2000/svg';
  var SITE = 'Peaceful Waters', TAG = '375.5± acres · Town of Caledonia, Columbia County, Wisconsin';
  var ESRC = 'USGS 3DEP LiDAR (bare earth)';
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function num(v, d) { d = d || 0; return (+v).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }); }

  // ---- coordinates: map fraction (0..1 across #stack) <-> lon/lat <-> local feet (east, north)
  var U = [77.09324146597072, 0.0882868744442078, 6895.897890351774], V = [0.03416727393800113, -56.33310716293911, 2454.9507913543257];
  var DET = U[0] * V[1] - U[1] * V[0], RE = 20925646.33; // earth radius, ft
  function lonlat(x, y) { var a = x - U[2], b = y - V[2]; return [(a * V[1] - U[1] * b) / DET, (U[0] * b - V[0] * a) / DET]; }
  function frac(lon, lat) { return [U[0] * lon + U[1] * lat + U[2], V[0] * lon + V[1] * lat + V[2]]; }
  var O = lonlat(0.5, 0.5), KX = Math.PI / 180 * RE * Math.cos(O[1] * Math.PI / 180), KY = Math.PI / 180 * RE;
  function f2ft(p) { var l = lonlat(p[0], p[1]); return [(l[0] - O[0]) * KX, (l[1] - O[1]) * KY]; }
  function ft2ll(q) { return [O[0] + q[0] / KX, O[1] + q[1] / KY]; }
  function ft2f(q) { var l = ft2ll(q); return frac(l[0], l[1]); }

  // ---- elevations (feet), USGS 3DEP LiDAR on a grid over the map
  var DW = 860, DH = 1620, dem = null, demP = null;
  function loadDem() {
    if (!demP) demP = fetch('/listing-fixes/peaceful-waters-dem.bin?v=1').then(function (r) { if (!r.ok) throw 0; return r.arrayBuffer(); })
      .then(function (b) { dem = new Uint16Array(b); return dem; }).catch(function () { demP = null; return null; });
    return demP;
  }
  function zf(p) {   // p: map fraction
    if (!dem) return null;
    var x = p[0] * DW - 0.5, y = p[1] * DH - 0.5; if (x < 0 || y < 0 || x > DW - 1 || y > DH - 1) return null;
    var i = Math.min(DW - 2, Math.floor(x)), j = Math.min(DH - 2, Math.floor(y)), dx = x - i, dy = y - j, k = j * DW + i;
    var a = dem[k], b = dem[k + 1], c = dem[k + DW], d = dem[k + DW + 1]; if (!a || !b || !c || !d) return null;
    return 700 + ((a * (1 - dx) + b * dx) * (1 - dy) + (c * (1 - dx) + d * dx) * dy) / 100;
  }
  function zAt(q) { return zf(ft2f(q)); }   // q: feet

  // ---- geometry in feet
  function dist(a, b) { return Math.hypot(b[0] - a[0], b[1] - a[1]); }
  function lenOf(P, closed) { var t = 0; for (var i = 1; i < P.length; i++) t += dist(P[i - 1], P[i]); if (closed && P.length > 2) t += dist(P[P.length - 1], P[0]); return t; }
  function areaOf(P) { var s = 0; for (var i = 0; i < P.length; i++) { var a = P[i], b = P[(i + 1) % P.length]; s += a[0] * b[1] - b[0] * a[1]; } return Math.abs(s) / 2; }
  function inside(q, P) { var c = false; for (var i = 0, j = P.length - 1; i < P.length; j = i++) { var a = P[i], b = P[j]; if ((a[1] > q[1]) !== (b[1] > q[1]) && q[0] < (b[0] - a[0]) * (q[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; }
  function bbox(P) { var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; P.forEach(function (q) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); }); return [x0, y0, x1, y1]; }
  function centroid(P) { var A = 0, cx = 0, cy = 0; for (var i = 0; i < P.length; i++) { var a = P[i], b = P[(i + 1) % P.length], k = a[0] * b[1] - b[0] * a[1]; A += k; cx += (a[0] + b[0]) * k; cy += (a[1] + b[1]) * k; } return A ? [cx / (3 * A), cy / (3 * A)] : P[0]; }
  function along(P, t) { // point at fraction t of a polyline
    var L = lenOf(P), d = t * L; for (var i = 1; i < P.length; i++) { var s = dist(P[i - 1], P[i]); if (d <= s || i === P.length - 1) { var u = s ? Math.min(1, d / s) : 0; return [P[i - 1][0] + (P[i][0] - P[i - 1][0]) * u, P[i - 1][1] + (P[i][1] - P[i - 1][1]) * u]; } d -= s; } return P[0]; }
  function ellRing(e, n) { n = n || 72; var cr = Math.cos(e.rot), sr = Math.sin(e.rot), out = []; for (var k = 0; k < n; k++) { var t = k / n * 2 * Math.PI, x = e.rx * Math.cos(t), y = e.ry * Math.sin(t); out.push([e.c[0] + x * cr - y * sr, e.c[1] + x * sr + y * cr]); } return out; }
  function ellPts(e) { var cr = Math.cos(e.rot), sr = Math.sin(e.rot); return { C: e.c, E: [e.c[0] + e.rx * cr, e.c[1] + e.rx * sr], W: [e.c[0] - e.rx * cr, e.c[1] - e.rx * sr], N: [e.c[0] - e.ry * sr, e.c[1] + e.ry * cr], S: [e.c[0] + e.ry * sr, e.c[1] - e.ry * cr] }; }

  if (stack && wrap && $('msrLine')) setup2d();

  function setup2d() {
    // ---- buttons: Distance, Area, Ellipse, (GPS Point), Clear Last, Clear All
    var btns = {};
    ['msrLine', 'msrArea', 'msrClear'].forEach(function (id) { var b = $(id); if (!b) return; var c = b.cloneNode(true); b.parentNode.replaceChild(c, b); c.classList.remove('on'); btns[id] = c; });
    var bL = btns.msrLine, bA = btns.msrArea, bC = btns.msrClear, bar = (bL || bA).parentNode;
    var bE = bL.cloneNode(false); bE.id = 'msrEll'; bE.textContent = 'Ellipse'; bar.insertBefore(bE, bA ? bA.nextSibling : null);
    var bU = bL.cloneNode(false); bU.id = 'msrUndo'; bU.textContent = 'Clear Last';
    if (bC) { bar.insertBefore(bU, bC); bC.textContent = 'Clear All'; } else bar.appendChild(bU);
    bL.title = 'Click points along a line; double-click to finish; right-click removes the last point';
    if (bA) bA.title = 'Click around an area; double-click to finish; right-click removes the last point';
    bE.title = 'Press at the centre and drag out a circle; then drag its 4 handles to make an ellipse';
    bU.title = 'Remove the last measurement'; if (bC) bC.title = 'Clear all measurements';
    // the old tool's layers stay empty; keep them hidden
    Array.prototype.forEach.call(document.querySelectorAll('.msr-svg,.msr-lb,.msr-tip'), function (e) { e.style.display = 'none'; });

    var css = document.createElement('style');
    css.textContent =
      '.pwm-svg{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:42;overflow:visible}' +
      '.pwm-ov{position:absolute;width:0;height:0;z-index:44;pointer-events:none;transform-origin:0 0}' +
      '.pwm-ov>*{position:absolute;left:0;top:0}' +
      '.pwm-ov .mlabel{transform:translate(-50%,calc(-100% - 12px));background:#1F3444;color:#fff;padding:3px 7px;border-radius:3px;font:700 12px Arial,sans-serif;white-space:nowrap}' +
      '.pwm-ov .mpk{display:flex;align-items:center;gap:5px;white-space:nowrap;transform:translate(-5px,-50%)}' +
      '.pwm-ov .mpk i{width:10px;height:10px;border-radius:50%;border:2px solid #fff;box-shadow:0 0 0 1px rgba(0,0,0,.35);flex:none}' +
      '.pwm-ov .mpk span{font:700 11px Arial,sans-serif;color:#fff;padding:2px 6px;border-radius:3px}' +
      '.pwm-ov .mpk.hi i,.pwm-ov .mpk.hi span{background:#C62828}.pwm-ov .mpk.lo i,.pwm-ov .mpk.lo span{background:#1565C0}' +
      '.pwm-ov .pdot{width:12px;height:12px;border-radius:50%;background:#EF6B1A;border:2px solid #fff;box-shadow:0 0 0 1px #17324F;transform:translate(-50%,-50%)}' +
      '.pwm-ov.hd{pointer-events:auto;z-index:46}.pwm-ov .hdl{width:12px;height:12px;transform:translate(-50%,-50%) rotate(45deg);background:#fff;border:2px solid #EF6B1A;cursor:move;touch-action:none}' +
      '.pwm-ov .hdl.c{border-radius:50%;width:14px;height:14px;transform:translate(-50%,-50%);border-width:2.5px}.pwm-ov .hdl:hover{background:#EF6B1A;border-color:#fff}' +
      '.pwm-tip{position:absolute;left:50%;top:10px;transform:translateX(-50%);z-index:45;padding:6px 12px;border-radius:6px;background:rgba(18,22,28,.9);color:#fff;font:500 12.5px "Open Sans",Arial,sans-serif;pointer-events:none;white-space:nowrap;max-width:calc(100% - 20px);overflow:hidden;text-overflow:ellipsis}' +
      '.pwm-tip[hidden]{display:none}' +
      '.mapwrap.measuring,.mapwrap.measuring *{cursor:crosshair!important}.mapwrap.measuring .pwm-ov.hd .hdl,.mapwrap .pwm-ov.hd .hdl{cursor:move!important}' +
      // profile panel and Measurements list: the silo project's look
      '#pwm-prof{position:absolute;left:12px;bottom:44px;z-index:47;width:560px;max-width:calc(100% - 24px);background:#fff;border-radius:6px;box-shadow:0 3px 16px rgba(16,32,48,.3);border-top:3px solid #EF6B1A;padding:8px 12px 4px;display:none;color:#1d2733;font:13px Arial,sans-serif;cursor:default}' +
      '#pwm-prof.on{display:block}.mapwrap.pwm-haslog #pwm-prof{max-width:calc(100% - 370px)}' +
      '#pwm-prof .ph{display:flex;gap:10px;align-items:baseline;font-size:11.5px;color:#5a6470;margin-bottom:4px}#pwm-prof .ph b{color:#1F3444;font-size:12.5px}' +
      '#pwm-prof .ph .x{margin-left:auto;cursor:pointer;font-size:18px;line-height:1}' +
      '#pwm-prof svg{width:100%;height:auto;display:block;cursor:crosshair!important}#pwm-prof svg text{font:10px Arial;fill:#5a6470}' +
      '#pwm-prof svg .g{stroke:#e6e9ee}#pwm-prof svg .a{fill:rgba(23,50,79,.10)}#pwm-prof svg .cur{stroke:#EF6B1A;stroke-width:1.5}' +
      '#pwm-prof .pt{position:absolute;top:30px;transform:translateX(-50%);background:#1F3444;color:#fff;font-size:11px;padding:3px 6px;border-radius:3px;pointer-events:none;display:none;white-space:nowrap;text-align:center;line-height:1.35}#pwm-prof .pt b{color:#fff!important}' +
      '#pwm-prof .ps{display:flex;flex-wrap:wrap;gap:5px 16px;font-size:12px;margin-top:6px}#pwm-prof .ps span{color:#1F3444;font-weight:700}' +
      '#pwm-prof .ps em{display:block;font-style:normal;font-weight:400;font-size:9.5px;letter-spacing:.05em;text-transform:uppercase;color:#5a6470}' +
      '#pwm-prof p.small{margin:6px 0 4px;font-size:10.5px;color:#5a6470}' +
      '#pwm-log{position:absolute;right:58px;top:12px;z-index:47;width:300px;max-height:45vh;display:none;background:rgba(255,255,255,.97);border-radius:6px;box-shadow:0 2px 10px rgba(0,0,0,.25);overflow:hidden;color:#1d2733;font:13px Arial,sans-serif;cursor:default}' +
      '#pwm-log .mh{display:flex;align-items:center;gap:8px;padding:8px 10px;border-bottom:1px solid #d9dee4}#pwm-log .mh b{flex:1;color:#1F3444;font-size:10.5px;letter-spacing:.06em;text-transform:uppercase}' +
      '#pwm-log .pdfb{border:1px solid #1F3444;background:#fff;color:#1F3444;font:700 11px Arial;padding:4px 8px;border-radius:4px;cursor:pointer}' +
      '#pwm-log .csv{border:1px solid #1F3444;background:#1F3444;color:#fff;font:700 11px Arial;padding:4px 8px;border-radius:4px;cursor:pointer}' +
      '#pwm-log .mi{max-height:calc(45vh - 40px);overflow:auto}#pwm-log .it{display:flex;align-items:center;gap:8px;padding:6px 8px 6px 10px;border-bottom:1px solid #d9dee4;cursor:pointer}' +
      '#pwm-log .it:last-child{border-bottom:0}#pwm-log .it:hover{background:#f5f7fa}#pwm-log .it.sel{background:#fff4ec;box-shadow:inset 3px 0 0 #EF6B1A}' +
      '#pwm-log .it>i{width:14px;height:10px;flex:none}#pwm-log .it>i.ln{height:0;border-top:2px solid #EF6B1A}#pwm-log .it>i.ar{border:1.5px solid #EF6B1A;background:rgba(239,107,26,.15)}#pwm-log .it>i.ar.el{border-radius:50%}' +
      '#pwm-log .nm{flex:1;min-width:0}#pwm-log .nm input{width:100%;border:1px solid transparent;background:transparent;font:700 12px Arial;color:#1F3444;padding:1px 3px;margin-left:-4px;border-radius:3px;cursor:text!important}' +
      '#pwm-log .nm input:hover{border-color:#d9dee4}#pwm-log .nm input:focus{border-color:#EF6B1A;background:#fff;outline:0}' +
      '#pwm-log .nm small{display:block;color:#5a6470;font-size:10.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
      '#pwm-log .v{font:700 12px Arial;color:#1d2733;white-space:nowrap}#pwm-log .del{border:0;background:none;color:#5a6470;font-size:16px;cursor:pointer;padding:0 2px}#pwm-log .del:hover{color:#c62828}' +
      '#pwm-log *,#pwm-prof *{cursor:inherit}#pwm-log button,#pwm-log .it{cursor:pointer!important}' +
      '#pwm-pdf{position:fixed;inset:0;z-index:2147482500;background:rgba(16,32,48,.45);display:none;align-items:center;justify-content:center;font:13px Arial,sans-serif}#pwm-pdf.on{display:flex}' +
      '#pwm-pdf .card{background:#fff;border-radius:8px;border-top:3px solid #EF6B1A;box-shadow:0 10px 30px rgba(0,0,0,.35);padding:18px 20px;width:min(400px,calc(100% - 24px));color:#1d2733}' +
      '#pwm-pdf .card>b{color:#1F3444;font-size:15px}#pwm-pdf p{margin:8px 0 12px;color:#5a6470;font-size:12.5px}' +
      '#pwm-pdf label{display:block;font:700 10.5px Arial;letter-spacing:.06em;text-transform:uppercase;color:#1F3444}' +
      '#pwm-pdf input{display:block;width:100%;box-sizing:border-box;margin-top:5px;padding:8px 10px;border:1px solid #d9dee4;border-radius:4px;font:14px Arial}#pwm-pdf input:focus{border-color:#EF6B1A;outline:0}' +
      '#pwm-pdf small{display:block;margin-top:6px;color:#5a6470}#pwm-pdf .row{display:flex;align-items:center;gap:8px;margin-top:16px}#pwm-pdf .row span{flex:1;color:#EF6B1A;font-size:12px}' +
      '#pwm-pdf .row button{border:1px solid #d9dee4;background:#fff;color:#1F3444;font:700 12px Arial;padding:7px 12px;border-radius:4px;cursor:pointer}#pwm-pdf .row button.on{background:#EF6B1A;border-color:#EF6B1A;color:#fff}' +
      '@media(max-width:860px){#pwm-log{right:12px;width:min(300px,calc(100% - 24px));max-height:32vh}#pwm-prof{bottom:12px}.mapwrap.pwm-haslog #pwm-prof{max-width:calc(100% - 24px)}}';
    document.head.appendChild(css);

    var svg = document.createElementNS(NS, 'svg'); svg.setAttribute('class', 'pwm-svg'); svg.setAttribute('preserveAspectRatio', 'none'); stack.appendChild(svg);
    var ovl = document.createElement('div'); ovl.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:44'; stack.appendChild(ovl);
    var tip = document.createElement('div'); tip.className = 'pwm-tip'; tip.hidden = true; wrap.appendChild(tip);
    var prof = document.createElement('div'); prof.id = 'pwm-prof'; wrap.appendChild(prof);
    var mlog = document.createElement('div'); mlog.id = 'pwm-log';
    mlog.innerHTML = '<div class="mh"><b>Measurements</b><button type="button" class="pdfb" title="Make one branded PDF with a map, chart, numbers and GPS points for every measurement">Export PDF</button><button type="button" class="csv" title="Download every measurement, with GPS coordinates and elevations, as a CSV file">Export CSV</button></div><div class="mi"></div>';
    wrap.appendChild(mlog);
    // panels are not part of the map: no panning, no measuring from inside them
    [prof, mlog].forEach(function (el) { ['pointerdown', 'mousedown', 'touchstart', 'wheel', 'dblclick', 'click', 'contextmenu'].forEach(function (t) { el.addEventListener(t, function (e) { e.stopPropagation(); }, false); }); });

    // overlays: a 0x0 box at a map spot, kept the same size on screen at any zoom
    var OVS = [];
    function ov(cls, html, q) { var o = document.createElement('div'); o.className = 'pwm-ov' + (cls ? ' ' + cls : ''); o.innerHTML = html; ovl.appendChild(o); var r = { el: o, q: q }; OVS.push(r); place(r); return r; }
    function place(r) { if (!r.q) { r.el.style.display = 'none'; return; } var p = ft2f(r.q); r.el.style.display = ''; r.el.style.left = (p[0] * 100) + '%'; r.el.style.top = (p[1] * 100) + '%'; r.el.style.transform = 'scale(' + (1 / kk) + ')'; }
    function unov(r) { if (!r) return; r.el.remove(); var i = OVS.indexOf(r); if (i >= 0) OVS.splice(i, 1); }
    function k() { var r = stack.getBoundingClientRect(); return stack.offsetWidth ? r.width / stack.offsetWidth : 1; }
    var kk = k();

    var mode = null, pts = [], pxs = [], hover = null, down = null, live = null, ellDrag = null;
    var MLOG = [], mcount = { line: 0, area: 0, ell: 0 }, sel = null;
    var profDot = ov('', '<div class="pdot"></div>', null);

    // ---- drawing (the silo look: white halo, thin orange line, small navy crosshairs at the points)
    function draw() {
      kk = k(); var W = stack.offsetWidth || 1, H = stack.offsetHeight || 1, s = 1 / kk;
      svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); svg.innerHTML = '';
      function P(q) { var f = ft2f(q); return [f[0] * W, f[1] * H]; }
      function shape(Q, closed, fill) {
        if (!Q.length) return;
        var S = Q.map(P).map(function (p) { return p[0].toFixed(2) + ',' + p[1].toFixed(2); }).join(' ');
        var el = document.createElementNS(NS, closed && Q.length > 2 ? 'polygon' : 'polyline'); el.setAttribute('points', S);
        el.setAttribute('stroke-linejoin', 'round'); el.setAttribute('stroke-linecap', 'round');
        var halo = el.cloneNode(); halo.setAttribute('fill', closed && fill ? 'rgba(239,107,26,.12)' : 'none'); halo.setAttribute('stroke', '#fff'); halo.setAttribute('stroke-width', 3.5 * s); svg.appendChild(halo);
        el.setAttribute('fill', 'none'); el.setAttribute('stroke', '#EF6B1A'); el.setAttribute('stroke-width', 1.6 * s); svg.appendChild(el);
      }
      function cross(q, r, w) { var p = P(q); [['#fff', 3 * s], ['#17324F', w * s]].forEach(function (st) { var h = document.createElementNS(NS, 'path'); h.setAttribute('d', 'M' + (p[0] - r * s) + ' ' + p[1] + 'H' + (p[0] + r * s) + 'M' + p[0] + ' ' + (p[1] - r * s) + 'V' + (p[1] + r * s)); h.setAttribute('stroke', st[0]); h.setAttribute('stroke-width', st[1]); svg.appendChild(h); }); }
      MLOG.forEach(function (m) { var Q = m.type === 'ell' ? ellRing(m.ell) : m.P; shape(Q, m.type !== 'line', true); if (m.type !== 'ell') m.P.forEach(function (q) { cross(q, 4, 1); }); });
      if (mode && mode !== 'ell' && pts.length) {
        var Q = pts.concat(hover ? [hover] : []);
        shape(Q, mode === 'area', true); pts.forEach(function (q) { cross(q, 4, 1); }); if (hover) cross(hover, 7, 1.2);
      }
      if (ellDrag && ellDrag.e) shape(ellRing(ellDrag.e), true, true);
      OVS.forEach(place);
      liveLabel();
    }
    function liveLabel() {
      var Q = mode && mode !== 'ell' ? pts.concat(hover ? [hover] : []) : null;
      if (ellDrag && ellDrag.e) { var a = areaOf(ellRing(ellDrag.e)); setLive(num(a) + ' sq ft (' + num(a / 43560, 2) + ' ac)', ellDrag.e.c); return; }
      if (!Q || !Q.length) { setLive(null); return; }
      if (mode === 'area') { if (Q.length < 3) { setLive(null); return; } var A = areaOf(Q); setLive(num(A) + ' sq ft (' + num(A / 43560, 2) + ' ac)', interior(Q)); }
      else { if (Q.length < 2) { setLive(null); return; } setLive(num(lenOf(Q), 1) + ' ft', Q[Q.length - 1]); }
    }
    function setLive(t, q) { if (!t) { if (live) { unov(live); live = null; } return; } if (!live) live = ov('', '<div class="mlabel"></div>', q); live.q = q; live.el.firstChild.textContent = t; place(live); }
    function interior(Q) { var c = centroid(Q); if (inside(c, Q)) return c; var b = bbox(Q), best = null, bd = Infinity; for (var i = 1; i < 12; i++) for (var j = 1; j < 12; j++) { var q = [b[0] + (b[2] - b[0]) * i / 12, b[1] + (b[3] - b[1]) * j / 12]; if (inside(q, Q)) { var d = dist(q, c); if (d < bd) { bd = d; best = q; } } } return best || Q[0]; }

    // ---- tools
    function setMode(m) {
      if (m) loadDem();
      pts = []; pxs = []; hover = null; ellDrag = null; setLive(null);
      mode = m || null;
      bL.classList.toggle('on', mode === 'line'); if (bA) bA.classList.toggle('on', mode === 'area'); bE.classList.toggle('on', mode === 'ell');
      wrap.classList.toggle('measuring', !!mode);
      tip.hidden = !mode;
      tip.textContent = mode === 'area' ? 'Area: click around the area; double-click to finish. Right-click removes the last point.'
        : mode === 'line' ? 'Distance: click along a line; double-click to finish. Right-click removes the last point.'
        : mode === 'ell' ? 'Ellipse: press at the centre and drag out a circle; then drag its handles to make an ellipse.' : '';
      if (mode) closeProf();
      draw();
    }
    function pick(m) {
      var on = mode !== m;
      if (on && window.__pwPick && window.__pwPick.on2d) { var g = document.querySelector('.pw-gps-b'); if (g) g.click(); }
      setMode(on ? m : null);
    }
    bL.addEventListener('click', function () { pick('line'); });
    if (bA) bA.addEventListener('click', function () { pick('area'); });
    bE.addEventListener('click', function () { pick('ell'); });
    if (bC) bC.addEventListener('click', function () { setMode(null); clearAll(); });
    bU.addEventListener('click', function () {
      if (mode) { setMode(null); return; }
      var m = MLOG[MLOG.length - 1]; if (!m) return;
      mDel(m); mcount[m.type] = Math.max(0, mcount[m.type] - 1); if (!MLOG.length) closeProf();
    });
    var gb = document.querySelector('.pw-gps-b');
    if (gb) gb.addEventListener('click', function () { setTimeout(function () { if (mode && window.__pwPick && window.__pwPick.on2d) setMode(null); }, 0); });
    Array.prototype.forEach.call(document.querySelectorAll('.mch'), function (b) { b.addEventListener('click', function () { if (mode) setMode(null); }); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && mode && !(e.target && e.target.closest && e.target.closest('#pwm-pdf,#pwm-log'))) setMode(null); });
    window.__pwMeasure2d = { off: function () { if (mode) setMode(null); }, get on() { return !!mode; } };

    function inUi(t) { return t && t.closest && t.closest('.ah-tools,.qv-tools,.zoom,#pw-gps,#pwm-prof,#pwm-log,.pwm-ov.hd,button,a,input,select,label'); }
    function at(e) { var r = stack.getBoundingClientRect(); return f2ft([(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]); }

    wrap.addEventListener('pointerdown', function (e) {
      down = null; if (!mode || !e.isPrimary || e.button !== 0 || inUi(e.target)) return;
      if (mode === 'ell') {   // press at the centre, drag out a circle (the map must not pan)
        e.stopPropagation(); e.preventDefault();
        ellDrag = { c: at(e), e: null, id: e.pointerId };
        try { wrap.setPointerCapture(e.pointerId); } catch (x) {}
        return;
      }
      down = { x: e.clientX, y: e.clientY };
    }, true);
    wrap.addEventListener('pointermove', function (e) {
      if (ellDrag) { var q = at(e), r = dist(q, ellDrag.c); ellDrag.e = r > 0.5 ? { c: ellDrag.c, rx: r, ry: r, rot: 0 } : null; e.stopPropagation(); draw(); return; }
      if (mode && mode !== 'ell' && pts.length && e.pointerType === 'mouse') { hover = at(e); draw(); }
    }, true);
    wrap.addEventListener('pointerup', function (e) {
      if (ellDrag) {
        var d = ellDrag; ellDrag = null; e.stopPropagation(); try { wrap.releasePointerCapture(e.pointerId); } catch (x) {}
        if (d.e && d.e.rx * kk * (stack.offsetWidth / (dist(f2ft([0, 0.5]), f2ft([1, 0.5])) || 1)) > 4) { setMode(null); finishShape('ell', null, d.e); } else draw();
        return;
      }
      if (!mode || mode === 'ell' || !down || e.button !== 0) { down = null; return; }
      var dd = Math.hypot(e.clientX - down.x, e.clientY - down.y); down = null; if (dd > 5) return;
      var q = at(e), f = ft2f(q); if (f[0] < 0 || f[0] > 1 || f[1] < 0 || f[1] > 1) return;
      // clicking the first point closes an area
      if (mode === 'area' && pts.length > 2 && Math.hypot(e.clientX - pxs[0][0], e.clientY - pxs[0][1]) < 10) { finish(); return; }
      pts.push(q); pxs.push([e.clientX, e.clientY]); draw();
    }, true);
    wrap.addEventListener('click', function (e) { if (mode && !inUi(e.target)) { e.stopPropagation(); e.preventDefault(); } }, true);
    wrap.addEventListener('dblclick', function (e) { if (!mode || inUi(e.target)) return; e.stopPropagation(); e.preventDefault(); if (mode !== 'ell') finish(); }, true);
    wrap.addEventListener('contextmenu', function (e) {
      if (!mode || inUi(e.target)) return; e.preventDefault(); e.stopPropagation();
      if (pts.length) { pts.pop(); pxs.pop(); draw(); }
    }, true);
    wrap.addEventListener('pointerleave', function () { if (hover) { hover = null; draw(); } });

    function finish() {
      // the two clicks of a double-click each add a point: drop the repeat
      while (pxs.length > 1 && Math.hypot(pxs[pxs.length - 1][0] - pxs[pxs.length - 2][0], pxs[pxs.length - 1][1] - pxs[pxs.length - 2][1]) < 6) { pts.pop(); pxs.pop(); }
      var type = mode, P = pts.slice();
      if (P.length < 2 || (type === 'area' && P.length < 3)) return;
      setMode(null);
      finishShape(type, P, null);
    }
    function finishShape(type, P, e) {
      var m = { type: type, P: P, ell: e, name: (type === 'area' ? 'Area ' : type === 'ell' ? 'Ellipse ' : 'Distance ') + (++mcount[type]), st: null };
      m.lab = ov('', '<div class="mlabel"></div>', null);
      loadDem().then(function () { m.st = stats(m); mGeo(m); mRow(m); if (MLOG.indexOf(m) >= 0 && sel === m) showPanel(m); });
      mlogAdd(m);
    }

    // ---- numbers
    function ring(m) { return m.type === 'ell' ? ellRing(m.ell) : m.P; }
    function stats(m) {
      if (!dem) return null;
      if (m.type === 'line') {
        var L = lenOf(m.P), N = Math.min(400, Math.max(60, Math.round(L / 2))), S = [];
        for (var i = 0; i <= N; i++) { var q = along(m.P, i / N); S.push({ d: L * i / N, q: q, z: zAt(q) }); }
        var v = S.filter(function (p) { return p.z != null; }); if (v.length < 2) return { samples: S, L: L };
        var up = 0, dn = 0, maxSl = 0;
        for (var a = 1; a < v.length; a++) { var dz = v[a].z - v[a - 1].z; if (dz > 0) up += dz; else dn -= dz; }
        for (var b = 0, j = 0; b < v.length; b++) { while (j < v.length - 1 && v[j].d - v[b].d < 10) j++; if (v[j].d - v[b].d >= 10) maxSl = Math.max(maxSl, Math.abs(v[j].z - v[b].z) / (v[j].d - v[b].d)); }
        var zz = v.map(function (p) { return p.z; }), z0 = v[0].z, z1 = v[v.length - 1].z;
        return { samples: S, L: L, start: z0, end: z1, low: Math.min.apply(null, zz), high: Math.max.apply(null, zz), climb: up, descent: dn,
          avgSlope: Math.abs(z1 - z0) / (v[v.length - 1].d - v[0].d || 1) * 100, steep: maxSl * 100 };
      }
      var R = ring(m), bb = bbox(R), sf = areaOf(R), step = Math.max(1, Math.sqrt(sf / 12000)), zs = [], hiZ = -Infinity, loZ = Infinity, hiQ = null, loQ = null;
      for (var y = bb[1] + step / 2; y <= bb[3]; y += step) for (var x = bb[0] + step / 2; x <= bb[2]; x += step) {
        var p = [x, y]; if (!inside(p, R)) continue; var z = zAt(p); if (z == null) continue;
        zs.push(z); if (z > hiZ) { hiZ = z; hiQ = p; } if (z < loZ) { loZ = z; loQ = p; }
      }
      if (zs.length < 3) return { sf: sf };
      var lo = loZ, hi = hiZ, mean = zs.reduce(function (s, z) { return s + z; }, 0) / zs.length, cell = sf / zs.length;
      var vol = zs.reduce(function (s, z) { return s + (z - lo); }, 0) * cell / 27;
      return { sf: sf, zs: zs, low: lo, high: hi, mean: mean, vol: vol, loQ: loQ, hiQ: hiQ };
    }

    // ---- panel: elevation profile (line) or area elevations
    var PROF = null;
    function closeProf() { prof.className = ''; prof.innerHTML = ''; profDot.q = null; place(profDot); PROF = null; }
    var RAMP = ['#1a9641', '#a6d96a', '#ffffbf', '#fdae61', '#d7191c'];
    function showPanel(m) {
      var st = m.st; prof.className = 'on'; PROF = m;
      if (!dem) { prof.innerHTML = '<div class="ph"><b>' + (m.type === 'line' ? 'Elevation Profile' : 'Area Elevations') + '</b><span class="x">&times;</span></div><p class="small">Loading the elevations…</p>'; prof.querySelector('.x').onclick = closeProf; return; }
      if (m.type === 'line') {
        if (!st || st.low == null) { prof.innerHTML = '<div class="ph"><b>Elevation Profile</b><span class="x">&times;</span></div><p class="small">No elevation data along this line. Draw it over the mapped area.</p>'; prof.querySelector('.x').onclick = closeProf; return; }
        var S = st.samples, L = st.L, lo = st.low, hi = st.high, pad = Math.max((hi - lo) * 0.12, 1); lo -= pad; hi += pad;
        var W = 520, H = 150, l = 44, r = 10, t = 10, b = 24;
        var X = function (d) { return l + (d / L) * (W - l - r); }, Y = function (z) { return t + (1 - (z - lo) / (hi - lo)) * (H - t - b); };
        var tick = (function () { var s = (hi - lo) / 4, mm = Math.pow(10, Math.floor(Math.log10(s))); return [1, 2, 5, 10].map(function (x) { return x * mm; }).find(function (x) { return x >= s; }) || s; })();
        var grid = '';
        for (var z = Math.ceil(lo / tick) * tick; z <= hi; z += tick) grid += '<line x1="' + l + '" x2="' + (W - r) + '" y1="' + Y(z) + '" y2="' + Y(z) + '" class="g"/><text x="' + (l - 5) + '" y="' + (Y(z) + 3.5) + '" text-anchor="end">' + num(z, tick < 1 ? 1 : 0) + '</text>';
        grid += '<text x="' + l + '" y="' + (H - 6) + '">0 ft</text><text x="' + (W - r) + '" y="' + (H - 6) + '" text-anchor="end">' + num(L) + ' ft</text>';
        var dp = '', on = false, first = null, last = null;
        S.forEach(function (p) { if (p.z == null) { on = false; return; } dp += (on ? 'L' : 'M') + X(p.d).toFixed(1) + ',' + Y(p.z).toFixed(1); on = true; first = first || p; last = p; });
        var series = '<path d="' + dp + 'L' + X(last.d) + ',' + (H - b) + 'L' + X(first.d) + ',' + (H - b) + 'Z" class="a"/><path d="' + dp + '" fill="none" stroke="#17324F" stroke-width="2"/>';
        var sg = function (v) { return (v >= 0 ? '+' : '−') + num(Math.abs(v), 1); };
        var ps = [['Start', num(st.start, 1) + ' ft'], ['End', num(st.end, 1) + ' ft'], ['Net change', sg(st.end - st.start) + ' ft'], ['Lowest', num(st.low, 1) + ' ft'], ['Highest', num(st.high, 1) + ' ft'],
          ['Climb / descent', '+' + num(st.climb, 1) + ' / −' + num(st.descent, 1) + ' ft'], ['Average slope', num(st.avgSlope, 1) + '%'], ['Steepest (over 10 ft)', num(st.steep, 0) + '%']];
        prof.innerHTML = '<div class="ph"><b>Elevation Profile</b><span>' + esc(m.name) + ' · ' + num(L, 1) + ' ft line</span><span class="x" title="Close">&times;</span></div>' +
          '<svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none">' + grid + series + '<line class="cur" y1="' + t + '" y2="' + (H - b) + '" x1="-9" x2="-9"/></svg>' +
          '<div class="pt"></div><div class="ps">' + ps.map(function (p) { return '<span><em>' + p[0] + '</em>' + p[1] + '</span>'; }).join('') + '</div>' +
          '<p class="small">Ground elevations in feet from ' + ESRC + '. Point at the chart to find a spot on the map.</p>';
        prof.querySelector('.x').onclick = closeProf;
        var sv = prof.querySelector('svg'), cur = sv.querySelector('.cur'), te = prof.querySelector('.pt');
        sv.onmousemove = function (e) {
          var bx = sv.getBoundingClientRect(), x = (e.clientX - bx.left) / bx.width * W, d = Math.min(Math.max((x - l) / (W - l - r), 0), 1) * L;
          var p = S.reduce(function (a, q) { return Math.abs(q.d - d) < Math.abs(a.d - d) ? q : a; });
          cur.setAttribute('x1', X(p.d)); cur.setAttribute('x2', X(p.d)); profDot.q = p.q; place(profDot);
          te.style.display = 'block'; te.style.left = (X(p.d) / W * 100) + '%';
          te.innerHTML = num(p.d) + ' ft' + (p.z == null ? '' : '<br><b>' + num(p.z, 1) + ' ft</b>');
        };
        sv.onmouseleave = function () { profDot.q = null; place(profDot); te.style.display = 'none'; cur.setAttribute('x1', -9); cur.setAttribute('x2', -9); };
        return;
      }
      var sf = areaOf(ring(m));
      if (!st || st.low == null) { prof.innerHTML = '<div class="ph"><b>Area Elevations</b><span class="x">&times;</span></div><p class="small">No elevation data inside this area. Draw it over the mapped area.</p>'; prof.querySelector('.x').onclick = closeProf; return; }
      var NB = 24, hist = []; for (var i = 0; i < NB; i++) hist.push(0);
      st.zs.forEach(function (z) { hist[Math.min(NB - 1, Math.floor((z - st.low) / ((st.high - st.low) || 1) * NB))]++; });
      var mx = Math.max.apply(null, hist), W2 = 520, H2 = 90;
      var bars = hist.map(function (n, k2) { return '<rect x="' + (k2 / NB * W2 + 1) + '" y="' + (H2 - 16 - n / mx * (H2 - 22)) + '" width="' + (W2 / NB - 2) + '" height="' + (n / mx * (H2 - 22)) + '" fill="' + RAMP[Math.min(4, Math.floor(k2 / NB * 5))] + '"/>'; }).join('');
      prof.innerHTML = '<div class="ph"><b>Area Elevations</b><span>' + esc(m.name) + ' · ' + num(sf) + ' sq ft (' + num(sf / 43560, 2) + ' ac)</span><span class="x" title="Close">&times;</span></div>' +
        '<svg viewBox="0 0 ' + W2 + ' ' + H2 + '" preserveAspectRatio="none">' + bars + '<text x="2" y="' + (H2 - 3) + '">' + num(st.low, 1) + ' ft</text><text x="' + (W2 - 2) + '" y="' + (H2 - 3) + '" text-anchor="end">' + num(st.high, 1) + ' ft</text></svg>' +
        '<div class="ps">' + [['Lowest', num(st.low, 1) + ' ft'], ['Highest', num(st.high, 1) + ' ft'], ['Mean', num(st.mean, 1) + ' ft'], ['Relief', num(st.high - st.low, 1) + ' ft'], ['Volume above lowest point', num(st.vol) + ' CY']]
          .map(function (p) { return '<span><em>' + p[0] + '</em>' + p[1] + '</span>'; }).join('') + '</div>' +
        '<p class="small">Ground elevations in feet from ' + ESRC + '. The volume is the material above a flat base at the lowest point inside the area: a quick estimate, not a measured quantity.</p>';
      prof.querySelector('.x').onclick = closeProf;
    }

    // ---- Measurements list
    function mVal(m) { return m.type === 'line' ? num(m.len, 1) + ' ft' : num(m.sf / 43560, 2) + ' ac'; }
    function mSub(m) {
      var s = m.st; if (!s) return dem ? 'No elevation data' : 'Loading elevations…'; if (s.low == null) return 'No elevation data';
      return m.type === 'line' ? 'Net ' + (s.end - s.start >= 0 ? '+' : '−') + num(Math.abs(s.end - s.start), 1) + ' ft · Avg slope ' + num(s.avgSlope, 1) + '%'
        : num(m.sf) + ' sq ft · ' + num(s.vol) + ' CY above low point';
    }
    function mLabel(m) { m.lab.el.firstChild.textContent = m.name + ': ' + mVal(m); }
    function pt(q, lab, d) { var l = ft2ll(q); return { lon: l[0], lat: l[1], z: zAt(q), d: d || 0, lab: lab, q: q }; }
    function mGeo(m) {
      if (m.type === 'ell') {
        var e = m.ell, p = ellPts(e);
        m.verts = [pt(e.c, 'Center'), pt(p.E, 'Axis end 1'), pt(p.N, 'Axis end 2'), pt(p.W, 'Axis end 3'), pt(p.S, 'Axis end 4')];
        m.axes = { major: 2 * Math.max(e.rx, e.ry), minor: 2 * Math.min(e.rx, e.ry) };
        m.lab.q = e.c;
      } else {
        var a = 0; m.verts = m.P.map(function (q, i) { if (i) a += dist(m.P[i - 1], q); return pt(q, null, a); });
        m.lab.q = m.type === 'line' ? m.P[m.P.length - 1] : interior(m.P);
      }
      var R = ring(m);
      m.len = m.type === 'line' ? lenOf(m.P) : lenOf(R, true);
      m.sf = m.type === 'line' ? null : areaOf(R);
      (m.pk || []).forEach(unov); m.pk = []; delete m.hi; delete m.lo;
      var st = m.st;
      if (m.type !== 'line' && st && st.hiQ) [['hi', st.hiQ, st.high, 'High'], ['lo', st.loQ, st.low, 'Low']].forEach(function (a2) {
        m.pk.push(ov('', '<div class="mpk ' + a2[0] + '"><i></i><span>' + a2[3] + ' ' + num(a2[2], 1) + ' ft</span></div>', a2[1]));
        var l = ft2ll(a2[1]); m[a2[0]] = { lat: l[1], lon: l[0], z: a2[2] };
      });
      place(m.lab); draw();
    }
    function mRow(m) {
      m.row.querySelector('.v').textContent = mVal(m);
      m.row.querySelector('small').textContent = mSub(m) + (m.axes ? ' · ' + num(m.axes.major, 1) + ' × ' + num(m.axes.minor, 1) + ' ft' : '');
      mLabel(m);
    }
    function mShow(m) { sel = m; MLOG.forEach(function (x) { x.row.classList.toggle('sel', x === m); }); showPanel(m); }
    function mlogAdd(m) {
      m.st = stats(m); mGeo(m);
      var row = document.createElement('div'); row.className = 'it';
      row.innerHTML = '<i class="' + (m.type === 'line' ? 'ln' : m.type === 'ell' ? 'ar el' : 'ar') + '"></i><div class="nm"><input value="' + esc(m.name) + '" title="Click to show its chart and rename it" maxlength="60"><small></small></div><span class="v"></span><button type="button" class="del" title="Delete this measurement">&times;</button>';
      m.row = row;
      var inp = row.querySelector('input');
      inp.oninput = function () { m.name = inp.value.trim() || m.name; mLabel(m); if (PROF === m) { var h = prof.querySelector('.ph span'); if (h) h.textContent = h.textContent.replace(/^[^·]*·/, m.name + ' ·'); } };
      inp.onkeydown = function (e) { e.stopPropagation(); if (e.key === 'Enter') inp.blur(); };
      inp.onclick = function (e) { e.stopPropagation(); if (!m.row.classList.contains('sel') || !prof.classList.contains('on')) mShow(m); };
      row.querySelector('.del').onclick = function (e) { e.stopPropagation(); mDel(m); };
      row.onclick = function () { mShow(m); };
      mlog.querySelector('.mi').appendChild(row);
      MLOG.push(m); mRow(m);
      if (m.type === 'ell') ellHandles(m);
      mShow(m); mlogPlace();
      row.scrollIntoView({ block: 'nearest' });
    }
    function mDel(m) {
      unov(m.lab); (m.pk || []).forEach(unov); (m.hd || []).forEach(unov); m.row.remove();
      MLOG.splice(MLOG.indexOf(m), 1);
      if (PROF === m) closeProf(); if (sel === m) sel = null;
      mlogPlace(); draw();
    }
    function clearAll() { MLOG.slice().forEach(mDel); mcount.line = mcount.area = mcount.ell = 0; closeProf(); }
    function mlogPlace() { mlog.style.display = MLOG.length ? 'block' : 'none'; wrap.classList.toggle('pwm-haslog', MLOG.length > 0); }

    // ---- ellipse handles: drag an axis end to reshape, the centre to move it
    function ellHandles(m) {
      var p = ellPts(m.ell);
      m.hd = ['E', 'N', 'W', 'S', 'C'].map(function (key) {
        var h = ov('hd', '<div class="hdl' + (key === 'C' ? ' c' : '') + '" title="' + (key === 'C' ? 'Drag to move the ellipse' : 'Drag to reshape the ellipse') + '"></div>', p[key]);
        var hd = h.el.firstChild;
        hd.addEventListener('pointerdown', function (e) {
          if (e.button !== 0) return; e.stopPropagation(); e.preventDefault();
          try { hd.setPointerCapture(e.pointerId); } catch (x) {}
          var mv = function (ev) {
            ev.stopPropagation(); var q = at(ev), e0 = m.ell, e1 = { c: e0.c, rx: e0.rx, ry: e0.ry, rot: e0.rot };
            var d = Math.max(0.3, dist(q, e0.c)), a = Math.atan2(q[1] - e0.c[1], q[0] - e0.c[0]);
            if (key === 'C') e1.c = q; else if (key === 'E') { e1.rx = d; e1.rot = a; } else if (key === 'W') { e1.rx = d; e1.rot = a + Math.PI; }
            else if (key === 'N') { e1.ry = d; e1.rot = a - Math.PI / 2; } else { e1.ry = d; e1.rot = a + Math.PI / 2; }
            m.ell = e1; var pp = ellPts(e1); m.hd.forEach(function (o, i) { o.q = pp[['E', 'N', 'W', 'S', 'C'][i]]; });
            m.sf = areaOf(ellRing(e1)); m.lab.q = e1.c; mLabel(m); draw();
          };
          var upf = function (ev) {
            hd.removeEventListener('pointermove', mv); hd.removeEventListener('pointerup', upf); hd.removeEventListener('pointercancel', upf);
            ev.stopPropagation(); m.st = stats(m); mGeo(m); mRow(m); mShow(m);
          };
          hd.addEventListener('pointermove', mv); hd.addEventListener('pointerup', upf); hd.addEventListener('pointercancel', upf);
        });
        ['click', 'dblclick', 'contextmenu'].forEach(function (t) { hd.addEventListener(t, function (e) { e.stopPropagation(); e.preventDefault(); }); });
        return h;
      });
    }

    // zooming changes the scale: keep lines, labels and markers the same size on screen
    var prev = window.__meScale; window.__meScale = function (sc) { if (prev) prev(sc); draw(); };
    setInterval(function () { if (Math.abs(k() - kk) > 0.001) draw(); }, 200);
    window.addEventListener('resize', function () { setTimeout(draw, 50); });

    // ---- CSV
    mlog.querySelector('.csv').onclick = function () {
      var r = function (v, d) { return v == null || isNaN(v) ? '' : (+v).toFixed(d == null ? 1 : d); };
      var H = ['Measurement', 'Type', 'Elevation Source', 'Length / Perimeter (ft)', 'Area (sq ft)', 'Area (acres)', 'Start Elev (ft)', 'End Elev (ft)', 'Net Change (ft)',
        'Lowest (ft)', 'Highest (ft)', 'Mean (ft)', 'Relief (ft)', 'Climb (ft)', 'Descent (ft)', 'Avg Slope (%)', 'Steepest Slope over 10 ft (%)', 'Volume Above Lowest Point (CY)',
        'Point #', 'Latitude', 'Longitude', 'Point Elevation (ft)', 'Distance Along (ft)'];
      var qt = function (s) { s = String(s); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
      var rows = [H];
      MLOG.forEach(function (m) {
        var s = m.st || {}, line = m.type === 'line', tn = line ? 'Distance' : m.type === 'ell' ? 'Ellipse' : 'Area';
        m.verts.forEach(function (v, i) {
          rows.push([m.name, tn, ESRC, r(m.len), line ? '' : r(m.sf, 0), line ? '' : r(m.sf / 43560, 3),
            line ? r(s.start) : '', line ? r(s.end) : '', line && s.start != null ? r(s.end - s.start) : '', r(s.low), r(s.high), line ? '' : r(s.mean), s.high != null ? r(s.high - s.low) : '',
            line ? r(s.climb) : '', line ? r(s.descent) : '', line ? r(s.avgSlope) : '', line ? r(s.steep, 0) : '', line ? '' : r(s.vol, 0),
            v.lab || i + 1, v.lat.toFixed(7), v.lon.toFixed(7), r(v.z, 2), line ? r(v.d) : '']);
        });
        [['hi', 'Highest point'], ['lo', 'Lowest point']].forEach(function (a) { var p = m[a[0]]; if (p) rows.push([m.name, tn, ESRC, r(m.len), r(m.sf, 0), r(m.sf / 43560, 3), '', '', '', r(s.low), r(s.high), r(s.mean), r(s.high - s.low), '', '', '', '', r(s.vol, 0), a[1], p.lat.toFixed(7), p.lon.toFixed(7), r(p.z, 2), '']); });
      });
      var blob = new Blob(['﻿' + rows.map(function (x) { return x.map(qt).join(','); }).join('\r\n')], { type: 'text/csv' });
      var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'peaceful_waters_measurements.csv'; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
    };

    // ---- PDF: every measurement in one branded PDF (map crop, chart, numbers, GPS points), signed with a name and a timestamp
    var dlg = document.createElement('div'); dlg.id = 'pwm-pdf';
    dlg.innerHTML = '<div class="card"><b>Measurement Report (PDF)</b><p>Every measurement in the list goes into one PDF: a map of each one, its elevation chart, its numbers and the GPS position of every point.</p>' +
      '<label>Measurements drawn by<input id="pwmName" maxlength="60" placeholder="Your name"></label><small id="pwmWhen"></small>' +
      '<div class="row"><span id="pwmMsg"></span><button type="button" id="pwmCancel">Cancel</button><button type="button" class="on" id="pwmGo">Create PDF</button></div></div>';
    document.body.appendChild(dlg);
    var nameIn = $('pwmName');
    try { nameIn.value = localStorage.getItem('novakgs-report-name') || ''; } catch (e) {}
    var stamp = function () { return new Date().toLocaleString('en-US', { year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }); };
    mlog.querySelector('.pdfb').onclick = function () { if (!MLOG.length) return; $('pwmWhen').textContent = 'Timestamp: ' + stamp(); $('pwmMsg').textContent = ''; dlg.classList.add('on'); nameIn.focus(); };
    $('pwmCancel').onclick = function () { dlg.classList.remove('on'); };
    dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.classList.remove('on'); });
    nameIn.onkeydown = function (e) { if (e.key === 'Enter') $('pwmGo').click(); if (e.key === 'Escape') dlg.classList.remove('on'); };

    // "Prepared for": the brokerage logos the listing page itself shows (UC Hunting Properties, UC Midwest Lifestyle Properties)
    var CLIENT = 'UC Hunting Properties  |  United Country Midwest Lifestyle Properties';
    function ucLogos() {
      var seen = {}, out = [];
      Array.prototype.forEach.call(document.querySelectorAll('img'), function (im) {
        var t = (im.alt || '') + ' ' + (im.title || '') + ' ' + (im.getAttribute('src') || '');
        if (!/united\s*country|\buc\b|uchp|ucmlp|uc[-_ ]?hunting|hunting\s*properties|lifestyle/i.test(t) || /novak/i.test(t) || /agent|headshot|travis/i.test(t)) return;
        var src = im.currentSrc || im.src; if (!src || seen[src]) return; seen[src] = 1; out.push(src);
      });
      return out.slice(0, 2);
    }
    // a logo as a JPEG on white, or on navy when it is a light logo made for a dark header
    function logoJpg(img) {
      if (!img) return null;
      var w0 = img.naturalWidth || 600, h0 = img.naturalHeight || 200, kz = Math.min(1, 600 / w0), c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(w0 * kz)); c.height = Math.max(1, Math.round(h0 * kz)); var x = c.getContext('2d');
      x.drawImage(img, 0, 0, c.width, c.height);
      var light = false;
      try { var d = x.getImageData(0, 0, c.width, c.height).data, n = 0, lt = 0, clear = 0; for (var i = 0; i < d.length; i += 16) { if (d[i + 3] < 40) { clear++; continue; } if (d[i + 3] > 128) { n++; if (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2] > 190) lt++; } }
        light = clear > d.length / 16 * 0.1 && n > 0 && lt / n > 0.4; } catch (e) { return null; }
      var o = document.createElement('canvas'); o.width = c.width; o.height = c.height; var y = o.getContext('2d');
      y.fillStyle = light ? '#17324F' : '#fff'; y.fillRect(0, 0, o.width, o.height); y.drawImage(c, 0, 0);
      return { data: o.toDataURL('image/jpeg', 0.92), w: o.width, h: o.height, light: light };
    }
    function loadScript(src) { return new Promise(function (ok, no) { var s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.appendChild(s); }); }
    function loadImg(src) { return new Promise(function (ok) { var i = new Image(); i.onload = function () { ok(i); }; i.onerror = function () { ok(null); }; i.src = src; }); }
    function toJpg(img, maxW) { if (!img) return null; var kz = Math.min(1, maxW / img.naturalWidth), c = document.createElement('canvas');
      c.width = Math.round(img.naturalWidth * kz); c.height = Math.round(img.naturalHeight * kz); var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
      return { data: c.toDataURL('image/jpeg', 0.92), w: c.width, h: c.height }; }
    var plain = function (s) { return String(s == null ? '' : s).replace(/[−–—]/g, '-').replace(/×/g, 'x').replace(/±/g, '+/-').replace(/·/g, '-'); };
    var r1 = function (v, d) { return v == null || isNaN(v) ? '-' : num(v, d == null ? 1 : d); };
    var sgn = function (v) { return v == null || isNaN(v) ? '-' : (v >= 0 ? '+' : '-') + num(Math.abs(v), 1); };

    // the map under a measurement: every visible picture layer on the map, cropped to the shape, with its points,
    // high/low spots, name and a scale bar on top
    function visibleIn(el) { for (var e = el; e && e !== stack; e = e.parentElement) { var cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden') return 0; } return 1; }
    function opac(el) { var o = 1; for (var e = el; e && e !== stack.parentElement; e = e.parentElement) o *= parseFloat(getComputedStyle(e).opacity) || 0; return o; }
    function clean(el) { try { var c = document.createElement('canvas'); c.width = c.height = 1; var x = c.getContext('2d'); x.drawImage(el, 0, 0, 1, 1); x.getImageData(0, 0, 1, 1); return true; } catch (e) { return false; } }
    function snapMap(m) {
      var W = stack.offsetWidth, H = stack.offsetHeight, sr = stack.getBoundingClientRect(), kz = sr.width / W;
      var R = ring(m), F = R.map(function (q) { var f = ft2f(q); return [f[0] * W, f[1] * H]; });
      var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; F.forEach(function (p) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); });
      var mg = Math.max(12, 0.08 * Math.max(x1 - x0, y1 - y0)); x0 -= mg; x1 += mg; y0 -= mg; y1 += mg;
      var ASP = 532 / 300, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, w = x1 - x0, h = y1 - y0; if (w / h < ASP) w = h * ASP; else h = w / ASP;
      var ox = cx - w / 2, oy = cy - h / 2, sc = 1500 / w;
      var c = document.createElement('canvas'); c.width = 1500; c.height = Math.round(h * sc);
      var ctx = c.getContext('2d'); ctx.imageSmoothingQuality = 'high'; ctx.fillStyle = '#e6e6e6'; ctx.fillRect(0, 0, c.width, c.height);
      Array.prototype.forEach.call(stack.querySelectorAll('img,canvas'), function (el) {
        if ((el.tagName === 'IMG' && !(el.complete && el.naturalWidth)) || (el.tagName === 'CANVAS' && !el.width) || !visibleIn(el)) return;
        var o = opac(el); if (o < 0.02 || !clean(el)) return;
        var b = el.getBoundingClientRect(), lx = (b.left - sr.left) / kz, ly = (b.top - sr.top) / kz, lw = b.width / kz, lh = b.height / kz;
        if (lx > ox + w || ly > oy + h || lx + lw < ox || ly + lh < oy || !lw || !lh) return;
        var nw = el.naturalWidth || el.width, nh = el.naturalHeight || el.height;
        var ix0 = Math.max(ox, lx), iy0 = Math.max(oy, ly), ix1 = Math.min(ox + w, lx + lw), iy1 = Math.min(oy + h, ly + lh);
        ctx.globalAlpha = Math.min(1, o);
        try { ctx.drawImage(el, (ix0 - lx) / lw * nw, (iy0 - ly) / lh * nh, (ix1 - ix0) / lw * nw, (iy1 - iy0) / lh * nh, (ix0 - ox) * sc, (iy0 - oy) * sc, (ix1 - ix0) * sc, (iy1 - iy0) * sc); } catch (e) {}
      });
      ctx.globalAlpha = 1;
      var px = function (q) { var f = ft2f(q); return [(f[0] * W - ox) * sc, (f[1] * H - oy) * sc]; };
      // the shape itself
      ctx.beginPath(); R.forEach(function (q, i) { var p = px(q); if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); }); if (m.type !== 'line') ctx.closePath();
      if (m.type !== 'line') { ctx.fillStyle = 'rgba(239,107,26,.15)'; ctx.fill(); }
      ctx.lineJoin = 'round'; ctx.lineWidth = 7; ctx.strokeStyle = '#fff'; ctx.stroke(); ctx.lineWidth = 3.5; ctx.strokeStyle = '#EF6B1A'; ctx.stroke();
      var tag = function (x, y, text, bg, left) { ctx.font = 'bold 17px Arial'; var tw = ctx.measureText(text).width + 14, bx = left ? x - tw - 12 : x + 12;
        ctx.fillStyle = bg; ctx.fillRect(bx, y - 13, tw, 26); ctx.fillStyle = '#fff'; ctx.fillText(text, bx + 7, y + 6); };
      (m.verts || []).forEach(function (v, i) { var p = px(v.q);
        var t = m.type === 'ell' ? (v.lab === 'Center' ? 'C' : v.lab.slice(-1)) : String(i + 1);
        ctx.beginPath(); ctx.arc(p[0], p[1], 13, 0, 7); ctx.fillStyle = '#17324F'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#fff'; ctx.stroke();
        ctx.fillStyle = '#fff'; ctx.font = 'bold 15px Arial'; ctx.textAlign = 'center'; ctx.fillText(t, p[0], p[1] + 5); ctx.textAlign = 'left'; });
      var st = m.st || {};
      [['hiQ', 'high', '#C62828', 'High'], ['loQ', 'low', '#1565C0', 'Low']].forEach(function (a) { var q = st[a[0]]; if (!q || m.type === 'line') return; var p = px(q);
        ctx.beginPath(); ctx.arc(p[0], p[1], 9, 0, 7); ctx.fillStyle = a[2]; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#fff'; ctx.stroke();
        tag(p[0], p[1], a[3] + ' ' + num(st[a[1]], 1) + ' ft', a[2], p[0] > c.width * 0.72); });
      var lp = px(m.lab.q); ctx.font = 'bold 17px Arial'; var t = m.name + ': ' + mVal(m), tw = ctx.measureText(t).width + 16;
      var tx = Math.max(4, Math.min(c.width - tw - 4, lp[0] - tw / 2)), ty = Math.max(4, lp[1] - 44);
      ctx.fillStyle = '#17324F'; ctx.fillRect(tx, ty, tw, 27); ctx.fillStyle = '#fff'; ctx.fillText(t, tx + 8, ty + 19);
      // scale bar, lower left
      var ftPerPx = dist(f2ft([0, 0.5]), f2ft([1, 0.5])) / W / sc;
      var nice = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000].find(function (v) { return v / ftPerPx >= 140; }) || 5000, bw = nice / ftPerPx;
      ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.fillRect(10, c.height - 58, bw + 16, 48);
      ctx.fillStyle = '#17324F'; ctx.fillRect(18, c.height - 26, bw, 9); ctx.fillStyle = '#fff'; ctx.fillRect(18 + bw / 2, c.height - 24.5, bw / 2 - 1.5, 6);
      ctx.fillStyle = '#17324F'; ctx.font = 'bold 16px Arial'; ctx.fillText(num(nice) + ' ft', 18, c.height - 33);
      // north arrow, upper right
      ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.fillRect(c.width - 52, 10, 42, 50); ctx.fillStyle = '#17324F';
      ctx.beginPath(); ctx.moveTo(c.width - 31, 16); ctx.lineTo(c.width - 40, 40); ctx.lineTo(c.width - 31, 35); ctx.lineTo(c.width - 22, 40); ctx.closePath(); ctx.fill();
      ctx.font = 'bold 14px Arial'; ctx.textAlign = 'center'; ctx.fillText('N', c.width - 31, 55); ctx.textAlign = 'left';
      return { data: c.toDataURL('image/jpeg', 0.9), w: c.width, h: c.height };
    }
    function snapChart() {
      var sv = prof.querySelector('svg'); if (!sv) return Promise.resolve(null);
      var cl = sv.cloneNode(true), vb = sv.viewBox.baseVal, W = vb.width, H = vb.height;
      cl.setAttribute('xmlns', NS); cl.setAttribute('width', W * 2); cl.setAttribute('height', H * 2);
      cl.insertAdjacentHTML('afterbegin', '<style>text{font:10px Arial;fill:#5a6470}.g{stroke:#e6e9ee}.a{fill:rgba(23,50,79,.10)}.cur{display:none}</style>');
      return loadImg('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(cl))).then(function (img) {
        if (!img) return null; var c = document.createElement('canvas'); c.width = W * 2; c.height = H * 2; var x = c.getContext('2d');
        x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
        return { data: c.toDataURL('image/png'), w: W, h: H };
      });
    }

    $('pwmGo').onclick = function () {
      var who = nameIn.value.trim();
      if (!who) { $('pwmMsg').textContent = 'Please enter your name.'; nameIn.focus(); return; }
      try { localStorage.setItem('novakgs-report-name', who); } catch (e) {}
      var when = stamp(), go = $('pwmGo'), say = function (t) { $('pwmMsg').textContent = t; };
      go.disabled = true;
      var keepSel = PROF, LOGO = null, CLOGOS = [], caps = [];
      say('Loading the PDF maker…');
      (window.jspdf ? Promise.resolve() : loadScript('/listing-fixes/vendor/jspdf-2.5.2.umd.min.js'))
        .then(function () { return Promise.all([loadImg('/img/brand/novak-logo-light.png'), loadDem(), Promise.all(ucLogos().map(loadImg))]); })
        .then(function (r) {
          LOGO = toJpg(r[0], 600); CLOGOS = (r[2] || []).map(logoJpg).filter(Boolean);
          var chain = Promise.resolve();
          MLOG.forEach(function (m, i) {
            chain = chain.then(function () {
              say('Drawing ' + (i + 1) + ' of ' + MLOG.length + ': ' + m.name);
              if (!m.st || m.st.low == null) { m.st = stats(m); mGeo(m); mRow(m); }   // drawn before the elevations loaded
              showPanel(m);
              var img = snapMap(m);
              return snapChart().then(function (chart) { caps.push({ m: m, img: img, chart: chart }); });
            });
          });
          return chain;
        })
        .then(function () {
          if (keepSel) mShow(keepSel); else closeProf();
          say('Building the PDF…');
          var doc = new window.jspdf.jsPDF({ unit: 'pt', format: 'letter' });
          var PW = 612, PH = 792, X0 = 40, CW = PW - 80, NAVY = '#17324F', ORANGE = '#EF6B1A', MUTED = '#5a6470';
          var header = function () {
            if (LOGO) { var hh = 26, ww = LOGO.w / LOGO.h * hh; doc.addImage(LOGO.data, 'JPEG', X0, 22, ww, hh, 'logo'); }
            doc.setFont('helvetica', 'bold'); doc.setFontSize(8); doc.setTextColor(ORANGE); doc.text('MEASUREMENT REPORT', PW - X0, 32, { align: 'right' });
            doc.setFontSize(10); doc.setTextColor(NAVY); doc.text(SITE, PW - X0, 45, { align: 'right' });
            doc.setDrawColor(ORANGE); doc.setLineWidth(1.5); doc.line(X0, 56, PW - X0, 56);
          };
          var footer = function (n, tot) {
            doc.setDrawColor('#d5dbe2'); doc.setLineWidth(0.5); doc.line(X0, PH - 62, PW - X0, PH - 62);
            doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(MUTED);
            doc.text(plain('Measurements drawn by ' + who + ' - ' + when), X0, PH - 51);
            doc.text('Page ' + n + ' of ' + tot, PW - X0, PH - 51, { align: 'right' });
            doc.text('Novak Geospatial Solutions  -  info@novakgs.com  -  608-820-0224  -  novakgs.com', X0, PH - 41);
            doc.setFontSize(6.5);
            doc.text(doc.splitTextToSize('DISCLAIMER: Measurements are approximate: distances and areas from the drone map, ground elevations (feet) from USGS 3DEP LiDAR. Not to be used for boundary, legal, title or engineering determinations.', CW), X0, PH - 30);
            doc.text('Novak Geospatial Solutions™ operates under legal entity BUCK2NINETY LLC.', X0, PH - 13);
          };
          var kv = function (pairs, y, cols) {
            cols = cols || 4; var cw = CW / cols;
            pairs.forEach(function (p, i) { var cx = X0 + (i % cols) * cw, cy = y + Math.floor(i / cols) * 28;
              doc.setFont('helvetica', 'normal'); doc.setFontSize(7); doc.setTextColor(MUTED); doc.text(plain(p[0]).toUpperCase(), cx, cy);
              doc.setFont('helvetica', 'bold'); doc.setFontSize(10.5); doc.setTextColor(NAVY); doc.text(plain(p[1]), cx, cy + 12); });
            return y + Math.ceil(pairs.length / cols) * 28;
          };
          var typeName = function (m) { return m.type === 'line' ? 'Distance' : m.type === 'ell' ? 'Ellipse' : 'Area'; };
          var value = function (m) { return m.type === 'line' ? num(m.len, 1) + ' ft' : num(m.sf / 43560, 2) + ' ac (' + num(m.sf) + ' sq ft)'; };

          // cover
          header();
          var y = 100;
          doc.setFont('helvetica', 'bold'); doc.setFontSize(22); doc.setTextColor(NAVY); doc.text('Measurement Report', X0, y);
          y += 22; doc.setFontSize(13); doc.text(SITE, X0, y);
          doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(MUTED);
          y += 16; doc.text(plain(TAG), X0, y);
          y += 14; doc.text('Elevations: ' + ESRC, X0, y);
          y += 18;
          doc.setDrawColor('#d5dbe2'); doc.setLineWidth(0.5); doc.line(X0, y, PW - X0, y); doc.line(X0, y + 22, PW - X0, y + 22);
          var pair = function (x, lab, val) { doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(MUTED); doc.text(lab, x, y + 14.5);
            var lw = doc.getTextWidth(lab); doc.setFont('helvetica', 'bold'); doc.setTextColor(NAVY); doc.text(plain(val), x + lw + 5, y + 14.5); };
          pair(X0, 'Measurements drawn by', who); pair(X0 + CW / 2, 'Created', when);
          y += 46;
          doc.setFont('helvetica', 'bold'); doc.setFontSize(8); doc.setTextColor(ORANGE); doc.text('MEASUREMENTS IN THIS REPORT', X0, y); y += 8;
          var tcols = [[X0, 'Page'], [X0 + 40, 'Name'], [X0 + 250, 'Type'], [X0 + 310, 'Size'], [X0 + 430, 'Elevation']];
          doc.setFillColor(NAVY); doc.rect(X0, y, CW, 18, 'F'); doc.setFontSize(8); doc.setTextColor('#ffffff');
          tcols.forEach(function (c) { doc.text(c[1], c[0] + 6, y + 12); }); y += 18;
          var startPage = [], rowsY = y;
          doc.setFont('helvetica', 'normal');
          caps.forEach(function (cp, i) { var m = cp.m, s = m.st || {}, ry = rowsY + i * 18;
            if (i % 2) { doc.setFillColor('#f5f7fa'); doc.rect(X0, ry, CW, 18, 'F'); }
            doc.setFontSize(9); doc.setTextColor('#1d2733');
            doc.text(doc.splitTextToSize(plain(m.name), 200)[0], X0 + 46, ry + 12); doc.text(typeName(m), X0 + 256, ry + 12); doc.text(plain(value(m)), X0 + 316, ry + 12);
            doc.text(s.low != null ? num(s.low, 1) + ' to ' + num(s.high, 1) + ' ft' : '-', X0 + 436, ry + 12); });
          var coverRows = caps.map(function (c, i) { return rowsY + i * 18 + 12; });
          // prepared for: the brokerage, as on the silo report's cover
          y = rowsY + caps.length * 18 + 34;
          if (y < PH - 170) {
            doc.setFont('helvetica', 'italic'); doc.setFontSize(10); doc.setTextColor(NAVY); doc.text('Prepared for', PW / 2, y, { align: 'center' });
            if (CLOGOS.length) {
              var LH = 52, gap = 28, ws = CLOGOS.map(function (L) { return Math.min(CW * (CLOGOS.length > 1 ? 0.42 : 0.5), L.w / L.h * LH); });
              var tw = ws.reduce(function (a, b) { return a + b; }, 0) + gap * (CLOGOS.length - 1), lx = PW / 2 - tw / 2;
              CLOGOS.forEach(function (L, i) {
                var lw = ws[i], lh = lw * L.h / L.w, ly = y + 12 + (LH - lh) / 2;
                if (L.light) { doc.setFillColor('#17324F'); doc.roundedRect(lx - 8, ly - 6, lw + 16, lh + 12, 4, 4, 'F'); }
                doc.addImage(L.data, 'JPEG', lx, ly, lw, lh);
                if (i < CLOGOS.length - 1) { doc.setDrawColor('#c5ccd5'); doc.setLineWidth(0.75); doc.line(lx + lw + gap / 2, y + 14, lx + lw + gap / 2, y + 10 + LH); }
                lx += lw + gap;
              });
            } else { doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.text(CLIENT, PW / 2, y + 22, { align: 'center' }); }
          }

          // one section per measurement
          caps.forEach(function (cp, i) {
            var m = cp.m, img = cp.img, chart = cp.chart;
            doc.addPage(); header(); startPage.push(doc.getNumberOfPages());
            var s = m.st || {}, line = m.type === 'line', y = 82;
            doc.setFont('helvetica', 'bold'); doc.setFontSize(8); doc.setTextColor(ORANGE); doc.text('MEASUREMENT ' + (i + 1) + ' OF ' + caps.length + '  -  ' + typeName(m).toUpperCase(), X0, y);
            y += 18; doc.setFontSize(16); doc.setTextColor(NAVY); doc.text(doc.splitTextToSize(plain(m.name), CW)[0], X0, y);
            doc.text(plain(value(m)), PW - X0, y, { align: 'right' });
            y += 12;
            var rows = (m.verts || []).length + (m.hi ? 1 : 0) + (m.lo ? 1 : 0), need = 265 + 16 * (rows + 1);
            var ih = Math.min(Math.max(210, Math.min(300, PH - 74 - y - need)), CW * img.h / img.w), iw = ih * img.w / img.h;
            doc.addImage(img.data, 'JPEG', X0 + (CW - iw) / 2, y, iw, ih); doc.setDrawColor('#d5dbe2'); doc.setLineWidth(0.5); doc.rect(X0 + (CW - iw) / 2, y, iw, ih);
            y += ih + 22;
            var pairs = line
              ? [['Length (horizontal)', num(m.len, 1) + ' ft'], ['Start elevation', r1(s.start) + ' ft'], ['End elevation', r1(s.end) + ' ft'], ['Net change', sgn(s.end - s.start) + ' ft'],
                 ['Lowest', r1(s.low) + ' ft'], ['Highest', r1(s.high) + ' ft'], ['Climb / descent', s.climb != null ? '+' + num(s.climb, 1) + ' / -' + num(s.descent, 1) + ' ft' : '-'], ['Average slope', r1(s.avgSlope) + '%'],
                 ['Steepest (over 10 ft)', r1(s.steep, 0) + '%'], ['Points', String((m.verts || []).length)]]
              : [['Area', num(m.sf) + ' sq ft'], ['Acres', num(m.sf / 43560, 3)], ['Perimeter', num(m.len, 1) + ' ft'], ['Volume above low point', s.vol != null ? num(s.vol) + ' CY' : '-'],
                 ['Lowest', r1(s.low) + ' ft'], ['Highest', r1(s.high) + ' ft'], ['Mean', r1(s.mean) + ' ft'], ['Relief', s.high != null ? num(s.high - s.low, 1) + ' ft' : '-']]
                .concat(m.axes ? [['Long axis', num(m.axes.major, 1) + ' ft'], ['Short axis', num(m.axes.minor, 1) + ' ft']] : []);
            y = kv(pairs, y) + 6;
            if (chart) {
              doc.setFont('helvetica', 'bold'); doc.setFontSize(8); doc.setTextColor(ORANGE); doc.text(line ? 'ELEVATION PROFILE' : 'ELEVATIONS INSIDE THE AREA', X0, y); y += 6;
              var chH = Math.min(100, CW * chart.h / chart.w); doc.addImage(chart.data, 'PNG', X0, y, CW, chH); y += chH + 6;
              doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(MUTED);
              doc.text(line ? 'Ground elevation (ft) along the line, start to end.' : 'How much of the area sits at each elevation, lowest (left) to highest (right). The volume is the material above a flat base at the lowest point: a quick estimate, not a measured quantity.', X0, y + 4, { maxWidth: CW });
              y += line ? 22 : 32;
            }
            var P = (m.verts || []).map(function (v, k2) { return [v.lab || String(k2 + 1), v.lat.toFixed(7), v.lon.toFixed(7), r1(v.z, 2), line ? num(v.d, 1) : '']; });
            if (m.hi) P.push(['Highest point', m.hi.lat.toFixed(7), m.hi.lon.toFixed(7), r1(m.hi.z, 2), '']);
            if (m.lo) P.push(['Lowest point', m.lo.lat.toFixed(7), m.lo.lon.toFixed(7), r1(m.lo.z, 2), '']);
            var cols = [[X0, 'Point'], [X0 + 120, 'Latitude'], [X0 + 230, 'Longitude'], [X0 + 345, 'Elevation (ft)'], [X0 + 450, line ? 'Distance along (ft)' : '']];
            var head = function () { doc.setFillColor(NAVY); doc.rect(X0, y, CW, 16, 'F'); doc.setFont('helvetica', 'bold'); doc.setFontSize(7.5); doc.setTextColor('#ffffff'); cols.forEach(function (c) { doc.text(c[1], c[0] + 6, y + 11); }); y += 16; };
            if (y > PH - 120) { doc.addPage(); header(); y = 82; }
            doc.setFont('helvetica', 'bold'); doc.setFontSize(8); doc.setTextColor(ORANGE); doc.text('GPS POINTS', X0, y); y += 6;
            head();
            P.forEach(function (row, k2) {
              if (y > PH - 86) { doc.addPage(); header(); y = 82; head(); }
              if (k2 % 2) { doc.setFillColor('#f5f7fa'); doc.rect(X0, y, CW, 14, 'F'); }
              doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor('#1d2733');
              row.forEach(function (t, j) { doc.text(plain(t), cols[j][0] + 6, y + 10); }); y += 14;
            });
          });
          doc.setPage(1); doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.setTextColor(ORANGE);
          coverRows.forEach(function (ry, i) { doc.text(String(startPage[i]), X0 + 6, ry); });
          var tot = doc.getNumberOfPages();
          for (var p = 1; p <= tot; p++) { doc.setPage(p); footer(p, tot); }
          doc.save('peaceful_waters_measurement_report_' + new Date().toISOString().slice(0, 10) + '.pdf');
          dlg.classList.remove('on');
        })
        .catch(function (e) { if (window.console) console.error(e); say('Sorry, the PDF could not be made. Please try again.'); if (keepSel) mShow(keepSel); })
        .then(function () { go.disabled = false; });
    };
    draw();
  }

  // ---- 3D map: no browser menu on right-click while measuring (right-click removes the last point there)
  var o3 = document.getElementById('ov-3d');
  if (o3) {
    var hook = function () {
      var fr = o3.querySelector('iframe'); if (!fr) return;
      var d; try { d = fr.contentWindow && fr.contentWindow.document; } catch (e) { return; }
      if (!d || d.__pwmCtx) return; var cv = d.querySelector('canvas'); if (!cv) return;
      d.__pwmCtx = true;
      d.addEventListener('contextmenu', function (e) {
        var on = ['mLine', 'mArea'].some(function (id) { var b = d.getElementById(id); return b && b.classList.contains('on'); });
        if (on && e.target && e.target.tagName === 'CANVAS') e.preventDefault();
      }, true);
    };
    var n = 0, iv = setInterval(function () { hook(); if (++n > 240) clearInterval(iv); }, 500);
    new MutationObserver(function () { setTimeout(hook, 50); }).observe(o3, { childList: true, subtree: true });
  }
})();
