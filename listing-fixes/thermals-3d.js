/* Novak Geospatial Solutions: the Thermals section's arrows on the listing's 3D map (Gregg, Dec 30, 2026: "animated arrows on a toggle under the canopy toggle").
   Same data, rules and time of day as the section (thermals.js draws both), laid on the true ground. They are modeled from terrain and sun, not measured.
   Load before thermals.js, which calls start() when the property's data has "geo" (grid cell to longitude and latitude). Needs the viewer's ground.js. */
(function () {
  'use strict';
  function start(T) {
    var o3 = document.getElementById('ov-3d'), note = document.getElementById('m3d-note'); if (!o3 || !note) return;
    var d = T.data, G = d.geo, on = false, row, box, L = null, timer = 0, t0 = performance.now(), phone = Math.min(screen.width, screen.height) < 600, K = phone ? 2 : 3, STEP = phone ? 100 : 66;
    var id = function (x) { return document.getElementById(x); }, win = function () { var f = o3.querySelector('iframe'); return f && f.contentWindow; };
    function cv() { var c = document.createElement('canvas'); c.width = d.w * K; c.height = d.h * K; return c; }
    function layer() {      // a sheet over the terrain, 3 ft above the ground, with the arrows as its picture
      var w = win(), C = w.Cesium, v = w.__nvViewer, S = 4, nx = Math.ceil(d.w / S) + 1, ny = Math.ceil(d.h / S) + 1, pos = new Float64Array(nx * ny * 3), st = new Float32Array(nx * ny * 2), nor = new Float32Array(nx * ny * 3), ix = [], i = 0, p = new C.Cartesian3(), n = new C.Cartesian3();
      for (var y = 0; y < ny; y++) for (var x = 0; x < nx; x++, i++) {
        var a = Math.min(d.w, x * S), b = Math.min(d.h, y * S), lon = a * G[0][0] + b * G[1][0] + G[2][0], lat = a * G[0][1] + b * G[1][1] + G[2][1];
        C.Cartesian3.fromDegrees(lon, lat, w.__ground.at(lon, lat) + 1, undefined, p); C.Ellipsoid.WGS84.geodeticSurfaceNormal(p, n); C.Cartesian3.pack(p, pos, i * 3); C.Cartesian3.pack(n, nor, i * 3); st[i * 2] = a / d.w; st[i * 2 + 1] = 1 - b / d.h;
        if (x < nx - 1 && y < ny - 1) ix.push(i, i + nx, i + 1, i + 1, i + nx, i + nx + 1);
      }
      var c = cv(), base = cv(), move = cv(), dark = cv(), tex = new C.Texture({ context: v.scene.context, source: c, sampler: new C.Sampler({ minificationFilter: C.TextureMinificationFilter.LINEAR_MIPMAP_LINEAR, magnificationFilter: C.TextureMagnificationFilter.LINEAR }) }); tex.generateMipmap();
      var mat = C.Material.fromType('Image'); mat.uniforms.image = tex;
      var F = function (per, vals, t) { return new C.GeometryAttribute({ componentDatatype: t, componentsPerAttribute: per, values: vals }); };
      var prim = v.scene.groundPrimitives.add(new C.Primitive({ asynchronous: false, geometryInstances: new C.GeometryInstance({ geometry: new C.Geometry({ attributes: { position: F(3, pos, C.ComponentDatatype.DOUBLE), normal: F(3, nor, C.ComponentDatatype.FLOAT), st: F(2, st, C.ComponentDatatype.FLOAT) }, indices: new Uint16Array(ix), primitiveType: C.PrimitiveType.TRIANGLES, boundingSphere: C.BoundingSphere.fromVertices(pos) }) }),
        // no depth test: under the trees and the canopy dots the arrows still show, where the ground is
        appearance: new C.MaterialAppearance({ flat: true, translucent: false, material: mat, materialSupport: C.MaterialAppearance.MaterialSupport.TEXTURED, renderState: { depthTest: { enabled: false }, depthMask: false, blending: C.BlendingState.ALPHA_BLEND } }) }));
      L = { v: v, w: w, c: c, g: c.getContext('2d'), base: base, move: move, dark: dark, tex: tex, prim: prim }; still();
    }
    function still() {      // the parts that don't move are drawn once per time of day
      if (!L) return; var g = L.base.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, L.base.width, L.base.height); g.setTransform(K, 0, 0, K, 0, 0); T.paint(g, T.mode(), 0, T.strong(), 'still');
    }
    function tick() {
      clearTimeout(timer); if (!on || !L) return;
      if (!document.hidden && !o3.hidden) {
        var g = L.g, c = L.c; g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.clearRect(0, 0, c.width, c.height); g.drawImage(L.base, 0, 0);
        // the moving arrows with a thin dark edge, so they read on light trees and on fields
        var m = L.move.getContext('2d'), k = L.dark.getContext('2d'), e = K * .55; m.setTransform(1, 0, 0, 1, 0, 0); m.clearRect(0, 0, c.width, c.height); m.setTransform(K, 0, 0, K, 0, 0); T.paint(m, T.mode(), performance.now() - t0, T.strong(), 'move');
        k.globalCompositeOperation = 'copy'; k.drawImage(L.move, 0, 0); k.globalCompositeOperation = 'source-in'; k.fillStyle = '#0b1c2c'; k.fillRect(0, 0, c.width, c.height);
        [[-e, 0], [e, 0], [0, -e], [0, e]].forEach(function (o) { g.drawImage(L.dark, o[0], o[1]); }); g.globalCompositeOperation = 'destination-out'; g.drawImage(L.move, 0, 0); g.drawImage(L.move, 0, 0); g.globalCompositeOperation = 'source-over'; g.drawImage(L.move, 0, 0); g.setTransform(K, 0, 0, K, 0, 0);
        // fainter outside the property, like the section's map
        g.globalAlpha = 1; g.globalCompositeOperation = 'destination-out'; g.fillStyle = 'rgba(0,0,0,.6)'; g.beginPath(); g.rect(0, 0, d.w, d.h); d.boundary.forEach(function (q, i) { if (i) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]); }); g.closePath(); g.fill('evenodd'); g.globalCompositeOperation = 'source-over';
        try { L.tex.copyFrom({ source: c }); L.tex.generateMipmap(); L.v.scene.requestRender(); } catch (e) { on = false; return; }
      }
      if (!T.still) timer = setTimeout(tick, STEP);
    }
    function show() { if (on && !L) layer(); if (L) { L.prim.show = on; L.v.scene.requestRender(); } box.hidden = !on; tick(); }
    function say() { box.querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-m') === T.mode()); }); box.querySelector('span').textContent = T.when(); still(); if (T.still) tick(); }
    function place() {
      var a = id('pw3-cc') || id('pw3-op4') || id('pw3-sw4') || id('pw3-op3') || id('pw3-sw3') || note;
      if (a.nextSibling !== row) a.parentNode.insertBefore(row, a.nextSibling); if (row.nextSibling !== box) row.parentNode.insertBefore(box, row.nextSibling);
    }
    function add() {
      var like = document.querySelector('#pw3-sw4 input,#pw3-sw3 input,#pw3-sw input'), A = (like && getComputedStyle(like).accentColor) || '', F = getComputedStyle(note).fontFamily; if (!A || A === 'auto') A = '#17324F';
      var css = document.createElement('style');
      css.textContent = '#pw3-sw5{display:flex;align-items:center;gap:8px;margin:4px 0 0;font:600 13px/1.3 ' + F + ';cursor:pointer;user-select:none}#pw3-sw5 input{margin:0;width:15px;height:15px;accent-color:' + A + ';cursor:pointer}#pw3-sw5 svg{flex:none}#pw3-sw5 small{font-weight:400;opacity:.8}' +
        '#pw3-th{margin:4px 0 6px 23px;font:400 12px/1.35 ' + F + '}#pw3-th[hidden]{display:none}#pw3-th .m{display:flex;gap:6px}#pw3-th button{flex:1;min-width:0;min-height:32px;padding:0 4px;border:1px solid #c5ccd3;border-radius:6px;background:#fff;color:#1d2a33;font:600 12px/1 ' + F + ';cursor:pointer}' +
        '#pw3-th button[aria-pressed=true]{background:' + A + ';border-color:' + A + ';color:#fff}#pw3-th p{margin:5px 0 0;font-size:11px;opacity:.85}#pw3-th b{font-weight:700}';
      document.head.appendChild(css);
      row = document.createElement('label'); row.id = 'pw3-sw5';
      row.innerHTML = '<input type="checkbox"><svg width="18" height="12" viewBox="0 0 18 12" aria-hidden="true"><path d="M1 6h12M9 2l5 4-5 4" fill="none" stroke="#2f8fd8" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg><span>Thermals (Likely Airflow)</span><small>Arrows show where air likely moves.</small>';
      box = document.createElement('div'); box.id = 'pw3-th'; box.hidden = true;
      box.innerHTML = '<div class="m" role="group" aria-label="Time of day"><button type="button" data-m="morning">Morning</button><button type="button" data-m="midday">Midday</button><button type="button" data-m="evening">Evening</button></div>' +
        '<p><span></span>. <b style="color:#1f7fc4">Blue</b>: cool air, downhill, and where it likely pools. <b style="color:#c96a12">Orange</b>: warm air, uphill, and slopes the sun is warming. Modeled from terrain and sun on calm, clear days, not measured.</p>';
      row.querySelector('input').addEventListener('change', function (e) { on = e.target.checked; show(); });
      box.addEventListener('click', function (e) { var m = e.target.getAttribute && e.target.getAttribute('data-m'); if (m) T.setMode(m); });
      place(); new MutationObserver(place).observe(note.parentNode, { childList: true }); T.onMode(say); say();
    }
    // the switch waits for the 3D map and its true ground: without that the arrows would float
    var n = 0, iv = setInterval(function () { var w = null, ok = false; try { w = win(); ok = !!(w && w.__nvViewer && w.__ground); } catch (e) { n = 1e9; } if (ok) { clearInterval(iv); add(); } else if (++n > 2400) clearInterval(iv); }, 500);
  }
  window.NovakThermals3D = { start: start };
})();
