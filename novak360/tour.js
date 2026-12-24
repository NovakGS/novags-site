/* Novak360 demo tour (novak360/index.html). No library: a WebGL picture sphere plus labels, parcel lines,
   linked views, a small map, and a compass. Everything it shows comes from novak360/tour.json; see "_how" there. */
(function () {
  var root = document.getElementById('n360'); if (!root) return;
  var RAD = Math.PI / 180, reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var $ = function (s) { return root.querySelector(s); };
  var track = function (n, p) { try { if (window.novakTrack) window.novakTrack(n, p || {}); } catch (e) {} };
  var el = function (t, c, x) { var e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };

  fetch(root.getAttribute('data-tour'), { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw r.status; return r.json(); }).then(start).catch(fail);
  function fail() { root.classList.add('is-static'); var l = $('.n3-load'); if (l) l.textContent = 'The interactive tour could not load on this browser.'; }

  function start(T) {
    if (T.placeholder) { var b = $('.n3-draft'); b.textContent = T.placeholder; b.hidden = false; }
    /* A finished tour published by the Novak360 program replaces the built-in viewer. */
    if (T.embed) {
      var f = el('iframe', 'n3-embed'); f.src = T.embed; f.title = T.title || 'Novak360 Tour'; f.loading = 'lazy'; f.allow = 'fullscreen; gyroscope; accelerometer'; f.allowFullscreen = true;
      root.innerHTML = ''; root.classList.add('is-embed'); root.appendChild(f); return;
    }
    var cv = $('.n3-gl'), gl = null;
    try { gl = cv.getContext('webgl', { antialias: false, alpha: false }); } catch (e) {}
    if (!gl) return fail();

    var V = T.views, cur = 0, yaw = (V[0].look || [0, -12])[0] * RAD, pitch = (V[0].look || [0, -12])[1] * RAD;
    var FOV0 = 62, FMIN = 28, FMAX = 78, fov = FOV0, fovT = fov, W = 0, H = 0, dpr = 1;
    var spin = !reduce, touched = false, visible = true, dirty = true, fade = 1, showLabels = true, showLine = true, vy = 0, vp = 0;

    /* ---- picture sphere ---- */
    var vs = 'attribute vec2 p;varying vec2 q;void main(){q=p;gl_Position=vec4(p,0.,1.);}';
    var fs = 'precision highp float;varying vec2 q;uniform sampler2D a,b;uniform vec2 rot,asp,nor;uniform float mixv;' +
      'vec4 s(sampler2D t,vec3 d,float n){float u=atan(d.x,d.z)-n;return texture2D(t,vec2(u/6.28318531+.5,.5-asin(clamp(d.y,-1.,1.))/3.14159265));}' +
      'void main(){vec3 d=normalize(vec3(q*asp,1.));float c=cos(rot.y),k=sin(rot.y);d=vec3(d.x,d.y*c+d.z*k,d.z*c-d.y*k);' +
      'c=cos(rot.x);k=sin(rot.x);d=vec3(d.x*c+d.z*k,d.y,d.z*c-d.x*k);gl_FragColor=mix(s(a,d,nor.x),s(b,d,nor.y),mixv);}';
    function sh(t, s) { var o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; }
    var pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return fail();
    gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.bindAttribLocation(pr, 0, 'p'); gl.linkProgram(pr); gl.useProgram(pr); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    var U = {}; ['a', 'b', 'rot', 'asp', 'nor', 'mixv'].forEach(function (n) { U[n] = gl.getUniformLocation(pr, n); });
    gl.uniform1i(U.a, 0); gl.uniform1i(U.b, 1);
    var MAX = gl.getParameter(gl.MAX_TEXTURE_SIZE), tex = [];
    function load(i, cb) {
      if (tex[i]) return tex[i].ok ? cb && cb() : cb && tex[i].cbs.push(cb);
      var t = tex[i] = { ok: false, cbs: cb ? [cb] : [] }, im = new Image();
      im.onload = function () {
        /* Repeat wrapping needs a power-of-two picture; large ones step down to what the device can hold. */
        var w = 1; while (w * 2 <= Math.min(im.naturalWidth * 1.01, MAX, 8192)) w *= 2;
        var src = im;
        if (im.naturalWidth !== w || im.naturalHeight !== w / 2) { src = document.createElement('canvas'); src.width = w; src.height = w / 2; src.getContext('2d').drawImage(im, 0, 0, w, w / 2); }
        t.id = gl.createTexture(); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, t.id);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, src);
        t.ok = true; t.cbs.forEach(function (f) { f(); }); t.cbs = [];
      };
      im.onerror = function () { tex[i] = null; if (i === 0) fail(); };
      im.src = V[i].pano;
    }
    function use(i, unit) { gl.activeTexture(unit ? gl.TEXTURE1 : gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex[i].id); }

    /* ---- projection ---- */
    var th = 1, aspT = [1, 1], sy, cy, sp, cp;
    function cam() {
      /* fov is the vertical angle on a wide frame; narrow phones keep a wider vertical view so the sides are not cramped */
      var a = W / H, f = a < 1 ? Math.min(fov * 1.12, 86) : fov; th = Math.tan(f * RAD / 2); aspT = [th * a, th];
      sy = Math.sin(yaw); cy = Math.cos(yaw); sp = Math.sin(pitch); cp = Math.cos(pitch);
    }
    function proj(e, n, z) {
      var x = e * cy - n * sy, f = e * sy + n * cy, k = f * cp + z * sp, y = z * cp - f * sp;
      return [x, y, k];
    }
    function scr(p) { var s = H / 2 / th; return [W / 2 + p[0] / p[2] * s, H / 2 - p[1] / p[2] * s]; }
    function dirOf(v, at) { return [at[0] - v.at[0], at[1] - v.at[1], at[2] - v.at[2]]; }
    function sph(a) { var y = a[0] * RAD, p = a[1] * RAD; return [Math.sin(y) * Math.cos(p) * 1000, Math.cos(y) * Math.cos(p) * 1000, Math.sin(p) * 1000]; }
    /* A label or link is placed by a ground position ("at": [east, north, elevation]) or, per view, by heading and tilt ("in"). */
    function place(o, v) { if (o.in && o.in[v.id]) return sph(o.in[v.id]); if (o.at && v.at) return dirOf(v, o.at); return null; }

    /* ---- labels, view links ---- */
    var layer = $('.n3-over'), lineCv = $('.n3-line'), lx = lineCv.getContext('2d'), items = [];
    (T.labels || []).forEach(function (L) {
      var b = el('button', 'n3-lab'); b.type = 'button';
      b.appendChild(el('i', 'n3-stem')); var s = el('span', 'n3-tag', L.name); b.appendChild(s);
      b.addEventListener('click', function () { card(L); track('novak360_label', { label: L.name }); });
      layer.appendChild(b); items.push({ b: b, stem: b.firstChild, tag: s, o: L, kind: 'lab', tier: 0, w: 0 });
    });
    V.forEach(function (v, i) {
      var b = el('button', 'n3-go'); b.type = 'button'; b.setAttribute('aria-label', 'Go to ' + v.name); b.title = v.name;
      b.appendChild(el('b', '', String(i + 1))); b.addEventListener('click', function () { go(i, 'marker'); });
      layer.appendChild(b); items.push({ b: b, o: { at: v.at, in: v.in }, kind: 'go', i: i });
    });
    var pop = $('.n3-card');
    function card(L) {
      pop.querySelector('strong').textContent = L.name; pop.querySelector('p').textContent = L.text || '';
      var g = pop.querySelector('img'); if (L.photo) { g.src = L.photo; g.hidden = false; } else g.hidden = true;
      pop.hidden = false; stop();
    }
    pop.querySelector('button').addEventListener('click', function () { pop.hidden = true; });

    function measure() { items.forEach(function (o) { if (o.kind === 'lab') o.w = o.tag.offsetWidth; }); }
    var TIER = [26, 60, 94, 128];
    /* Corners taken by the logo, map, compass, and buttons: labels and markers step around them. */
    var taken = [];
    function corners() {
      var r = $('.n3-stage').getBoundingClientRect(); taken = [];
      ['.n3-logo', '.n3-draft', '.n3-map', '.n3-deg', '.n3-tl', '.n3-tp', '.n3-out', '.n3-in', '.n3-full'].forEach(function (q) {
        var b = $(q); if (!b || b.hidden) return; b = b.getBoundingClientRect(); if (b.width) taken.push([b.left - r.left - 4, b.top - r.top - 4, b.right - r.left + 4, b.bottom - r.top + 4]);
      });
    }
    function meets(r, list) { return list.some(function (u) { return r[0] < u[2] && r[2] > u[0] && r[1] < u[3] && r[3] > u[1]; }); }
    function overlay() {
      var v = V[cur], used = taken.slice();
      items.forEach(function (o) {
        var d = place(o.o, v), on = d && (o.kind === 'go' ? o.i !== cur : showLabels), p = on && proj(d[0], d[1], d[2]);
        if (on && p[2] > 0.02 * Math.abs(p[0]) && p[2] > 0) { var s = scr(p); o.x = s[0]; o.y = s[1]; on = s[0] > -40 && s[0] < W + 40 && s[1] > 8 && s[1] < H + 30; } else on = false;
        o.on = on;
      });
      items.filter(function (o) { return o.on && o.kind === 'go'; }).forEach(function (o) {
        var r = [o.x - 18, o.y - 18, o.x + 18, o.y + 18]; if (meets(r, taken)) { o.on = false; return; }
        o.b.style.transform = 'translate(' + o.x.toFixed(1) + 'px,' + o.y.toFixed(1) + 'px)'; used.push(r);
      });
      items.filter(function (o) { return o.on && o.kind === 'lab'; }).sort(function (a, b) { return b.y - a.y; }).forEach(function (o) {
        if (meets([o.x - 5, o.y - 5, o.x + 5, o.y + 5], used)) { o.on = false; return; }
        function box(t) { var y = o.y - TIER[t]; return [o.x - o.w / 2 - 3, y - 15, o.x + o.w / 2 + 3, y + 15]; }
        function hit(r) { return meets(r, used); }
        var t = o.tier; if (hit(box(t))) for (t = 0; t < TIER.length && hit(box(t)); t++); else if (t > 0 && !hit(box(0))) { if (++o.calm > 20) { t = 0; o.calm = 0; } } else o.calm = 0;
        if (t >= TIER.length) { o.on = false; return; }
        if (t !== o.tier) { o.tier = t; o.stem.style.height = TIER[t] + 'px'; o.tag.style.bottom = TIER[t] - 1 + 'px'; }
        used.push(box(t)); o.b.style.transform = 'translate(' + o.x.toFixed(1) + 'px,' + o.y.toFixed(1) + 'px)';
      });
      items.forEach(function (o) { var want = o.on ? 'visible' : 'hidden'; if (o.vis !== want) { o.vis = want; o.b.style.visibility = want; } });

      lx.setTransform(dpr, 0, 0, dpr, 0, 0); lx.clearRect(0, 0, W, H);
      if (showLine && T.boundary && v.at) {
        lx.beginPath(); var P = T.boundary.line, prev = null;
        for (var i = 0; i <= P.length; i++) {
          var d2 = dirOf(v, P[i % P.length]), c = proj(d2[0], d2[1], d2[2]), near = 6;
          if (prev) {
            var A = prev, B = c;
            if (A[2] > near || B[2] > near) {
              if (A[2] <= near) A = clip(B, A, near); if (B[2] <= near) B = clip(A, B, near);
              var a = scr(A), b = scr(B); if (Math.max(a[0], b[0]) > -50 && Math.min(a[0], b[0]) < W + 50) { lx.moveTo(a[0], a[1]); lx.lineTo(b[0], b[1]); }
            }
          }
          prev = c;
        }
        lx.lineCap = 'round'; lx.strokeStyle = 'rgba(5,9,14,.55)'; lx.lineWidth = 5; lx.stroke(); lx.strokeStyle = '#ff8a36'; lx.lineWidth = 2.4; lx.stroke();
      }
    }
    function clip(a, b, n) { var t = (n - a[2]) / (b[2] - a[2]); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, n]; }

    /* ---- small map and compass ---- */
    var map = $('.n3-map'), cone = $('.n3-cone'), deg = $('.n3-deg'), dots = [];
    var hasMap = T.map && V.every(function (v) { return v.at; });
    if (hasMap) {
      map.style.backgroundImage = 'url(' + T.map.image + ')';
      V.forEach(function (v, i) {
        var d = el('button', 'n3-dot', String(i + 1)); d.type = 'button'; d.setAttribute('aria-label', 'Go to ' + v.name);
        d.style.left = xy(v)[0] + '%'; d.style.top = xy(v)[1] + '%'; d.addEventListener('click', function () { go(i, 'map'); }); map.appendChild(d); dots.push(d);
      });
    } else map.hidden = true;
    function xy(v) { var s = T.map.half; return [50 + v.at[0] / s * 50, 50 - v.at[1] / s * 50]; }
    var NAMES = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    function compass() {
      var h = ((yaw / RAD) % 360 + 360) % 360; deg.textContent = NAMES[Math.round(h / 45) % 8] + ' ' + ('00' + Math.round(h) % 360).slice(-3) + '\u00b0';
      if (hasMap) { var p = xy(V[cur]); cone.style.left = p[0] + '%'; cone.style.top = p[1] + '%'; cone.style.transform = 'rotate(' + h.toFixed(1) + 'deg)'; }
    }

    /* ---- views ---- */
    var strip = $('.n3-views'), tabs = [];
    V.forEach(function (v, i) {
      var b = el('button', 'n3-view'); b.type = 'button'; b.appendChild(el('b', '', String(i + 1)));
      var s = el('span'); s.appendChild(el('strong', '', v.name)); if (v.note) s.appendChild(el('em', '', v.note)); b.appendChild(s);
      b.addEventListener('click', function () { go(i, 'list'); }); strip.appendChild(b); tabs.push(b);
    });
    function mark() {
      tabs.forEach(function (t, i) { t.setAttribute('aria-current', i === cur ? 'true' : 'false'); });
      dots.forEach(function (t, i) { t.classList.toggle('on', i === cur); });
      var t = tabs[cur]; if (strip.scrollWidth > strip.clientWidth) strip.scrollTo({ left: t.offsetLeft - (strip.clientWidth - t.offsetWidth) / 2, behavior: reduce ? 'auto' : 'smooth' });
      $('.n3-now').textContent = 'View ' + (cur + 1) + ' of ' + V.length + ': ' + V[cur].name;
    }
    var from = 0;
    function go(i, how) {
      if (i === cur || fade < 1) return; stop(); pop.hidden = true; root.classList.add('is-busy');
      load(i, function () {
        /* The heading carries over, so the visitor never loses which way they are facing. */
        from = cur; cur = i; fade = reduce ? .999 : 0; use(from, 0); use(cur, 1); mark(); root.classList.remove('is-busy'); dirty = true;
        track('novak360_view', { view: V[i].name, method: how }); load((i + 1) % V.length);
      });
    }

    /* ---- drawing ---- */
    function size() {
      var r = root.getBoundingClientRect(); W = Math.max(1, Math.round(r.width)); H = Math.max(1, Math.round(cv.parentNode.clientHeight));
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      [cv, lineCv].forEach(function (c) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }); gl.viewport(0, 0, cv.width, cv.height); measure(); corners(); dirty = true;
    }
    var last = 0, ready = false;
    function frame(t) {
      requestAnimationFrame(frame); if (!ready || !visible) { last = t; return; }
      var dt = Math.min((t - last) / 1000, .05); last = t;
      if (spin && !touched) { yaw += dt * 2.6 * RAD; dirty = true; }
      if (!drag && (Math.abs(vy) > .0004 || Math.abs(vp) > .0004)) { yaw += vy * dt * 60; pitch = lim(pitch + vp * dt * 60); vy *= .9; vp *= .9; dirty = true; }
      if (Math.abs(fovT - fov) > .02) { fov += (fovT - fov) * Math.min(1, dt * 12); dirty = true; }
      if (fade < 1) { fade = Math.min(1, fade + dt / .55); dirty = true; if (fade === 1) { use(cur, 0); from = cur; } }
      if (!dirty) return; dirty = false; cam();
      gl.uniform2f(U.rot, yaw, pitch); gl.uniform2f(U.asp, aspT[0], aspT[1]);
      gl.uniform2f(U.nor, (V[from].north || 0) * RAD, (V[cur].north || 0) * RAD);
      gl.uniform1f(U.mixv, fade < 1 ? fade * fade * (3 - 2 * fade) : 0); gl.drawArrays(gl.TRIANGLES, 0, 3); overlay(); compass();
    }
    function lim(p) { return Math.max(-86 * RAD, Math.min(50 * RAD, p)); }
    function stop() { if (!touched) { touched = true; root.classList.add('is-touched'); track('novak360_start', {}); } }

    /* ---- moving around: drag, pinch, wheel (full screen), keys, buttons ---- */
    var stage = $('.n3-stage'), pts = {}, drag = false, pinch = 0;
    function n() { return Object.keys(pts).length; }
    stage.addEventListener('pointerdown', function (e) {
      if (e.target.closest('button,a,.n3-card')) return; pts[e.pointerId] = [e.clientX, e.clientY]; drag = true; vy = vp = 0;
      try { stage.setPointerCapture(e.pointerId); } catch (x) {} stop(); root.classList.add('is-drag');
    });
    stage.addEventListener('pointermove', function (e) {
      var p = pts[e.pointerId]; if (!p) return; var dx = e.clientX - p[0], dy = e.clientY - p[1]; pts[e.pointerId] = [e.clientX, e.clientY];
      if (n() === 2) { var k = Object.keys(pts), d = Math.hypot(pts[k[0]][0] - pts[k[1]][0], pts[k[0]][1] - pts[k[1]][1]); if (pinch) zoom(fovT * pinch / d); pinch = d; return; }
      var s = 2 * th / H; vy = -dx * s; vp = dy * s; yaw += vy; pitch = lim(pitch + vp); dirty = true;
    });
    function up(e) { if (!pts[e.pointerId]) return; delete pts[e.pointerId]; pinch = 0; if (!n()) { drag = false; vy = Math.max(-.03, Math.min(.03, vy)); vp = Math.max(-.02, Math.min(.02, vp)); root.classList.remove('is-drag'); } }
    stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);
    function zoom(f) { fovT = Math.max(FMIN, Math.min(FMAX, f)); dirty = true; stop(); }
    stage.addEventListener('wheel', function (e) { if (!full() && !e.ctrlKey) return; e.preventDefault(); zoom(fovT * Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * .0022)); }, { passive: false });
    stage.addEventListener('keydown', function (e) {
      if (e.target !== stage) return; var k = e.key, st = 5 * RAD * fov / FOV0;
      if (k === 'ArrowLeft') yaw -= st; else if (k === 'ArrowRight') yaw += st; else if (k === 'ArrowUp') pitch = lim(pitch + st); else if (k === 'ArrowDown') pitch = lim(pitch - st);
      else if (k === '+' || k === '=') zoom(fovT * .85); else if (k === '-') zoom(fovT * 1.18); else return;
      e.preventDefault(); stop(); dirty = true;
    });
    $('.n3-in').addEventListener('click', function () { zoom(fovT * .8); }); $('.n3-out').addEventListener('click', function () { zoom(fovT * 1.25); });
    function toggle(b, f) { b.addEventListener('click', function () { var on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', on); f(on); dirty = true; stop(); }); }
    toggle($('.n3-tl'), function (on) { showLabels = on; }); toggle($('.n3-tp'), function (on) { showLine = on; });
    if (!T.boundary) $('.n3-tp').hidden = true;

    var home = null, fb = $('.n3-full');
    function full() { return document.fullscreenElement === root || root.classList.contains('is-full'); }
    function setFull(on) { fb.setAttribute('aria-label', on ? 'Exit Full Screen' : 'Full Screen'); fb.title = fb.getAttribute('aria-label'); size(); }
    fb.addEventListener('click', function () {
      stop();
      if (root.requestFullscreen) { document.fullscreenElement ? document.exitFullscreen() : root.requestFullscreen(); return; }
      if (home) leave(); else { home = document.createComment('n360'); root.parentNode.insertBefore(home, root); document.body.appendChild(root); root.classList.add('is-full'); document.documentElement.style.overflow = 'hidden'; setFull(true); }
    });
    function leave() { home.parentNode.insertBefore(root, home); home.remove(); home = null; root.classList.remove('is-full'); document.documentElement.style.overflow = ''; setFull(false); }
    document.addEventListener('fullscreenchange', function () { setFull(!!document.fullscreenElement); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { if (home) leave(); pop.hidden = true; } });

    if ('IntersectionObserver' in window) new IntersectionObserver(function (e) { visible = e[0].isIntersecting; dirty = true; }).observe(root);
    if ('ResizeObserver' in window) new ResizeObserver(size).observe(root); else window.addEventListener('resize', size);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { measure(); corners(); dirty = true; });
    cv.addEventListener('webglcontextlost', function (e) { e.preventDefault(); fail(); });

    load(0, function () { size(); if (W < H * 1.1) pitch += 7 * RAD; use(0, 0); use(0, 1); mark(); ready = true; root.classList.add('is-ready'); setTimeout(function () { load(1); }, 1500); });
    requestAnimationFrame(frame);
    root.n360 = { set: function (y, p, f) { spin = false; touched = true; yaw = y * RAD; pitch = p * RAD; if (f) fov = fovT = f; dirty = true; }, go: go };
  }
})();
