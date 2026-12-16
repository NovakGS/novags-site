/* Peaceful Waters listing (Gregg, Dec 15): on the 2D map, a "Photos & Video" layer group modeled on the
   Premiere Co-op sample: numbered photo pins with an orange arrow for the way the camera faced, and the
   drone's video flight paths (dashed, with start and end heights). Positions come from gallery/positions.json,
   read on Gregg's PC from the photos and the original videos. A tap on a pin opens the photo viewer
   (window.__pwPhotos, from peaceful-waters-gallery.js) with its Parcel / Clean switch. While a video plays in the corner player, an orange dot follows the drone along
   its flight path (Gregg, Dec 16, like the silo example). */
(function () {
  'use strict';
  var stack = document.getElementById('stack'), grps = document.querySelector('.panel .grps');
  if (!stack || !grps) return;
  var wrap = stack.closest('.mapwrap') || stack.parentElement;
  // lon/lat to map fractions: the same fit the page uses for "my location"
  var U = [77.09324146597072, 0.0882868744442078, 6895.897890351774], V = [0.03416727393800113, -56.33310716293911, 2454.9507913543257];
  function uv(lon, lat) { return [U[0] * lon + U[1] * lat + U[2], V[0] * lon + V[1] * lat + V[2]]; }
  var COLORS = ['#e8711a', '#1f6fd1', '#9b5fd7', '#2ca25f', '#d62728', '#0fa3b1', '#c99a00', '#e754a6', '#8c564b', '#17becf', '#7f7f00', '#393b79'];
  // drop repeated points (the drone hovering) and thin the line (Douglas-Peucker, tolerance in map units)
  function simplify(pts, tol) {
    var a = []; pts.forEach(function (p) { var l = a[a.length - 1]; if (!l || Math.abs(p[0] - l[0]) + Math.abs(p[1] - l[1]) > 0.5) a.push(p); });
    if (a.length < 3) return a.length === 1 ? [a[0], a[0]] : a;
    var keep = new Array(a.length); keep[0] = keep[a.length - 1] = true; var st = [[0, a.length - 1]];
    while (st.length) {
      var r = st.pop(), s0 = a[r[0]], s1 = a[r[1]], dx = s1[0] - s0[0], dy = s1[1] - s0[1], L = Math.hypot(dx, dy) || 1e-9, best = -1, bi = 0;
      for (var k = r[0] + 1; k < r[1]; k++) { var e = Math.abs(dy * a[k][0] - dx * a[k][1] + s1[0] * s0[1] - s1[1] * s0[0]) / L; if (e > best) { best = e; bi = k; } }
      if (best > tol) { keep[bi] = true; st.push([r[0], bi], [bi, r[1]]); }
    }
    return a.filter(function (p, k) { return keep[k]; });
  }

  function start(P) {
    if (start.done) return; start.done = true;
    var nums = P.nums.filter(function (n) { return P.positions[n] && P.positions[n].lat != null; });
    var tracks = (P.tracks || []).filter(function (t) { return t.path && t.path.length > 1; });
    if (!nums.length && !tracks.length) return;

    var css = document.createElement('style');
    css.textContent =
      '.mapwrap.pw-th .stack>.pw-l{display:none!important}.stack>.pw-l{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;overflow:visible;z-index:129}.stack>.pw-ll{z-index:130}.stack>.pw-lp{z-index:131}.stack>.pw-l[hidden]{display:none}' +
      '.mk .pw-pin{width:24px;height:24px;padding:0;border-radius:999px;background:#1d2a33;border:2px solid #fff;color:#fff;font:800 11.5px/20px \'Open Sans\',Arial,sans-serif;text-align:center;cursor:pointer;pointer-events:auto;box-shadow:0 0 0 1px rgba(0,0,0,.5),0 1px 4px rgba(0,0,0,.4)}' +
      '.mk .pw-pin b{position:relative;z-index:1}' +
      '.mk .pw-pin:hover,.mk .pw-pin:focus-visible{background:#687d53;outline:none}' +
      '.pw-pa{position:absolute;left:50%;top:50%;width:0;height:0}' +
      '.pw-pa::before{content:"";position:absolute;left:-7px;top:-27px;border-left:7px solid transparent;border-right:7px solid transparent;border-bottom:13px solid #f28c28;filter:drop-shadow(0 0 1px rgba(0,0,0,.7))}' +
      '.mk .pw-pl[data-v]{pointer-events:auto;cursor:pointer}.mk .pw-pl{padding:1px 6px;border-radius:5px;background:rgba(255,255,255,.92);border:1.5px solid;color:#1a1a1a;font:700 10.5px/1.35 \'Open Sans\',Arial,sans-serif;white-space:nowrap;box-shadow:0 1px 3px rgba(0,0,0,.3)}' +
      '.mapwrap:not(.z2) .pw-x,.mapwrap:not(.z2) .pw-end{display:none}' +
      '.pw-vk{display:flex;flex-wrap:wrap;gap:4px 12px;margin:4px 0 2px}.pw-vk[hidden]{display:none}.pw-vk span{display:inline-flex;align-items:center;gap:6px;white-space:nowrap}' +
      '.pw-vk i{display:inline-block;width:18px;height:0;border-top:3px dashed}' +
      '.stack>.pw-ld{z-index:132}.mk .pw-dot{display:block;width:16px;height:16px;border-radius:999px;background:#f28c28;border:2.5px solid #fff;box-sizing:border-box;pointer-events:none;' +
      'box-shadow:0 0 0 1px rgba(0,0,0,.55),0 1px 5px rgba(0,0,0,.5);animation:pwdot 1.6s ease-out infinite}' +
      '@keyframes pwdot{0%{box-shadow:0 0 0 1px rgba(0,0,0,.55),0 0 0 0 rgba(242,140,40,.75)}100%{box-shadow:0 0 0 1px rgba(0,0,0,.55),0 0 0 14px rgba(242,140,40,0)}}';
    document.head.appendChild(css);

    // ---- the layers on the map
    var pinL = document.createElement('div'); pinL.className = 'pw-l pw-lp'; pinL.hidden = true;
    var NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg');
    // The paths are drawn as an SVG picture (an <img>), like the page's own image layers: a live <svg> layer here paints
    // as a solid black box in some browsers. The picture is redrawn when the map zooms, so lines keep the same width on screen.
    svg.setAttribute('xmlns', NS); svg.setAttribute('viewBox', '0 0 3600 6770'); svg.setAttribute('preserveAspectRatio', 'none');
    var pimg = document.createElement('img'); pimg.className = 'pw-l pw-pi'; pimg.alt = ''; pimg.draggable = false; pimg.hidden = true;
    var lblL = document.createElement('div'); lblL.className = 'pw-l pw-ll'; lblL.hidden = true;
    var dotL = document.createElement('div'); dotL.className = 'pw-l pw-ld'; dotL.hidden = true;
    stack.appendChild(pimg); stack.appendChild(lblL); stack.appendChild(pinL); stack.appendChild(dotL);
    var lastU = 0;
    function drawPaths() {
      var u = parseFloat(getComputedStyle(stack).getPropertyValue('--u')) || 1; if (Math.abs(u - lastU) < 1e-3 && pimg.src) return; lastU = u;
      Array.prototype.forEach.call(svg.querySelectorAll('path'), function (e) {
        e.setAttribute('stroke-width', (+e.getAttribute('data-w') * u).toFixed(2));
        if (e.getAttribute('data-dash')) e.setAttribute('stroke-dasharray', (9 * u).toFixed(2) + ' ' + (6 * u).toFixed(2));
      });
      pimg.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(svg));
    }
    var pend = 0;
    new MutationObserver(function () { if (pimg.hidden || pend) return; pend = requestAnimationFrame(function () { pend = 0; drawPaths(); }); }).observe(stack, { attributes: true, attributeFilter: ['style'] });
    function mk(layer, p, html) { var d = document.createElement('div'); d.className = 'mk'; d.style.left = (p[0] * 100) + '%'; d.style.top = (p[1] * 100) + '%'; d.innerHTML = html; layer.appendChild(d); return d; }

    tracks.forEach(function (t, i) {
      var c = COLORS[i % COLORS.length], d = '', pts = simplify(t.path.map(function (q) { var p = uv(q[0], q[1]); return [p[0] * 3600, p[1] * 6770]; }), 3), len = 0;
      pts.forEach(function (p, k) { d += (k ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1); if (k) len += Math.hypot(p[0] - pts[k - 1][0], p[1] - pts[k - 1][1]); });
      // a video shot while hovering in one spot has no path to draw (a zero-length dashed line also renders as a black box in some browsers)
      var hover = len < 12;
      if (!hover) [['rgba(0,0,0,.55)', 5, null], [c, 3, '9 6']].forEach(function (s) {
        var e = document.createElementNS(NS, 'path'); e.setAttribute('d', d); e.setAttribute('fill', 'none'); e.setAttribute('stroke', s[0]);
        e.setAttribute('stroke-linecap', 'round'); e.setAttribute('stroke-linejoin', 'round');
        e.setAttribute('data-w', s[1]); if (s[2]) e.setAttribute('data-dash', '1');
        svg.appendChild(e);
      });
      var a = t.path[0], z = t.path[t.path.length - 1];
      function ft(v, fb) { return v != null ? Math.round(v) + ' ft' : (fb != null ? Math.round(fb * 3.28084) + ' ft' : ''); }
      if (hover) { mk(lblL, uv(a[0], a[1]), '<span class="pw-pl" data-v="' + i + '" role="button" tabindex="0" style="border-color:' + c + '">&#9673; V' + (i + 1) + '<span class="pw-x"> hover ' + ft(t.startAglFt, a[2]) + '</span></span>'); return; }
      mk(lblL, uv(a[0], a[1]), '<span class="pw-pl" data-v="' + i + '" role="button" tabindex="0" style="border-color:' + c + '">&#9654; V' + (i + 1) + '<span class="pw-x"> start ' + ft(t.startAglFt, a[2]) + '</span></span>');
      mk(lblL, uv(z[0], z[1]), '<span class="pw-pl pw-end" data-v="' + i + '" role="button" tabindex="0" style="border-color:' + c + '">&#9670; V' + (i + 1) + ' end ' + ft(t.endAglFt, z[2]) + '</span>');
    });

    // the drone's spot while its video plays (sent by peaceful-waters-inlay.js)
    var dot = null;
    window.addEventListener('pw-vpos', function (e) {
      var d = e.detail;
      if (!d || d.lon == null || d.lat == null) { dotL.hidden = true; return; }
      var p = uv(d.lon, d.lat);
      if (!dot) dot = mk(dotL, p, '<span class="pw-dot" title="The drone, at this moment of the video"></span>');
      dot.style.left = (p[0] * 100) + '%'; dot.style.top = (p[1] * 100) + '%';
      dotL.hidden = false;
    });

    var anyYaw = false;
    nums.forEach(function (n) {
      var p = P.positions[n], y = P.yaw(n); if (y != null) anyYaw = true;
      mk(pinL, uv(p.lon, p.lat), '<button type="button" class="pw-pin" data-n="' + n + '" aria-label="Photo ' + n + '">' +
        (y != null ? '<span class="pw-pa" style="transform:rotate(' + y.toFixed(1) + 'deg)"></span>' : '') + '<b>' + n + '</b></button>');
    });

    // ---- the layer group in the panel, right after Imagery
    var g = document.createElement('div'); g.className = 'grp';
    var h = '<h4>Photos &amp; Video</h4>';
    if (nums.length) h += '<label class="row"><input type="checkbox" data-pw="photos"><i class="key" style="background:#1d2a33;border:2px solid #fff;border-radius:999px;box-shadow:0 0 0 1px rgba(0,0,0,.45);width:14px;height:14px;margin-left:3px"></i><span>Photo Locations (' + nums.length + ')</span></label>';
    if (tracks.length) h += '<label class="row"><input type="checkbox" data-pw="paths"><i class="key l" style="background:repeating-linear-gradient(90deg,#e8711a 0 6px,transparent 6px 9px)"></i><span>Video Flight Paths (' + tracks.length + ')</span></label>';
    h += '<p class="dleg">';
    if (nums.length) h += 'Numbered circle: where each aerial photo was taken' + (anyYaw ? '. Orange arrow: the way the camera faced' : '') + '. Tap a circle to see the photo.';
    if (tracks.length) {
      h += (nums.length ? '<br>' : '') + '&#9654; start &middot; &#9670; end &middot; &#9673; hovered in place &middot; zoom in for heights in ft above the takeoff spot.' + '</p><div class="pw-vk" hidden>';
      tracks.forEach(function (t, i) { h += '<span><i style="border-color:' + COLORS[i % COLORS.length] + '"></i>Video ' + (i + 1) + '</span>'; });
      h += '</div>';
    } else h += '</p>';
    g.innerHTML = h;
    var first = grps.querySelector('.grp'); if (first && first.nextSibling) grps.insertBefore(g, first.nextSibling); else grps.appendChild(g);
    var vk = g.querySelector('.pw-vk');
    g.querySelectorAll('input[data-pw]').forEach(function (cb) {
      cb.addEventListener('change', function () {
        if (cb.getAttribute('data-pw') === 'photos') pinL.hidden = !cb.checked;
        else { pimg.hidden = !cb.checked; if (cb.checked) drawPaths(); lblL.hidden = !cb.checked; if (vk) vk.hidden = !cb.checked; }
        if (/pwdbg/.test(location.search)) setTimeout(function () {
          var o = document.getElementById('pwdbg') || document.body.appendChild(Object.assign(document.createElement('pre'), { id: 'pwdbg' }));
          o.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:2147483647;max-width:620px;white-space:pre-wrap;background:#fff;color:#000;font:11px monospace;padding:6px;border:2px solid red';
          var ps = svg.querySelectorAll('path'), cs = getComputedStyle(pimg), r = pimg.getBoundingClientRect();
          o.textContent = 'img disp=' + cs.display + ' z=' + cs.zIndex + ' rect=' + Math.round(r.width) + 'x' + Math.round(r.height) + ' nat=' + pimg.naturalWidth + 'x' + pimg.naturalHeight + ' srclen=' + pimg.src.length +
            ' paths=' + ps.length + ' --u=' + getComputedStyle(stack).getPropertyValue('--u') + ' sw=' + (ps[1] && ps[1].getAttribute('stroke-width')) +
            '\nkids=' + Array.prototype.map.call(stack.children, function (c) { var z = getComputedStyle(c); return c.tagName + '.' + (c.getAttribute('class') || '') + '[' + (c.getAttribute('data-k') || '') + ']z' + z.zIndex + (z.display === 'none' ? '-' : ''); }).join(' ');
        }, 400);
      });
    });

    // the map captures the pointer for panning, so open the pin under a tap that did not move
    // the Thermal Map & Deer Count card shows the same 2D map: keep the photos and flight paths off it (Gregg, Dec 15)
    function thermalOn() { var b = document.querySelector('.mch[data-for="thermal"]'); return !!(b && (b.getAttribute('aria-selected') === 'true' || b.classList.contains('on'))); }
    function syncTh() { var on = thermalOn(); if (on !== wrap.classList.contains('pw-th')) { wrap.classList.toggle('pw-th', on); if (on && window.__pwInlay) window.__pwInlay.close(); } }
    var mchs = document.querySelectorAll('.mch');
    Array.prototype.forEach.call(mchs, function (b) { new MutationObserver(syncTh).observe(b, { attributes: true, attributeFilter: ['aria-selected', 'class'] }); });
    syncTh();
    var dn = null;
    function photo(n) { if (window.__pwInlay) window.__pwInlay.photo(n); else P.open(n, 'parceled'); }
    function video(i) { if (window.__pwInlay) window.__pwInlay.video(i); }
    wrap.addEventListener('pointerdown', function (e) {
      dn = null; if (wrap.classList.contains('measuring') || wrap.classList.contains('pw-picking') || !e.target.closest) return;
      var t = e.target.closest('.pw-pin'), l = e.target.closest('.pw-pl[data-v]');
      if (t) dn = { x: e.clientX, y: e.clientY, n: +t.getAttribute('data-n') };
      else if (l) dn = { x: e.clientX, y: e.clientY, v: +l.getAttribute('data-v') };
    }, true);
    wrap.addEventListener('pointerup', function (e) { if (dn && Math.hypot(e.clientX - dn.x, e.clientY - dn.y) < 6) { if (dn.n != null) photo(dn.n); else video(dn.v); } dn = null; }, true);
    pinL.addEventListener('keydown', function (e) { var t = e.target.closest && e.target.closest('.pw-pin'); if (t && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); photo(+t.getAttribute('data-n')); } });
    lblL.addEventListener('keydown', function (e) { var t = e.target.closest && e.target.closest('.pw-pl[data-v]'); if (t && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); video(+t.getAttribute('data-v')); } });
  }
  if (window.__pwPhotos) start(window.__pwPhotos);
  else document.addEventListener('pw-photos-ready', function () { start(window.__pwPhotos); });
})();
