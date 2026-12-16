/* Peaceful Waters listing (Gregg, Dec 16): the Distance and Area tools work the same on every map, like his other viewers.
   Click adds a point, double-click finishes (and closes an area), right-click removes the last point.
   2D map (and the thermal map, which shares it): the page's own tool had no right-click, so this file takes the
   Distance, Area and Clear buttons over (clones drop the old listeners, leaving the old tool idle) and draws its own.
   3D map: the viewer already works this way; here the browser's right-click menu is kept off the model while measuring.
   (A click on a photo pin or video path no longer opens it while measuring: see peaceful-waters-3d-pins.js.) */
(function () {
  'use strict';
  var stack = document.getElementById('stack'), wrap = stack && (stack.closest('.mapwrap') || stack.parentElement);
  var NS = 'http://www.w3.org/2000/svg';
  // map fractions -> lon/lat: the same fit as the GPS Point tool (peaceful-waters-gps.js)
  var U = [77.09324146597072, 0.0882868744442078, 6895.897890351774], V = [0.03416727393800113, -56.33310716293911, 2454.9507913543257];
  var DET = U[0] * V[1] - U[1] * V[0], R = 20925646; // earth radius, ft
  function lonlat(x, y) { var a = x - U[2], b = y - V[2]; return [(a * V[1] - U[1] * b) / DET, (U[0] * b - V[0] * a) / DET]; }
  var O = lonlat(0.5, 0.5), KX = Math.PI / 180 * R * Math.cos(O[1] * Math.PI / 180), KY = Math.PI / 180 * R;
  function feet(p) { var l = lonlat(p[0], p[1]); return [(l[0] - O[0]) * KX, (l[1] - O[1]) * KY]; }

  if (stack && wrap && document.getElementById('msrLine')) {
    // take the buttons over
    var btns = {};
    ['msrLine', 'msrArea', 'msrClear'].forEach(function (id) {
      var b = document.getElementById(id); if (!b) return;
      var c = b.cloneNode(true); b.parentNode.replaceChild(c, b); c.classList.remove('on'); btns[id] = c;
    });
    if (btns.msrLine) btns.msrLine.title = 'Click points along a line; double-click to finish; right-click removes the last point';
    if (btns.msrArea) btns.msrArea.title = 'Click around an area; double-click to finish; right-click removes the last point';
    if (btns.msrClear) btns.msrClear.title = 'Clear all measurements';
    // the old tool's drawing layers stay empty; hide them in case
    Array.prototype.forEach.call(stack.querySelectorAll('.msr-svg,.msr-lb'), function (e) { e.style.display = 'none'; });
    Array.prototype.forEach.call(wrap.querySelectorAll('.msr-tip'), function (e) { e.style.display = 'none'; });

    var css = document.createElement('style');
    css.textContent =
      '.pwm-svg{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:42;overflow:visible}' +
      '.pwm-lb{position:absolute;z-index:43;pointer-events:none;transform-origin:0 0}' +
      '.pwm-lb span{position:absolute;left:8px;top:-30px;white-space:nowrap;padding:3px 8px;border-radius:5px;background:rgba(18,22,28,.9);color:#fff;font:600 12px/1.3 "Open Sans",Arial,sans-serif;box-shadow:0 2px 6px rgba(0,0,0,.3)}' +
      '.pwm-tip{position:absolute;left:50%;top:10px;transform:translateX(-50%);z-index:45;padding:6px 12px;border-radius:6px;background:rgba(18,22,28,.9);color:#fff;font:500 12.5px "Open Sans",Arial,sans-serif;pointer-events:none;white-space:nowrap;max-width:calc(100% - 20px);overflow:hidden;text-overflow:ellipsis}' +
      '.pwm-tip[hidden],.pwm-lb[hidden]{display:none}' +
      '.mapwrap.measuring,.mapwrap.measuring *{cursor:crosshair!important}';
    document.head.appendChild(css);
    var svg = document.createElementNS(NS, 'svg'); svg.setAttribute('class', 'pwm-svg'); svg.setAttribute('preserveAspectRatio', 'none'); stack.appendChild(svg);
    var lb = document.createElement('div'); lb.className = 'pwm-lb'; lb.hidden = true; lb.innerHTML = '<span></span>'; stack.appendChild(lb);
    var tip = document.createElement('div'); tip.className = 'pwm-tip'; tip.hidden = true; wrap.appendChild(tip);

    var mode = null, pts = [], pxs = [], shapes = [], down = null, lastK = 0;
    function k() { var r = stack.getBoundingClientRect(); return stack.offsetWidth ? r.width / stack.offsetWidth : 1; }
    function len(p) { var t = 0; for (var i = 1; i < p.length; i++) { var a = feet(p[i - 1]), b = feet(p[i]); t += Math.hypot(b[0] - a[0], b[1] - a[1]); } return t; }
    function area(p) { var s = 0, q = p.map(feet); for (var i = 0; i < q.length; i++) { var a = q[i], b = q[(i + 1) % q.length]; s += a[0] * b[1] - b[0] * a[1]; } return Math.abs(s) / 2; }
    function f(n) { return Math.round(n).toLocaleString('en-US'); }
    function lineTxt(p) { var l = len(p); return l >= 5280 ? f(l) + ' ft (' + (l / 5280).toFixed(2) + ' mi)' : f(l) + ' ft'; }
    function areaTxt(p) { var a = area(p); return (a / 43560).toFixed(2) + ' ac · ' + f(a) + ' sq ft'; }
    function draw() {
      var W = stack.offsetWidth || 1, H = stack.offsetHeight || 1, s = 1 / (lastK = k());
      svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); svg.innerHTML = '';
      var all = shapes.concat(pts.length ? [{ mode: mode, pts: pts }] : []);
      all.forEach(function (sh) {
        var P = sh.pts.map(function (q) { return (q[0] * W) + ',' + (q[1] * H); }).join(' ');
        var el = document.createElementNS(NS, sh.mode === 'area' && sh.pts.length > 2 ? 'polygon' : 'polyline'); el.setAttribute('points', P);
        el.setAttribute('stroke-linejoin', 'round'); el.setAttribute('stroke-linecap', 'round');
        var halo = el.cloneNode(); halo.setAttribute('fill', 'none'); halo.setAttribute('stroke', '#fff'); halo.setAttribute('stroke-width', 5 * s); svg.appendChild(halo);
        el.setAttribute('fill', sh.mode === 'area' ? 'rgba(232,113,26,.18)' : 'none'); el.setAttribute('stroke', '#e8711a'); el.setAttribute('stroke-width', 2.5 * s); svg.appendChild(el);
        sh.pts.forEach(function (q) {
          var c = document.createElementNS(NS, 'circle'); c.setAttribute('cx', q[0] * W); c.setAttribute('cy', q[1] * H); c.setAttribute('r', 4 * s);
          c.setAttribute('fill', '#e8711a'); c.setAttribute('stroke', '#fff'); c.setAttribute('stroke-width', 1.5 * s); svg.appendChild(c);
        });
        if (sh !== all[all.length - 1] || !pts.length) {
          // a finished shape keeps its own label
          var lp = sh.pts[sh.pts.length - 1], t = document.createElementNS(NS, 'text');
          t.setAttribute('x', lp[0] * W + 8 * s); t.setAttribute('y', lp[1] * H - 8 * s); t.setAttribute('font-size', 12 * s); t.setAttribute('font-weight', '700');
          t.setAttribute('font-family', 'Open Sans,Arial,sans-serif'); t.setAttribute('fill', '#fff'); t.setAttribute('stroke', 'rgba(18,22,28,.9)'); t.setAttribute('stroke-width', 3 * s);
          t.setAttribute('paint-order', 'stroke'); t.textContent = sh.mode === 'area' ? areaTxt(sh.pts) : lineTxt(sh.pts); svg.appendChild(t);
        }
      });
      if (!pts.length) { lb.hidden = true; return; }
      var last = pts[pts.length - 1], tx;
      if (mode === 'area') tx = pts.length > 2 ? areaTxt(pts) : 'Click at least 3 points';
      else tx = pts.length > 1 ? lineTxt(pts) : 'Click the next point';
      lb.style.left = (last[0] * 100) + '%'; lb.style.top = (last[1] * 100) + '%'; lb.style.transform = 'scale(' + s + ')';
      lb.firstChild.textContent = tx; lb.hidden = false;
    }
    function finish() {
      // the two clicks of a double-click each add a point: drop the repeat
      while (pxs.length > 1 && Math.hypot(pxs[pxs.length - 1][0] - pxs[pxs.length - 2][0], pxs[pxs.length - 1][1] - pxs[pxs.length - 2][1]) < 6) { pts.pop(); pxs.pop(); }
      if ((mode === 'line' && pts.length > 1) || (mode === 'area' && pts.length > 2)) shapes.push({ mode: mode, pts: pts.slice() });
      pts = []; pxs = []; draw();
    }
    function setMode(m) {
      if (pts.length) finish();
      mode = m; pts = []; pxs = [];
      if (btns.msrLine) btns.msrLine.classList.toggle('on', mode === 'line');
      if (btns.msrArea) btns.msrArea.classList.toggle('on', mode === 'area');
      wrap.classList.toggle('measuring', !!mode);
      tip.hidden = !mode;
      tip.textContent = mode === 'area' ? 'Click around the area. Double-click to finish. Right-click removes the last point.' : mode === 'line' ? 'Click along the line. Double-click to finish. Right-click removes the last point.' : '';
      draw();
    }
    window.__pwMeasure2d = { off: function () { if (mode) setMode(null); }, get on() { return !!mode; } };
    function inUi(t) { return t && t.closest && t.closest('.ah-tools,.qv-tools,.zoom,#pw-gps,button,a,input,select,label'); }
    function at(e) { var r = stack.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; }
    wrap.addEventListener('pointerdown', function (e) { down = mode && e.isPrimary && e.button === 0 && !inUi(e.target) ? { x: e.clientX, y: e.clientY } : null; }, true);
    wrap.addEventListener('pointerup', function (e) {
      if (!mode || !down || e.button !== 0) { down = null; return; }
      var d = Math.hypot(e.clientX - down.x, e.clientY - down.y); down = null; if (d > 5) return;
      var p = at(e); if (p[0] < 0 || p[0] > 1 || p[1] < 0 || p[1] > 1) return;
      pts.push(p); pxs.push([e.clientX, e.clientY]); draw();
    }, true);
    // while measuring, a click adds a point and nothing else (no photo pin, video or layer popup opens)
    wrap.addEventListener('click', function (e) { if (mode && !inUi(e.target)) { e.stopPropagation(); e.preventDefault(); } }, true);
    wrap.addEventListener('dblclick', function (e) { if (!mode || inUi(e.target)) return; e.stopPropagation(); e.preventDefault(); finish(); }, true);
    wrap.addEventListener('contextmenu', function (e) {
      if (!mode || inUi(e.target)) return; e.preventDefault(); e.stopPropagation();
      if (pts.length) { pts.pop(); pxs.pop(); draw(); }
    }, true);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && mode) setMode(null); });
    function pick(m) {
      var on = mode !== m;
      // one tool at a time: GPS Point goes off
      if (on && window.__pwPick && window.__pwPick.on2d) { var g = document.querySelector('.pw-gps-b'); if (g) g.click(); }
      setMode(on ? m : null);
    }
    if (btns.msrLine) btns.msrLine.addEventListener('click', function () { pick('line'); });
    if (btns.msrArea) btns.msrArea.addEventListener('click', function () { pick('area'); });
    if (btns.msrClear) btns.msrClear.addEventListener('click', function () { shapes = []; pts = []; pxs = []; draw(); });
    // GPS Point on turns the measuring tool off
    var gb = document.querySelector('.pw-gps-b');
    if (gb) gb.addEventListener('click', function () { if (mode) setTimeout(function () { if (window.__pwPick && window.__pwPick.on2d) setMode(null); }, 0); });
    // zooming changes the scale: keep lines and labels the same size on screen
    var prev = window.__meScale; window.__meScale = function (sc) { if (prev) prev(sc); draw(); };
    setInterval(function () { if ((shapes.length || pts.length) && Math.abs(k() - lastK) > 0.001) draw(); }, 200);
    window.addEventListener('resize', function () { setTimeout(draw, 50); });
    // switching cards (2D, 3D, thermal) ends a measurement in progress
    Array.prototype.forEach.call(document.querySelectorAll('.mch'), function (b) { b.addEventListener('click', function () { if (mode) setMode(null); }); });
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
