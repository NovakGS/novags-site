/* Phone map labels (Gregg, Jan 1 2027: "Fix the phone label"). On a phone the 2D map opens with its buttons over the map,
   and a label could sit behind them ("State Natural Area" under the measuring buttons). This moves only the labels and
   arrows that a button or note covers, to the nearest clear spot, and ties a moved label to its marker with a thin line.
   Loaded on every listing and the sample by functions/listings. It reads the labels the listing's own layers script drew
   (js/layers.js, or listing-fixes/peaceful-waters-layers.js), so it needs no change in the Land Intelligence program.
   Computers are left alone. If anything looks unfamiliar, it leaves the label where it was. */
(function () {
  'use strict';
  var d = document;
  if (!window.NV_PHONE || window.__nvLabels) return;
  var stack = d.getElementById('stack'), wrap = stack && (stack.closest('.mapwrap') || stack.parentNode), stage = wrap && (wrap.closest('.stage') || wrap);
  if (!stack || !window.MutationObserver) return;
  window.__nvLabels = 1;
  var NS = 'http://www.w3.org/2000/svg', PAD = 4, fit = null, touched = false, timer = 0, seen = [];

  function rect(e) { var r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; }
  function over(a, b) { return a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1]; }
  function grow(r, n) { return [r[0] - n, r[1] - n, r[2] + n, r[3] + n]; }
  function move(r, x, y) { return [r[0] + x, r[1] + y, r[2] + x, r[3] + y]; }

  // the buttons and notes on top of the map: every painted box over the stage that isn't part of the map itself
  function controls(box) {
    var out = [], big = (box[2] - box[0]) * (box[3] - box[1]) * .5;
    (function walk(e) {
      for (var c = e.firstElementChild; c; c = c.nextElementSibling) {
        if (c === stack || /^(SCRIPT|STYLE)$/.test(c.tagName)) continue;
        if (c.contains(stack)) { walk(c); continue; }
        var s = getComputedStyle(c); if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity === 0) continue;
        var r = rect(c), a = (r[2] - r[0]) * (r[3] - r[1]), painted = !/^(transparent|rgba\(.*, 0\))$/.test(s.backgroundColor) || s.backgroundImage !== 'none';
        if (painted && a > 60 && a < big && over(r, box)) out.push(r);
        else if (!painted || a <= 60) walk(c);
      }
    })(stage);
    return out;
  }

  // what the layers script drew: an arrow per record, then a label per group of arrows, biggest group first
  function callouts(svg, W) {
    var arrows = [], labels = [];
    [].forEach.call(svg.children, function (g) {
      if (g.tagName !== 'g') return;
      var p = g.querySelector('path'), m = p && /translate\(([-\d.]+)[ ,]+([-\d.]+)\)/.exec(p.getAttribute('transform') || ''), t = g.querySelectorAll('text');
      if (m && !t.length) arrows.push({ el: p, x: +m[1], y: +m[2], a: (+(/rotate\(([-\d.]+)/.exec(p.getAttribute('transform')) || [0, 0])[1]) * Math.PI / 180 });
      else if (t.length) labels.push({ el: g });
    });
    var side = function (o) { return o.x > W - 125 ? 'r' : o.x < 125 ? 'l' : o.y < 125 ? 't' : 'b'; }, groups = [];
    arrows.forEach(function (o) {
      o.side = side(o); var pos = /[tb]/.test(o.side) ? o.x : o.y, last = groups[groups.length - 1], prev = last && last[last.length - 1];
      o.pos = pos; if (prev && prev.side === o.side && pos - prev.pos < 200) last.push(o); else groups.push([o]);
    });
    groups = groups.map(function (g, i) { return [g, i]; }).sort(function (p, q) { return q[0].length - p[0].length || p[1] - q[1]; }).map(function (g) { return g[0]; });
    if (groups.length !== labels.length) return [];
    labels.forEach(function (l, i) { l.to = groups[i]; });
    return labels;
  }

  function line(g, o, r, k) {   // from the marker to the nearest point of the label
    var x = Math.max(r[0], Math.min(r[2], o[0])), y = Math.max(r[1], Math.min(r[3], o[1]));
    if (Math.hypot(x - o[0], y - o[1]) < 16) return;
    var l = d.createElementNS(NS, 'path');
    l.setAttribute('d', 'M' + (o[0] - fit.x) / k + ' ' + (o[1] - fit.y) / k + 'L' + (x - fit.x) / k + ' ' + (y - fit.y) / k);
    l.setAttribute('fill', 'none'); l.setAttribute('stroke', '#fff'); l.setAttribute('stroke-width', 1.2 / k); l.setAttribute('opacity', '.85'); l.setAttribute('data-nvl', '1');
    g.insertBefore(l, g.firstChild);
  }
  function textBox(g) {   // on screen, as the map first opens
    var b = [Infinity, Infinity, -Infinity, -Infinity];
    [].forEach.call(g.querySelectorAll('text'), function (t) { var q = t.getBBox(); if (!q.width) return; b = [Math.min(b[0], q.x), Math.min(b[1], q.y), Math.max(b[2], q.x + q.width), Math.max(b[3], q.y + q.height)]; });
    return b[0] === Infinity ? null : [b[0] * fit.k + fit.x, b[1] * fit.k + fit.y, b[2] * fit.k + fit.x, b[3] * fit.k + fit.y];
  }
  function place(t, x, y) {   // a label keeps its size by scaling about its own point, so that point moves with it
    t.setAttribute('x', x); t.setAttribute('y', y); if (t.style.transformOrigin) t.style.transformOrigin = x + 'px ' + y + 'px';
  }
  function moveText(t, x, y) {
    var a = +t.getAttribute('x'), b = +t.getAttribute('y'); t.setAttribute('data-nvx', a + '|' + b); place(t, a + x / fit.k, b + y / fit.k);
  }
  function reset(svg) {
    [].forEach.call(svg.querySelectorAll('[data-nvl]'), function (l) { l.remove(); });
    [].forEach.call(svg.querySelectorAll('[data-nvt]'), function (e) { var v = e.getAttribute('data-nvt'); if (v) e.setAttribute('transform', v); else e.removeAttribute('transform'); e.removeAttribute('data-nvt'); });
    [].forEach.call(svg.querySelectorAll('[data-nvx]'), function (t) { var v = t.getAttribute('data-nvx').split('|'); t.removeAttribute('data-nvx'); place(t, v[0], v[1]); });
    [].forEach.call(svg.querySelectorAll('[data-nvh]'), function (e) { e.style.display = ''; e.removeAttribute('data-nvh'); });
  }
  function shift(e, x, y) {   // screen distance, kept in map units so it pans and zooms with the map
    var was = e.getAttribute('transform') || ''; e.setAttribute('data-nvt', was);
    e.setAttribute('transform', 'translate(' + x / fit.k + ' ' + y / fit.k + ')' + (was ? ' ' + was : ''));
  }

  function run() {
    timer = 0;
    if (!stack.getClientRects().length) return;
    var svgs = [].slice.call(stack.querySelectorAll('svg.pw-near.on')), vb = svgs[0] && svgs[0].viewBox.baseVal; if (!vb || !vb.width) return;
    var sr = rect(stack), k = (sr[2] - sr[0]) / vb.width, box = rect(wrap);
    if (!touched) fit = { k: k, x: sr[0], y: sr[1], w: box[2] - box[0] };   // the view the map opens with
    if (!fit) return;
    var same = Math.abs(k - fit.k) < fit.k * .02, ctl = controls(box).map(function (r) { return grow(r, PAD); }), jobs = [], taken = [];
    var hidden = function (r) { return ctl.some(function (c) { return over(r, c); }); }, out = function (r) { return r[0] < box[0] + 4 || r[2] > box[2] - 4 || r[1] < box[1] + 4 || r[3] > box[3] - 4; };
    var onScreen = function (r) { return r[2] > box[0] && r[0] < box[2] && r[3] > box[1] && r[1] < box[3]; };
    svgs.forEach(function (s) {
      reset(s); var c = callouts(s, vb.width);
      if (c.length) { c.forEach(function (l) { jobs.push(l); }); return; }
      var dots = [].filter.call(s.children, function (e) { return e.tagName === 'circle'; }), gs = [].filter.call(s.children, function (e) { return e.tagName === 'g' && e.querySelector('text'); });
      if (dots.length && dots.length === gs.length * 2) {   // wells and bedrock: a dot (two rings) and a label each, redrawn as the map zooms
        if (!same) return;
        gs.forEach(function (g, i) { var o = dots[i * 2]; jobs.push({ el: g, to: [{ x: +o.getAttribute('cx'), y: +o.getAttribute('cy'), still: 1 }] }); });
      } else [].forEach.call(s.querySelectorAll('text'), function (t) {   // the boundary's own lengths: keep off them
        var q = t.getBBox(), m = /rotate\(\s*([-\d.]+)[ ,]+([-\d.]+)[ ,]+([-\d.]+)/.exec(t.getAttribute('transform') || ''); if (!q.width) return;
        var css = /rotate\(([-\d.]+)deg/.exec(t.style.transform), at = (t.style.transformOrigin || '').match(/-?[\d.]+/g); if (css && at) m = [0, css[1], at[0], at[1]];
        var a = m ? m[1] * Math.PI / 180 : 0, cx = q.x + q.width / 2, cy = q.y + q.height / 2, mx = m ? +m[2] : cx, my = m ? +m[3] : cy, c = Math.cos(a), n = Math.sin(a);
        var x = mx + (cx - mx) * c - (cy - my) * n, y = my + (cx - mx) * n + (cy - my) * c, w = (Math.abs(q.width * c) + Math.abs(q.height * n)) / 2, h = (Math.abs(q.width * n) + Math.abs(q.height * c)) / 2;
        taken.push([(x - w) * fit.k + fit.x, (y - h) * fit.k + fit.y, (x + w) * fit.k + fit.x, (y + h) * fit.k + fit.y]);
      });
    });
    jobs.forEach(function (j) {
      j.r = textBox(j.el);
      j.to.forEach(function (o) { o.sx = o.x * fit.k + fit.x; o.sy = o.y * fit.k + fit.y; o.c = [o.sx - 7, o.sy - 7, o.sx + 7, o.sy + 7]; });
    });
    jobs = jobs.filter(function (j) { return j.r; });
    // arrows first: one behind a button slides along its own line toward the middle of the map, so it still points the right way
    // the map's other words (Point, contour heights): kept clear where there's room, not at any cost
    var words = touched ? [] : [].filter.call(stack.querySelectorAll('svg text'), function (t) { return !t.closest('svg.pw-near'); }).slice(0, 400).map(rect).filter(function (r) { return r[2] > r[0] && onScreen(r); });
    jobs.forEach(function (j) {
      j.to.forEach(function (o) {
        o.dx = o.dy = 0; if (o.still || (!hidden(o.c) && !out(o.c))) return;
        for (var n = 4; n < 320; n += 4) {
          var x = -Math.cos(o.a) * n, y = -Math.sin(o.a) * n, c = move(o.c, x, y);
          if (!hidden(c) && !out(c) && !taken.some(function (t) { return over(c, t); })) { o.dx = x; o.dy = y; j.slid = 1; break; }
        }
      });
      j.bad = (onScreen(j.r) && (hidden(j.r) || out(j.r))) || j.slid;
      if (!j.bad) taken.push(j.r);
      j.to.forEach(function (o) { taken.push(move(o.c, o.dx, o.dy)); });
    });
    // and off the boundary line, which reads like a strike-through behind a label: small boxes along it
    var edge = [], bn = String((window.__pwVec && window.__pwVec.boundary) || '').match(/-?\d+(\.\d+)?/g) || [];
    for (var i = 0; i + 1 < bn.length && i < 4000; i += 2) {
      var e = (i + 2) % (bn.length - bn.length % 2), p = [bn[i] * fit.k + fit.x, bn[i + 1] * fit.k + fit.y], q = [bn[e] * fit.k + fit.x, bn[e + 1] * fit.k + fit.y], m = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 8) || 1;
      for (var u = 0; u < m && edge.length < 1500; u++) { var ex = p[0] + (q[0] - p[0]) * u / m, ey = p[1] + (q[1] - p[1]) * u / m; edge.push([ex - 2, ey - 2, ex + 2, ey + 2]); }
    }
    jobs.forEach(function (j) {
      j.to.forEach(function (o) { if (o.dx || o.dy) shift(o.el, o.dx, o.dy); });
      if (!j.bad) return;
      var n = j.to.length, mx = 0, my = 0; j.to.forEach(function (o) { mx += (o.sx + o.dx) / n; my += (o.sy + o.dy) / n; });
      // the nearest clear spot to its marker; straight beside or under it wins over a diagonal
      var w = j.r[2] - j.r[0], h = j.r[3] - j.r[1], best = null, cost = Infinity;
      for (var y = box[1] + 4; y + h < box[3] - 4; y += 4) for (var x = box[0] + 4; x + w < box[2] - 4; x += 4) {
        var gx = Math.max(x - mx, mx - x - w, 0), gy = Math.max(y - my, my - y - h, 0), v = Math.hypot(gx, gy) + Math.abs(x + w / 2 - mx) * .1 + Math.abs(y + h / 2 - my) * .1;
        if (v >= cost) continue;
        var r = [x, y, x + w, y + h], g = grow(r, 2);
        if (hidden(r) || taken.some(function (t) { return over(g, t); })) continue;
        v += 14 * words.filter(function (t) { return over(r, t); }).length; if (v >= cost) continue;
        if (edge.some(function (t) { return over(r, t); })) { v += 30; if (v >= cost) continue; }
        best = r; cost = v;
      }
      if (!best || cost > 260) { taken.push(j.r); return; }
      taken.push(best);
      [].forEach.call(j.el.querySelectorAll('path,line'), function (l) { l.style.display = 'none'; l.setAttribute('data-nvh', '1'); });   // its old line
      [].forEach.call(j.el.querySelectorAll('text'), function (t) { moveText(t, best[0] - j.r[0], best[1] - j.r[1]); });
      j.to.forEach(function (o) { line(j.el, [o.sx + o.dx, o.sy + o.dy], best, fit.k); });
    });
  }
  function soon() { if (!timer) timer = setTimeout(function () { try { run(); } catch (e) { timer = 0; } }, 60); }

  function watch() {   // the layers script empties and refills these drawings whenever a layer is switched
    [].forEach.call(stack.querySelectorAll('svg.pw-near'), function (s) { if (seen.indexOf(s) < 0) { seen.push(s); new MutationObserver(soon).observe(s, { childList: true }); } });
    soon();
  }
  new MutationObserver(watch).observe(stack, { childList: true });
  new MutationObserver(function () { if (!touched) soon(); }).observe(stage, { childList: true });
  ['pointerdown', 'wheel'].forEach(function (t) { stage.addEventListener(t, function () { touched = true; }, { capture: true, passive: true }); });
  var zr = d.getElementById('zreset'); if (zr) zr.addEventListener('click', function () { [300, 900, 1800].forEach(function (t, i) { setTimeout(function () { if (!i) touched = false; if (!touched) soon(); }, t); }); });
  stack.addEventListener('transitionend', function () { if (!touched) soon(); });   // back to the whole property
  // the page places the map in steps as it opens: follow until someone touches it
  var at = ''; new MutationObserver(function () { if (!touched && at !== stack.style.transform) { at = stack.style.transform; soon(); } }).observe(stack, { attributes: true, attributeFilter: ['style'] });
  if (window.ResizeObserver) new ResizeObserver(function () { if (!touched) soon(); }).observe(wrap);   // the tab opens, or the phone turns
  watch(); [600, 1500, 3000].forEach(function (t) { setTimeout(function () { if (!touched) soon(); }, t); });
})();
