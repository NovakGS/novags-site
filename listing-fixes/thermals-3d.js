/* Novak Geospatial Solutions: the Thermals section's arrows on the listing's 3D map (Gregg, Dec 30, 2026: "animated arrows on a toggle under the canopy toggle").
   Same data, rules and time of day as the section (thermals.js draws both), laid on the true ground. They are modeled from terrain and sun, not measured.
   Load before thermals.js, which calls start() when the property's data has "geo" (grid cell to longitude and latitude). Needs the viewer's ground.js. */
(function () {
  'use strict';
  function start(T) {
    var o3 = document.getElementById('ov-3d'), note = document.getElementById('m3d-note'); if (!o3 || !note) return;
    var d = T.data, G = d.geo, on = true, row, box, L = null, timer = 0, t0 = performance.now(), phone = Math.min(screen.width, screen.height) < 600, K = phone ? 2 : 3, STEP = phone ? 66 : 40;
    var id = function (x) { return document.getElementById(x); }, win = function () { var f = o3.querySelector('iframe'); return f && f.contentWindow; };
    function cv() { var c = document.createElement('canvas'); c.width = d.w * K; c.height = d.h * K; return c; }
    function layer() {      // a sheet over the terrain, 3 ft above the ground, with the warmed slopes and pooling as its picture
      var w = win(), C = w.Cesium, v = w.__nvViewer, S = 4, nx = Math.ceil(d.w / S) + 1, ny = Math.ceil(d.h / S) + 1, pos = new Float64Array(nx * ny * 3), st = new Float32Array(nx * ny * 2), nor = new Float32Array(nx * ny * 3), ix = [], i = 0, p = new C.Cartesian3(), n = new C.Cartesian3();
      for (var y = 0; y < ny; y++) for (var x = 0; x < nx; x++, i++) {
        var a = Math.min(d.w, x * S), b = Math.min(d.h, y * S), lon = a * G[0][0] + b * G[1][0] + G[2][0], lat = a * G[0][1] + b * G[1][1] + G[2][1];
        C.Cartesian3.fromDegrees(lon, lat, w.__ground.at(lon, lat) + 1, undefined, p); C.Ellipsoid.WGS84.geodeticSurfaceNormal(p, n); C.Cartesian3.pack(p, pos, i * 3); C.Cartesian3.pack(n, nor, i * 3); st[i * 2] = a / d.w; st[i * 2 + 1] = 1 - b / d.h;
        if (x < nx - 1 && y < ny - 1) ix.push(i, i + nx, i + 1, i + 1, i + nx, i + nx + 1);
      }
      var c = cv(), tex = new C.Texture({ context: v.scene.context, source: c, sampler: new C.Sampler({ minificationFilter: C.TextureMinificationFilter.LINEAR_MIPMAP_LINEAR, magnificationFilter: C.TextureMagnificationFilter.LINEAR }) }); tex.generateMipmap();
      var mat = C.Material.fromType('Image'); mat.uniforms.image = tex;
      var F = function (per, vals, t) { return new C.GeometryAttribute({ componentDatatype: t, componentsPerAttribute: per, values: vals }); };
      var prim = v.scene.groundPrimitives.add(new C.Primitive({ asynchronous: false, geometryInstances: new C.GeometryInstance({ geometry: new C.Geometry({ attributes: { position: F(3, pos, C.ComponentDatatype.DOUBLE), normal: F(3, nor, C.ComponentDatatype.FLOAT), st: F(2, st, C.ComponentDatatype.FLOAT) }, indices: new Uint16Array(ix), primitiveType: C.PrimitiveType.TRIANGLES, boundingSphere: C.BoundingSphere.fromVertices(pos) }) }),
        // no depth test: under the trees and the canopy dots the arrows still show, where the ground is
        appearance: new C.MaterialAppearance({ flat: true, translucent: false, material: mat, materialSupport: C.MaterialAppearance.MaterialSupport.TEXTURED, renderState: { depthTest: { enabled: false }, depthMask: false, blending: C.BlendingState.ALPHA_BLEND } }) }));
      L = { v: v, w: w, c: c, g: c.getContext('2d'), tex: tex, prim: prim, moving: [] }; still();
      // contours, then trees, then arrows, then labels. See-through canopy dots (Canopy Height under 100%) are otherwise painted after the arrows and hid them (Gregg, Dec 31, 2026: "get lost under the canopy")
      v.scene.preRender.addEventListener(function () {
        var g = v.scene.groundPrimitives, m = L.moving; if (m.length && g.get(g.length - 1) !== m[m.length - 1].prim) m.forEach(function (o) { g.raiseToTop(o.prim); });      // contours that finish loading later stay under the arrows
        for (var i = 0; i < v.scene.primitives.length; i++) { var q = v.scene.primitives.get(i); if (q instanceof C.Cesium3DTileset && q !== w.__tileset && !q.__under) under(q); }
      });
      function under(q) {
        var up = q.update; q.__under = true;
        q.update = function (f) {
          var l = f.commandList, k = l.length, trees = false; up.call(q, f);
          for (var i = k; i < l.length; i++) if (l[i].__tree || l[i].pass === C.Pass.TRANSLUCENT) { l[i].__tree = true; l[i].pass = on ? C.Pass.OPAQUE : C.Pass.TRANSLUCENT; trees = on; }      // a drawing step is kept from frame to frame, so it is marked
          var at = l.findIndex(function (c) { return L.moving.some(function (o) { return c.owner === o.prim; }); });
          if (trees && at >= 0 && at < k) { var t = l.splice(k, l.length - k); l.splice.apply(l, [at, 0].concat(t)); }      // the trees go in just ahead of the arrows; labels, pins and flight paths keep their place after them
        };
      }
      // the arrows follow the zoom: smaller on the ground close in, a little larger far out, so on the screen they stay about the same (Gregg, Dec 31, 2026)
      v.scene.preRender.addEventListener(function () {
        if (!on) return; var cam = v.camera, el = v.scene.canvas, q = cam.positionCartographic, R = 180 / Math.PI, up = Math.max(2, q.height - (w.__ground.at(q.longitude * R, q.latitude * R) || 0));
        var far = Math.min(up / Math.max(.17, Math.sin(-cam.pitch)), up * 6), cell = far * 2 * Math.tan((cam.frustum.fovy || 1) / 2) / Math.max(1, el.clientHeight) / 2;      // grid cells (2 m) in one screen point, at the middle of the view
        L.size = Math.max(.14, Math.min(1.6, 1.15 * Math.pow(cell / .32, .7))); L.moving.forEach(function (o) { o.mat.uniforms.size = L.size; });
      });
    }
    // The arrows and draws are shapes on the ground, not part of the picture, so they stay small and sharp at any zoom (Gregg, Dec 31, 2026: "smaller, more crisp").
    // Each is a flat strip; the graphics card draws the arrow inside it and moves it. Sizes are in grid cells. st carries: x = place along it (arrows: 2 * number + 0..1), y = 2 * strength in 20ths + 0..1.
    var GL = 'uniform vec4 color; uniform float time; uniform float size;\n' +
      'float seg(vec2 p, vec2 a, vec2 b) { vec2 q = p - a, e = b - a; return length(q - e * clamp(dot(q, e) / dot(e, e), 0.0, 1.0)); }\n' +
      'czm_material czm_getMaterial(czm_materialInput m) { czm_material o = czm_getDefaultMaterial(m); float s = floor(m.st.y / 2.0), v = m.st.y - 2.0 * s, d, fade = 1.0; vec2 p;\n';
    var INK = ' float r = max(RAD, 0.95 * px), k = 1.0 - smoothstep(r - 0.5 * px, r + 0.5 * px, d), h = r + max(0.24, 1.15 * px), e = 1.0 - smoothstep(h - 0.5 * px, h + 0.5 * px, d);\n' +
      ' o.diffuse = mix(vec3(0.04, 0.10, 0.16), color.rgb, k); o.alpha = max(k, 0.9 * e) * fade * s / 20.0; return o; }';
    var ARROW = GL + ' float i = floor(m.st.x / 2.0); p = vec2((m.st.x - 2.0 * i - 0.5) * 16.0, abs(v - 0.5) * 6.0) / size; float px = max(length(vec2(dFdx(p.x), dFdy(p.x))), 0.001), ph = time < 0.0 ? 0.5 : fract(time / 2.6 + fract(i * 0.618));\n' +
      ' p.x -= (ph - 0.5) * 5.0; fade = time < 0.0 ? 1.0 : min(1.0, 1.7 * sin(ph * 3.14159)); d = min(seg(p, vec2(-2.4, 0.0), vec2(2.4, 0.0)), seg(p, vec2(0.9, 1.35), vec2(2.4, 0.0)));\n' + INK.replace('RAD', '0.36');
    var DRAW = GL + ' float dash = exp2(floor(log2(size) + 0.5)); p = vec2(m.st.x / dash, (v - 0.5) * 4.0 / size); float px = max(length(vec2(dFdx(p.y), dFdy(p.y))), 0.001); p.x = (mod(p.x - max(time, 0.0) * 7.0, 9.0) - 4.5) * dash / size; d = seg(p, vec2(-2.4 * dash / size, 0.0), vec2(2.4 * dash / size, 0.0));\n' + INK.replace('RAD', '0.48');
    function inside(x, y) { var r = false, B = d.boundary; for (var i = 0, j = B.length - 1; i < B.length; j = i++) if ((B[i][1] > y) !== (B[j][1] > y) && x < (B[j][0] - B[i][0]) * (y - B[i][1]) / (B[j][1] - B[i][1]) + B[i][0]) r = !r; return r; }
    function strips(quads, glsl, color) {      // quads: [[x, y, st x, st y] * 4], corners in order around the strip
      if (!quads.length) return; var C = L.w.Cesium, N = quads.length * 4, pos = new Float64Array(N * 3), nor = new Float32Array(N * 3), st = new Float32Array(N * 2), ix = [], p = new C.Cartesian3(), n = new C.Cartesian3(), i = 0;
      quads.forEach(function (q) {
        ix.push(i, i + 1, i + 2, i, i + 2, i + 3);
        q.forEach(function (a) { var lon = a[0] * G[0][0] + a[1] * G[1][0] + G[2][0], lat = a[0] * G[0][1] + a[1] * G[1][1] + G[2][1]; C.Cartesian3.fromDegrees(lon, lat, L.w.__ground.at(lon, lat) + 1, undefined, p); C.Ellipsoid.WGS84.geodeticSurfaceNormal(p, n); C.Cartesian3.pack(p, pos, i * 3); C.Cartesian3.pack(n, nor, i * 3); st[i * 2] = a[2]; st[i * 2 + 1] = a[3]; i++; });
      });
      var F = function (per, vals, t) { return new C.GeometryAttribute({ componentDatatype: t, componentsPerAttribute: per, values: vals }); }, mat = new C.Material({ fabric: { uniforms: { color: C.Color.fromCssColorString(color), time: -1, size: L.size || 1 }, source: glsl }, translucent: false });
      var prim = L.v.scene.groundPrimitives.add(new C.Primitive({ asynchronous: false, allowPicking: false, compressVertices: false, geometryInstances: new C.GeometryInstance({ geometry: new C.Geometry({ attributes: { position: F(3, pos, C.ComponentDatatype.DOUBLE), normal: F(3, nor, C.ComponentDatatype.FLOAT), st: F(2, st, C.ComponentDatatype.FLOAT) }, indices: new Uint16Array(ix), primitiveType: C.PrimitiveType.TRIANGLES, boundingSphere: C.BoundingSphere.fromVertices(pos) }) }),
        appearance: new C.MaterialAppearance({ flat: true, faceForward: false, translucent: false, material: mat, materialSupport: C.MaterialAppearance.MaterialSupport.TEXTURED, renderState: { depthTest: { enabled: false }, depthMask: false, cull: { enabled: false }, blending: C.BlendingState.ALPHA_BLEND } }) }));
      prim.show = on; L.moving.push({ prim: prim, mat: mat });
    }
    function still() {      // everything is laid out once per time of day; after that only the clock moves
      if (!L) return; var g = L.g, c = L.c, m = T.mode(), dim = T.strong() ? .4 : 1, warm = [], cool = [], lines = [];
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.clearRect(0, 0, c.width, c.height); g.setTransform(K, 0, 0, K, 0, 0); T.paint(g, m, 0, T.strong(), 'still');
      // fainter outside the property, like the section's map
      g.globalAlpha = 1; g.globalCompositeOperation = 'destination-out'; g.fillStyle = 'rgba(0,0,0,.6)'; g.beginPath(); g.rect(0, 0, d.w, d.h); d.boundary.forEach(function (q, i) { if (i) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]); }); g.closePath(); g.fill('evenodd'); g.globalCompositeOperation = 'source-over';
      L.tex.copyFrom({ source: c }); L.tex.generateMipmap();
      L.moving.forEach(function (o) { L.v.scene.groundPrimitives.remove(o.prim); }); L.moving = [];
      var ST = function (a, x, y) { return 2 * Math.max(1, Math.round(20 * a * dim * (inside(x, y) ? 1 : .4))); };
      d.lines.forEach(function (l) {
        var at = 0, nr = l.map(function (q, i) { var a = l[Math.max(0, i - 1)], b = l[Math.min(l.length - 1, i + 1)], x = b[0] - a[0], y = b[1] - a[1], k = Math.hypot(x, y) || 1; return [-y / k * 2, x / k * 2]; });
        for (var i = 1; i < l.length; i++) { var a = l[i - 1], b = l[i], k = Math.hypot(b[0] - a[0], b[1] - a[1]); if (!k) continue; var s = ST(1, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2), z = m === 'midday' ? -1 : 1, u = nr[i - 1], w = nr[i];
          lines.push([[a[0] - u[0], a[1] - u[1], z * at, s], [a[0] + u[0], a[1] + u[1], z * at, s + 1], [b[0] + w[0], b[1] + w[1], z * (at + k), s + 1], [b[0] - w[0], b[1] - w[1], z * (at + k), s]]); at += k; }
      });
      d.arrows.forEach(function (a, i) {
        var w = T.way(m, i), r = w[0] * Math.PI / 180, x = Math.sin(r) * 8, y = -Math.cos(r) * 8, u = -y / 8 * 3, v = x / 8 * 3, s = ST(.45 + .55 * w[2], a[0], a[1]), n = 2 * i;
        (w[1] ? warm : cool).push([[a[0] - x - u, a[1] - y - v, n, s], [a[0] - x + u, a[1] - y + v, n, s + 1], [a[0] + x + u, a[1] + y + v, n + 1, s + 1], [a[0] + x - u, a[1] + y - v, n + 1, s]]);
      });
      strips(lines, DRAW, m === 'midday' ? '#ff9f45' : '#7fc8ff'); strips(warm, ARROW, '#ff9f45'); strips(cool, ARROW, '#8fd0ff'); L.v.scene.requestRender();
    }
    function tick() {
      clearTimeout(timer); if (!on || !L) return;
      if (!document.hidden && !o3.hidden) { var s = T.still ? -1 : (performance.now() - t0) / 1000 % 3600; L.moving.forEach(function (o) { o.mat.uniforms.time = s; }); L.v.scene.requestRender(); }
      // Each step of the arrows draws the whole map again. The viewer says how long to leave between two here, so they never take up a
      // slower graphics card: smooth on a strong one, slower steps on a modest one, and standing still (they stay on) where one picture takes over a fifth of a second.
      var q = L.w.__sharp, ms = q && q.every ? q.every(STEP) : STEP;
      if (!T.still) timer = setTimeout(ms > 600 ? hold : tick, ms > 600 ? 1500 : ms);
    }
    function hold() { clearTimeout(timer); var q = on && L && L.w.__sharp; if (q && q.every(STEP) > 600) timer = setTimeout(hold, 1500); else tick(); }
    function show() { if (on && !L) layer(); if (L) { L.prim.show = on; L.moving.forEach(function (o) { o.prim.show = on; }); L.v.scene.requestRender(); } box.hidden = !on; tick(); }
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
      row.innerHTML = '<input type="checkbox" checked><svg width="18" height="12" viewBox="0 0 18 12" aria-hidden="true"><path d="M1 6h12M9 2l5 4-5 4" fill="none" stroke="#2f8fd8" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg><span>Thermals (Likely Airflow)</span><small>Arrows show where air likely moves.</small>';
      box = document.createElement('div'); box.id = 'pw3-th';
      box.innerHTML = '<div class="m" role="group" aria-label="Time of day"><button type="button" data-m="morning">Morning</button><button type="button" data-m="midday">Midday</button><button type="button" data-m="evening">Evening</button></div>' +
        '<p><span></span>. <b style="color:#1f7fc4">Blue</b>: cool air, downhill, and where it likely pools. <b style="color:#c96a12">Orange</b>: warm air, uphill, and slopes the sun is warming. Modeled from terrain and sun on calm, clear days, not measured.</p>';
      row.querySelector('input').addEventListener('change', function (e) { on = e.target.checked; show(); });
      box.addEventListener('click', function (e) { var m = e.target.getAttribute && e.target.getAttribute('data-m'); if (m) T.setMode(m); });
      place(); new MutationObserver(place).observe(note.parentNode, { childList: true }); T.onMode(say); say(); show();
    }
    // the switch waits for the 3D map and its true ground: without that the arrows would float
    var n = 0, iv = setInterval(function () { var w = null, ok = false; try { w = win(); ok = !!(w && w.__nvViewer && w.__ground); } catch (e) { n = 1e9; } if (ok) { clearInterval(iv); add(); } else if (++n > 2400) clearInterval(iv); }, 500);
  }
  window.NovakThermals3D = { start: start };
})();
