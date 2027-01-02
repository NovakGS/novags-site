/* Novak|GS client page order hub: How It Works steps open in the right pane; Step 1 is the Requested Land Intelligence Package/Service form. */
(function () {
  'use strict';
  var pilot = document.getElementById('pp-pilot');
  var stepsEl = pilot && pilot.querySelector('.hsteps');
  var CUR_PDF = '/land-intelligence/NovakGS_Land-Intelligence-Packages.pdf?v=5', CUR_THUMB = '/land-intelligence/comparison-thumb.webp?v=5';
  var HUB_BASE = (document.currentScript && document.currentScript.src) ? new URL('.', document.currentScript.src).href : '/client-order/';
  // Page strip (same behaviour as the home page's service books): drag an edge, tap or swipe a page, or pick a key
  function ohmInit(ms) {
    if (!ms) return;
    var each = function (l, f) { Array.prototype.forEach.call(l, f); };
    var mq = window.matchMedia ? function (q) { return window.matchMedia(q).matches; } : function () { return false; };
    var reduce = mq('(prefers-reduced-motion: reduce)');
    var stage = ms.querySelector('.ohm-stage'), layers = ms.querySelectorAll('.ohm-layer'), handles = ms.querySelectorAll('.ohm-handle'),
        labels = ms.querySelectorAll('.ohm-label'), keys = ms.querySelectorAll('.ohm-key'), live = ms.querySelector('.ohm-sr'), reset = ms.querySelector('.ohm-reset'),
        still = ms.hasAttribute('data-static'),
        n = layers.length, W = 1, H = 1, cur = -1, open = -2, anim = null, liveT = null, small = mq('(max-width: 640px)'), pos = [];
    function even() { var t = []; for (var j = 0; j < n - 1; j++) t.push((j + 1) / n); return t; }
    pos = even();
    function fan(k) { var o = small ? 0.5 : 0.6, s = (1 - o) / (n - 1), t = []; for (var j = 0; j < n - 1; j++) t.push(j < k ? (j + 1) * s : j * s + o); return t; }
    function used() { ms.classList.add('used'); }
    function fitTabs() { each(labels, function (l) { var nm = l.querySelector('.nm'), c = l.className; l.className = 'ohm-label v'; nm.textContent = l.getAttribute('data-full'); l._full = l.offsetTop + l.offsetHeight <= H - 12; l.className = c; }); }
    function measure() { var b = stage.getBoundingClientRect(); W = b.width || 1; H = b.height || 1; }
    function setCur(k) {
      if (k === cur) return; cur = k;
      each(keys, function (b, j) { if (j === k) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
      if (live) { clearTimeout(liveT); liveT = setTimeout(function () { live.textContent = 'Showing ' + keys[k].getAttribute('data-name'); }, 450); }
    }
    function render() {
      var k, ws = [];
      for (k = 1; k < n; k++) layers[k].style.clipPath = 'inset(0 0 0 ' + (pos[k - 1] * 100).toFixed(3) + '%)';
      each(handles, function (h, j) {
        var x = pos[j] * W, r = h.querySelector('.ohm-range');
        h.style.left = (pos[j] * 100).toFixed(3) + '%';
        h.style.setProperty('--nudge', (x > W - 36 ? W - 36 - x : 0).toFixed(1) + 'px');
        h.classList.toggle('flat', pos[j] > 0.998);
        if (r) r.value = Math.round(pos[j] * 1000); if (r) r.setAttribute('aria-valuetext', Math.round(pos[j] * 100) + '% from the left');
      });
      var best = 0, bw = -1, second = -1;
      each(labels, function (l, k) {
        var a = k ? pos[k - 1] : 0, b = k < n - 1 ? pos[k] : 1, w = (b - a) * W, nm = l.querySelector('.nm'), mode = w >= 140 ? '' : (w >= 26 ? ' v' : ' off'), txt;
        l.classList.toggle('v', mode === ' v'); l.classList.toggle('off', mode === ' off');
        if (mode === '') { l.style.left = (a * W + 12).toFixed(1) + 'px'; l.style.maxWidth = Math.max(0, w - 24).toFixed(1) + 'px'; txt = w < 200 ? 'data-short' : 'data-full'; }
        else { l.style.left = ((a + b) / 2 * W).toFixed(1) + 'px'; l.style.maxWidth = 'none'; txt = l._full ? 'data-full' : 'data-short'; }
        txt = l.getAttribute(txt); if (nm.textContent !== txt) nm.textContent = txt;
        ws.push(w); if (w > bw + 0.5) { bw = w; best = k; }
      });
      for (k = 0; k < n; k++) if (k !== best && ws[k] > second) second = ws[k];
      setCur(best);
      var o = bw > second * 1.25 ? best : -1;
      if (o !== open) { open = o; ms.classList.toggle('has-open', o >= 0); each(layers, function (L, j) { L.classList.toggle('open', j === o); }); }
    }
    function setPos(j, v) { v = Math.max(0, Math.min(1, v)); pos[j] = v; for (var m = 0; m < pos.length; m++) { if (m < j && pos[m] > v) pos[m] = v; if (m > j && pos[m] < v) pos[m] = v; } render(); }
    function stop() { if (anim) { cancelAnimationFrame(anim); anim = null; ms.classList.remove('turning'); } }
    function turn(t, done) {
      stop(); used();
      if (reduce) { pos = t; render(); if (done) done(); return; }
      var from = pos.slice(), t0 = null, D = 560; ms.classList.add('turning');
      function step(now) {
        if (t0 === null) t0 = now;
        var p = Math.min(1, (now - t0) / D), e = 1 - Math.pow(1 - p, 3);
        for (var j = 0; j < pos.length; j++) pos[j] = from[j] + (t[j] - from[j]) * e;
        render();
        if (p < 1) anim = requestAnimationFrame(step); else { anim = null; ms.classList.remove('turning'); if (done) done(); }
      }
      anim = requestAnimationFrame(step);
    }
    function goTo(k) { if (k >= 0 && k < n) turn(fan(k)); }
    if (still) handles = [];
    each(handles, function (h, j) {
      var hit = h.querySelector('.ohm-hit'), r = h.querySelector('.ohm-range'), group = null, pick = -1, sx = 0, moved = false;
      hit.addEventListener('pointerdown', function (e) {
        if (e.button > 0) return;
        stop(); measure();
        var x = pos[j] * W; group = [];
        for (var m = 0; m < pos.length; m++) if (Math.abs(pos[m] * W - x) < 3) group.push(m);
        pick = group.length > 1 ? -1 : j; sx = e.clientX; moved = false;
        try { hit.setPointerCapture(e.pointerId); } catch (_) {}
        e.preventDefault();
      });
      hit.addEventListener('pointermove', function (e) {
        if (!group) return;
        var dx = e.clientX - sx;
        if (!moved) { if (Math.abs(dx) < 4) return; moved = true; used(); if (pick < 0) pick = dx < 0 ? group[0] : group[group.length - 1]; }
        handles[pick].classList.add('drag');
        var b = stage.getBoundingClientRect(); setPos(pick, (e.clientX - b.left) / b.width);
      });
      function end() { group = null; pick = -1; each(handles, function (x) { x.classList.remove('drag'); }); }
      hit.addEventListener('pointerup', function () { if (group && !moved) { var e = group[group.length - 1]; goTo(open === e + 1 ? e : e + 1); } end(); });
      hit.addEventListener('pointercancel', end); hit.addEventListener('lostpointercapture', end);
      r.addEventListener('input', function () { stop(); used(); measure(); setPos(j, r.value / 1000); });
    });
    var down = null;
    if (!still) stage.addEventListener('pointerdown', function (e) { if (e.button > 0 || e.target.closest('.ohm-hit,.ohm-reset')) return; down = { x: e.clientX, y: e.clientY }; });
    stage.addEventListener('pointercancel', function () { down = null; });
    stage.addEventListener('pointerup', function (e) {
      if (!down || still) return;
      var dx = e.clientX - down.x, dy = e.clientY - down.y; down = null;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.5) { goTo(dx < 0 ? cur + 1 : cur - 1); return; }
      if (Math.abs(dx) > 8 || Math.abs(dy) > 8) return;
      var b = stage.getBoundingClientRect(), x = (e.clientX - b.left) / b.width, k = 0;
      for (var m = 0; m < pos.length; m++) if (pos[m] <= x) k = m + 1;
      if (k !== open) goTo(k);
    });
    each(keys, function (b, k) { b.addEventListener('click', function () { goTo(k); }); });
    if (reset) reset.addEventListener('click', function () { turn(even(), function () { ms.classList.remove('used'); }); });
    function resize() { measure(); fitTabs(); var s = mq('(max-width: 640px)'); if (s !== small) { small = s; if (open >= 0 && !anim) pos = fan(open); } render(); }
    resize();
    if (window.ResizeObserver) new ResizeObserver(resize).observe(stage); else window.addEventListener('resize', resize);
  }
  var main = document.querySelector('.pstage:not(.psample)');
  var sample = document.querySelector('.psample');
  if (!pilot || !stepsEl || !main) return;

  // UC Hunting Properties fonts and colors (Gregg, Dec 14): Open Sans, UCHP olive accent, brown in place of blue,
  // and UCHP's "New" green for status chips. Only colors and fonts change; map imagery and map-legend swatches stay as they are.
  (function () {
    if (!document.getElementById('uch')) return;
    var lk = document.createElement('link');
    lk.rel = 'stylesheet';
    lk.href = 'https://fonts.googleapis.com/css2?family=Open+Sans:wght@400;500;600;700;800&display=swap';
    document.head.appendChild(lk);
    var ORX = /#e8711a|#e8721c|#f4a261|#c25a0e|#b4520c/gi;
    function fixText(t) {
      t = t.replace(/var\(--or,\s*#e872?1[ac]\)/gi, 'var(--or)')
        .replace(/rgba\(\s*232\s*,\s*11[34]\s*,\s*2[68]\s*,\s*([\d.]+)\s*\)/g, 'rgba(var(--or-rgb),$1)')
        .replace(/rgba\(\s*244\s*,\s*162\s*,\s*97\s*,\s*([\d.]+)\s*\)/g, 'rgba(var(--or-rgb),$1)')
        .replace(/rgba\(\s*70\s*,\s*119\s*,\s*160\s*,\s*([\d.]+)\s*\)/g, 'rgba(var(--blue-rgb),$1)')
        .replace(/#4677a0/gi, 'var(--blue)')
        .replace(/#fdf1e9/gi, '#f1f4ec').replace(/#fff7f0/gi, '#f6f8f2')
        .replace(/'Roboto Mono',\s*Consolas,\s*monospace/g, "'Open Sans',Helvetica,Arial,sans-serif")
        .replace(/"Roboto Mono"|'Roboto Mono'|Roboto Mono/g, "'Open Sans'")
        .replace(/\bRoboto\b/g, "'Open Sans'");
      // text on an accent background follows the accent: white on the dark olive, near-black on the light olive
      t = t.replace(/\{([^{}]*)\}/g, function (m, d) {
        if (!/background(-color)?:\s*(#e8711a|#e8721c|var\(--or)/i.test(d)) return m;
        return '{' + d.replace(/(^|;)\s*color:\s*(#12161c|#fff|#ffffff)(\s*!important)?/gi, '$1color:var(--on-or)$3') + '}';
      });
      return t.replace(ORX, 'var(--or)');
    }
    [].forEach.call(document.querySelectorAll('style'), function (st) {
      if (st.id === 'oh-uc-theme') return;
      var t = st.textContent, n = fixText(t);
      if (n !== t) st.textContent = n;
    });
    [].forEach.call(document.querySelectorAll('[style]'), function (el) {
      if (el.closest('.viewer,.mkey,.stack,.leaflet-container')) return;
      var t = el.getAttribute('style'), n = fixText(t);
      if (n !== t) el.setAttribute('style', n);
    });
    [].forEach.call(document.querySelectorAll('svg [fill],svg [stroke]'), function (el) {
      if (el.closest('.viewer,.mkey,.stack,.leaflet-container')) return;
      ['fill', 'stroke'].forEach(function (a) { var v = el.getAttribute(a); if (v && ORX.test(v)) el.setAttribute(a, 'var(--or)'); ORX.lastIndex = 0; });
    });
    var st = document.createElement('style');
    st.id = 'oh-uc-theme';
    st.textContent =
      ':root{--or:#a3b98a;--or-rgb:163,185,138;--on-or:#12161c;--blue:#cb9865;--blue-rgb:203,152,101}' +
      'html[data-theme="light"]{--or:#556d3d;--or-rgb:85,109,61;--on-or:#fff;--blue:#734d26;--blue-rgb:115,77,38;--bg:#f4f4f4;--ink:#191919;--muted:#555555;--label:#4a4a4a;--faint:#6b6b6b;--panel:#ffffff;--panel-solid:#fafafa;--edge:rgba(25,25,25,.13);--hair:rgba(25,25,25,.08);--edge2:rgba(25,25,25,.22)}' +
      '[data-dark]{--or:#a3b98a;--or-rgb:163,185,138;--on-or:#12161c;--blue:#cb9865;--blue-rgb:203,152,101}' +
      '.hl-root,.hl-root button,.hl-root input,.hl-root select,.hl-root textarea{font-family:\'Open Sans\',Helvetica,Arial,sans-serif}' +
      '.uc-s{background:#319f59;color:#fff}' +
      // Gregg, Dec 14: the navy "Your web team:" tags in UC colors; the orange "Novak|GS:" tags stay Novak orange
      '.who.who-x{background:var(--or);color:var(--on-or);border-color:var(--or)}' +
      // the page gives these cards fixed light backgrounds; in dark mode they need dark ones
      'html:not([data-theme="light"]) .smpi,html:not([data-theme="light"]) .smp-pdf a{background:var(--panel-solid);border-color:var(--edge)}' +
      'html:not([data-theme="light"]) .smpi{border-left-color:var(--or)}' +
      'html:not([data-theme="light"]) .smpi-ft{background:rgba(var(--or-rgb),.10);border-color:var(--or)}' +
      'html:not([data-theme="light"]) .smp-in .smp-pdf a{background:var(--panel-solid)}' +
      'html:not([data-theme="light"]) .soon{background:rgba(var(--or-rgb),.08)}' +
      'html:not([data-theme="light"]) .smpi span,html:not([data-theme="light"]) .smp-pdf span,html:not([data-theme="light"]) .soon,html:not([data-theme="light"]) .smpi-ft .ft-how{color:var(--muted)}' +
      'html:not([data-theme="light"]) .smpi-ft span,html:not([data-theme="light"]) .smpi-ft span strong,html:not([data-theme="light"]) .smpi-ft .ft-bold{color:var(--ink)}';
    document.head.appendChild(st);
    // the pricing note names the add-on column by its color, which is now green
    var tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), tn;
    while ((tn = tw.nextNode())) if (tn.nodeValue.indexOf('orange column') > -1) tn.nodeValue = tn.nodeValue.replace('orange column', 'green column');
  })();

  // Header: Travis's logos stay on the left, the Novak|GS logo moves to the right side,
  // and the pill reads as his company's private portal (Gregg, Dec 14)
  ['uch', 'uch-mini'].forEach(function (id) {
    var h = document.getElementById(id); if (!h) return;
    var x = h.querySelector('.uch-pair .uch-x'); if (x) x.remove();
    var nl = h.querySelector('.uch-pair .uch-nlogo'), act = h.querySelector('.uch-act');
    if (nl && act) { nl.classList.add('oh-nr'); act.insertBefore(nl, act.firstChild); }
    var pill = h.querySelector('.uch-t .for');
    // Gregg, Dec 16: the pill reads just "Founding Partner"; the title is "Company Portal", with the two company
    // names under it as a smaller sub-title in the UCHP green (main header only; the compact header keeps one line)
    if (pill) pill.innerHTML = '<i></i>Founding Partner';
    // Gregg, Dec 14: the text beside the pill becomes one large bold title
    var tp = h.querySelector('.uch-t p');
    if (tp) {
      tp.className = 'oh-ttl'; tp.textContent = 'Company Portal';
      if (id === 'uch' && !h.querySelector('.oh-sttl')) {
        var st = document.createElement('p'); st.className = 'oh-sttl';
        st.textContent = 'UC Hunting Properties & United Country Midwest Lifestyle Properties';
        tp.parentNode.insertBefore(st, tp.nextSibling);
      }
    }
  });
  // Gregg, Dec 15: the portal is named "UC Hunting Properties & United Country Midwest Lifestyle Properties Portal"
  if (/UCHP-UCMLP|hamele-26-244/i.test(location.pathname)) document.title = 'UC Hunting Properties & United Country Midwest Lifestyle Properties Portal | Novak Geospatial Solutions\u2122';

  // Header: the Novak|GS tagline in Novak orange capitals under the logo, Menu and theme switch row,
  // stretched to that row's full width (Gregg, Dec 14). Main header only; the compact header stays one line.
  (function () {
    var h = document.getElementById('uch'), act = h && h.querySelector('.uch-act'); if (!act || act.querySelector('.oh-tag')) return;
    var row = document.createElement('div'); row.className = 'oh-actr';
    while (act.firstChild) row.appendChild(act.firstChild);
    var tag = document.createElement('p'); tag.className = 'oh-tag'; tag.textContent = 'Elevated Data | Grounded Truth';
    act.classList.add('oh-actw'); act.appendChild(row); act.appendChild(tag);
    function fit() {
      tag.style.letterSpacing = '0px'; tag.style.marginRight = '0px';
      var w = row.getBoundingClientRect().width, r = document.createRange(); r.selectNodeContents(tag);
      var tw = r.getBoundingClientRect().width, n = tag.textContent.length;
      if (!w || !tw) return;
      var ls = Math.max(0, (w - tw) / (n - 1));
      tag.style.letterSpacing = ls.toFixed(2) + 'px'; tag.style.marginRight = (-ls).toFixed(2) + 'px';
    }
    fit(); window.addEventListener('resize', fit);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);
    var lg = row.querySelector('img'); if (lg && !lg.complete) lg.addEventListener('load', fit);
  })();

  // How It Works heading: no "First" (Gregg, Dec 14)
  (function () { var h = document.querySelector('#the-test h2'); if (h && /Six Steps to Your First Listing/.test(h.textContent)) h.textContent = 'Six Steps to Your Listing'; })();

  // ---- prices: a base for each listing plus a rate for each acre ----
  var PK = [
    { key: 'see', name: 'See', full: 'Listing Media', base: 199, rate: 3.40 },
    { key: 'read', name: 'Read', full: 'Mapped & Measured', base: 449, rate: 4.75 },
    { key: 'know', name: 'Know', full: 'Acreage & Buildability', base: 649, rate: 6.75 },
    { key: 'exp', name: 'Experience', full: 'Recreation & Complete Land', base: 799, rate: 8.50 }
  ];
  var P3D = { base: 149, rate: 4.50 };
  // Novak360 (Gregg, Dec 30): included with 'Experience', an add-on to the others. Its price is only in client-order/novak360-price.json;
  // until that file has loaded, the choice stays hidden and nothing is added to the estimate.
  var N360 = null;
  var NO_GROUND = 50;
  function priceOf(o, ac) { return Math.round(o.base + o.rate * ac); }
  // a package plus the 3D map never costs more than 'Experience' at the same acreage (Gregg, Dec 22)
  function add3d(o, ac) { return Math.max(0, Math.min(priceOf(P3D, ac), priceOf(PK[3], ac) - priceOf(o, ac))); }
  // Novak360 after the 3D map: the package and both add-ons together stop at the 'Experience' price too
  function add360(o, ac, with3d) { return N360 ? Math.max(0, Math.min(priceOf(N360, ac), priceOf(PK[3], ac) - priceOf(o, ac) - (with3d ? add3d(o, ac) : 0))) : 0; }
  function rate360() { return N360.rate ? rateTxt(N360) : usd(N360.base); }
  function skipSee(ac) { return Math.round(priceOf(PK[0], ac) * 0.75); }
  function rateTxt(o) { return usd(o.base) + ' + $' + o.rate.toFixed(2) + '/acre'; }
  function acTxt(ac) { return (Math.round(ac * 100) / 100).toLocaleString('en-US') + ' acres'; }
  function usd(n) { return '$' + Math.round(n).toLocaleString('en-US'); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  // ---- Peaceful Waters portal package cards (Gregg, Dec 15): package name as the big title, full name as the small
  //      label, cards about a third shorter, Peaceful Waters thumbnails, and Listing Media's three kinds of files ----
  var PW_PORTAL = /\/client-portals\/uchp-ucmlp\/|\/clientportals\/UCHP-UCMLP\/|\/clients\/hamele-26-244\//i.test(location.pathname);
  function pkName(t) { return String(t || '').replace(/[‘’'"]/g, '').replace(/\s*((the\s+)?Land\s+)?Package\b[\s\S]*$/i, '').trim(); }
  function pwCards() {
    if (!PW_PORTAL) return;
    var wrap = document.querySelector('.li-pk2'); if (!wrap || wrap.classList.contains('pw-pk')) return;
    var cards = wrap.querySelectorAll('.pk'); if (!cards.length) return;
    wrap.classList.add('pw-pk');
    var css = document.createElement('style');
    css.textContent =
      '@media(min-width:641px){.li-pk2.pw-pk.pk-stack .pk{grid-template-columns:minmax(160px,27%) 1fr}}' +
      '.li-pk2.pw-pk .pk>img,.li-pk2.pw-pk .pk>.lmg{min-height:0!important;height:100%;max-height:100%}' +
      '.li-pk2.pw-pk .pk>.lmg img{min-height:0!important}' +
      '.li-pk2.pw-pk .pk-t{padding:10px 16px 11px!important;gap:3px!important}' +
      '.li-pk2.pw-pk .pkhead>b{font-size:11.5px!important;letter-spacing:.1em}' +
      '.li-pk2.pw-pk .pkhead>b::before,.li-pk2.pw-pk .pkhead>b::after{content:none!important}' +
      '.li-pk2.pw-pk .pk-t strong{font-size:21px!important;line-height:1.15!important}' +
      '.li-pk2.pw-pk .pk-base{font-size:12.5px}' +
      '.li-pk2.pw-pk ul.pkl{margin:2px 0 0!important;column-count:2;column-gap:22px}' +
      '.li-pk2.pw-pk ul.pkl li{break-inside:avoid;margin:0 0 3px!important;padding-top:0!important;padding-bottom:0!important;line-height:1.3!important}' +
      '.li-pk2.pw-pk .pkf{font-size:13px!important}' +
      '.li-pk2.pw-pk cite.pkn{font-size:11.5px!important;line-height:1.25!important}' +
      '.li-pk2.pw-pk .pk[data-pkg="See"] .pk-t>span{font-size:13.5px!important;line-height:1.35!important}' +
      '.li-pk2.pw-pk .pw-lm{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin:3px 0 0}' +
      '.li-pk2.pw-pk .pw-lm div{border:1px solid rgba(127,127,127,.35);border-radius:7px;padding:4px 7px;font-size:11.5px;line-height:1.25}' +
      '.li-pk2.pw-pk .pw-lm b{display:block;font-size:12px;margin-bottom:1px;color:#e8711a}' +
      '@media(max-width:900px){.li-pk2.pw-pk ul.pkl{column-count:1}}' +
      '@media(max-width:640px){.li-pk2.pw-pk .pk>img,.li-pk2.pw-pk .pk>.lmg{height:140px!important;max-height:140px;width:100%;object-fit:cover;overflow:hidden}.li-pk2.pw-pk .pk>.lmg img{height:100%!important;object-fit:cover}.li-pk2.pw-pk .pw-lm{grid-template-columns:1fr}}';
    document.head.appendChild(css);
    var MAP = { Read: ['fan-parcels.webp', 'Peaceful Waters leaf-off aerial map with parcel lines'],
                Know: ['fan-soils.webp', 'Peaceful Waters soils map'],
                Experience: ['fan-thermal.webp', 'Peaceful Waters night thermal map'] };
    cards.forEach(function (c) {
      var b = c.querySelector('.pkhead b'), s = c.querySelector('.pk-t strong'); if (!b || !s) return;
      var name = pkName(b.textContent), full = s.textContent.trim(); if (!name) return;
      c.dataset.pkg = name;
      s.textContent = '‘' + name + '’ the Land Package';
      b.textContent = full;
      var m = MAP[name], im = null; c.querySelectorAll('img').forEach(function (x) { if (!im && !x.closest('.lmg') && !x.closest('.pk-t')) im = x; });
      if (m && im) { im.src = HUB_BASE + m[0]; im.removeAttribute('srcset'); im.alt = m[1]; }
      if (name === 'See' && !c.querySelector('.pw-lm')) {
        var lm = document.createElement('div'); lm.className = 'pw-lm';
        lm.innerHTML = '<div><b>MLS-Ready</b>Photos and videos sized and numbered to the MLS rules, ready to upload.</div>' +
          '<div><b>Full Resolution</b>Full-size photos and videos for print, websites, and social media.</div>' +
          '<div><b>Parcel Lines &amp; Clean</b>Versions with the property lines marked, plus clean versions without them.</div>';
        var t = c.querySelector('.pk-t'); if (t) t.appendChild(lm);
        pwSeeThumbs(c);
      }
    });
  }
  // 'See' card: four of the Peaceful Waters MLS photos (three clean, one with parcel lines), from the portal's own MLS files
  function pwSeeThumbs(c) {
    var imgs = c.querySelectorAll('.lmg img'); if (!imgs.length) return;
    var JB = location.pathname.replace(/[^/]*$/, '');
    fetch(JB + 'mls/mls.json', { cache: 'no-store', credentials: 'same-origin' }).then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (M) {
      var clean = {}, parcel = {};
      (M.groups || []).forEach(function (g) {
        if (g.kind === 'video') return;
        (g.items || []).forEach(function (it) {
          var f = it.f || '', mm = f.split('/').pop().match(/-(\d{2})(?:_|\.)/); if (!mm || !it.t) return;
          ((/parcel/i.test(f) || /parcel|property line/i.test(g.title || '')) ? parcel : clean)[mm[1]] = it.t;
        });
      });
      var pick = [clean['01'], clean['02'], clean['10'], parcel['07'] || clean['07']];
      if (pick.some(function (p) { return !p; })) return;
      function u(p) { return /^\//.test(p) ? p : JB + p.split('/').map(encodeURIComponent).join('/'); }
      imgs.forEach(function (im, i) { if (pick[i]) { im.src = u(pick[i]); im.removeAttribute('srcset'); im.alt = 'Aerial photo of Peaceful Waters'; } });
    }).catch(function () {});
  }
  // Pricing tab, right pane: no 3D Interactive Map card above the packages (Gregg, Jan 1). Its price, its add-on box and the
  // What You Get card stay. The stored portal pages still hold the card, so it comes off here.
  function no3dCard() {
    if (!PW_PORTAL) return;
    document.querySelectorAll('.pstage:not(.psample) .fly').forEach(function (c) {
      var h = c.querySelector('h3'); if (h && /^\s*3D Interactive (Parcel )?Map\s*$/i.test(h.textContent)) c.remove();
    });
  }
  no3dCard();
  pwCards();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { no3dCard(); pwCards(); });

  // ---- features from the page's own package cards ----
  function features(name) {
    var card = null;
    document.querySelectorAll('.li-pk2 .pk').forEach(function (c) { var b = c.querySelector('.pkhead b'); if (c.dataset.pkg ? c.dataset.pkg === name : (b && pkName(b.textContent) === name)) card = c; });
    if (!card) return '';
    var base = card.querySelector('.pk-base'), lis = card.querySelectorAll('.pkf'), h = '';
    if (base) h += '<p class="oh-pb">' + esc(base.textContent.trim()) + '</p>';
    if (lis.length) {
      h += '<ul>';
      lis.forEach(function (f) { var c = f.querySelector('cite'); var t = f.cloneNode(true); t.querySelectorAll('cite,em').forEach(function (x) { x.remove(); });
        h += '<li><b>' + esc(t.textContent.trim()) + '</b>' + (c ? '<span>' + esc(c.textContent.trim()) + '</span>' : '') + '</li>'; });
      h += '</ul>';
    } else if (name === 'See') {
      h += '<ul>' + [
        ['Edited aerial photos', 'up to 25, MLS-compliant; 8 with the property lines marked'],
        ['Edited aerial video', '60\u201390 seconds, in MLS-compliant and branded versions'],
        ['Ground-level exterior photos', 'up to 10'],
        ['Raw aerial video clips', 'up to 5']
      ].map(function (r) { return '<li><b>' + esc(r[0]) + '</b><span>' + esc(r[1]) + '</span></li>'; }).join('') + '</ul>';
    } else {
      var sp = card.querySelector('.pk-t > span'); if (sp) h += '<p>' + esc(sp.textContent.trim()) + '</p>';
    }
    return h;
  }

  // ---- right-pane section ----
  var pord = document.createElement('section');
  pord.className = 'pstage pord';
  pord.setAttribute('aria-label', 'Order steps');
  pord.hidden = true;
  (sample || main).insertAdjacentElement('afterend', pord);

  var lis = [].slice.call(stepsEl.children).filter(function (x) { return x.tagName === 'LI'; });
  // Step 2 title (Gregg, Dec 14)
  (function (li) {
    var b = li && li.querySelector('b');
    if (b) b.textContent = 'Sign Documents: Land Consent, SOW, & Quote';
  })(lis[1]);
  // Step 3 wording (Gregg, Dec 14; Dec 18: "make it first person plural (\"we\"), not I")
  (function (li) {
    if (!li) return;
    var b = li.querySelector('b'), sp = li.querySelector('span');
    if (b) b.textContent = 'Flight(s)';
    if (sp) sp.innerHTML = 'We monitor weather to fly on the next best weather day possible.<br><br>&lsquo;Experience&rsquo; the Land Package includes a separate thermal flight, which will take place either same day or another day, about 2-3 hours after darkness.<br><br>You will be notified when the flights are complete.';
  })(lis[2]);
  // Step 4 wording (Gregg, Dec 14; Dec 21: 75 ac or less about 2 weeks or less, larger 3-4 weeks)
  (function (li) {
    if (!li) return;
    var b = li.querySelector('b'), sp = li.querySelector('span');
    if (b) b.textContent = 'Flights & Land Intelligence Packages are Processed';
    if (sp) sp.innerHTML = 'Processing time increases with both size of property being flown and the level of resolution for the product. Higher-resolution products including 3D inspection-quality products may double processing time.<br><br>Generally, turnaround time for parcels of 75 acres or less will be about 2 weeks or less from flight to delivery. Larger parcels will be about 3&ndash;4 weeks.';
  })(lis[3]);
  // Step 5 wording (Gregg, Dec 14; Dec 18: the listing goes up on the company portal with a 'Review' tag in place of 'Live' until it's reviewed)
  (function (li) {
    if (!li) return;
    var sp = li.querySelector('span');
    if (sp) sp.innerHTML = 'The Land Intelligence Package goes up on your company portal&rsquo;s Listings tab with a &lsquo;Review&rsquo; tag in place of &lsquo;Live&rsquo; until you&rsquo;ve reviewed it. It has two components:<br><br>1) Your personal page with all data, quality checks, and files for your records. Both MLS-ready and full-resolution site media (aerial photographs, videos, etc.).<br><br>2) The link to the buyer/client-facing portion of the Land Intelligence Package. This is what your customers will use to explore the media and maps themselves, and will be hosted on Novak|GS servers-- saving you storage space and headache-- but accessible on your company\'s URL and under your website logos and branding.';
  })(lis[4]);
  var views = [];
  lis.forEach(function (li, i) {
    li.classList.add('oh-step');
    li.setAttribute('tabindex', '0');
    li.setAttribute('role', 'button');
    li.setAttribute('aria-controls', 'oh-v' + (i + 1));
    var v = document.createElement('div');
    v.className = 'oh-view'; v.id = 'oh-v' + (i + 1); v.hidden = true;
    if (i === 0) v.innerHTML = formHTML();
    else if (i === 1) v.innerHTML = accessHTML(li);
    else if (i === lis.length - 1 && document.getElementById('hosting')) {
      // last step: the hosting steps themselves, the same section the left pane's link opens
      var hb = li.querySelector('b'), hs = document.getElementById('hosting').cloneNode(true);
      hs.removeAttribute('id'); hs.querySelectorAll('[id]').forEach(function (x) { x.removeAttribute('id'); });
      hs.classList.add('oh-host');
      v.innerHTML = '<div class="phead"><div><p class="kick">Step ' + (i + 1) + ' of ' + lis.length + '</p><h1>' + esc(hb ? hb.textContent.trim() : '') + '</h1></div></div>';
      v.appendChild(hs);
    }
    else {
      var b = li.querySelector('b'), s = li.querySelector('span');
      v.innerHTML = '<div class="phead"><div><p class="kick">Step ' + (i + 1) + ' of ' + lis.length + '</p><h1>' + esc(b ? b.textContent.trim() : '') + '</h1></div></div>' +
        '<div class="oh-card"><p>' + (s ? s.innerHTML : '') + '</p></div>';
    }
    pord.appendChild(v); views.push(v);
    function open(e) { if (e && e.target.closest('a,button,input,select,textarea')) return; show(i, true); }
    li.addEventListener('click', open);
    li.addEventListener('keydown', function (e) { if ((e.key === 'Enter' || e.key === ' ') && e.target === li) { e.preventDefault(); show(i, true); } });
  });
  // Step 3: which flights each package includes, with Peaceful Waters thumbnails (Gregg, Dec 14)
  (function () {
    var card = views[2] && views[2].querySelector('.oh-card'); if (!card) return;
    var fig = function (src, alt, cap) { return '<figure class="oh-flf"><img src="' + src + '" alt="' + alt + '" width="1200" height="930" loading="lazy" decoding="async"><figcaption>' + cap + '</figcaption></figure>'; };
    var mapF = fig('img/pkg/map-t1.webp', 'Peaceful Waters daytime aerial map', 'Mapping Flight');
    var d = document.createElement('div');
    d.className = 'oh-fl';
    d.innerHTML =
      '<div class="oh-flr"><p class="oh-flh">&lsquo;See,&rsquo; &lsquo;Read,&rsquo; and &lsquo;Know&rsquo; the Land Packages</p><div class="oh-flc">' + mapF + '<b class="oh-fln">One day, one flight</b></div></div>' +
      '<div class="oh-flr"><p class="oh-flh">&lsquo;Experience&rsquo; the Land Package</p><div class="oh-flc">' + mapF +
      '<span class="oh-plus" aria-label="plus">+</span>' + fig('img/pkg/map-t3.webp', 'Peaceful Waters night thermal map', 'Thermal Flight') + '<b class="oh-fln">2 flights, usually different days</b></div></div>';
    card.appendChild(d);
  })();
  // Step 5: two sections, Delivery & Review and Payment (Gregg, Dec 14). Dec 18: no picture of a delivery email ("that doesn't exist");
  // Stripe's ways to pay stay, and the invoice is emailed once the review is complete.
  (function () {
    var card = views[4] && views[4].querySelector('.oh-card'); if (!card) return;
    var kept = card.innerHTML;
    card.classList.add('oh-s5');
    card.innerHTML = '<h3 class="oh-sh">Delivery &amp; Review</h3>' + kept +
      '<h3 class="oh-sh oh-sh2">Payment</h3>' +
      '<div class="oh-pay">' +
        '<figure class="oh-pg"><div class="oh-stripe">' +
          '<div class="oh-sbrand"><span class="oh-slogo" role="img" aria-label="Stripe"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#ffffff" d="M13.976 9.15c-2.172-.806-3.356-1.426-3.356-2.409 0-.831.683-1.305 1.901-1.305 2.227 0 4.515.858 6.09 1.631l.89-5.494C18.252.975 15.697 0 12.165 0 9.667 0 7.589.654 6.104 1.872 4.56 3.147 3.757 4.992 3.757 7.218c0 4.039 2.467 5.76 6.476 7.219 2.585.92 3.445 1.574 3.445 2.583 0 .98-.84 1.545-2.354 1.545-1.875 0-4.965-.921-6.99-2.109l-.9 5.555C5.175 22.99 8.385 24 11.714 24c2.641 0 4.843-.624 6.328-1.813 1.664-1.305 2.525-3.236 2.525-5.732 0-4.128-2.524-5.851-6.594-7.305h.003z"/></svg></span><span class="oh-sname">Stripe</span></div>' +
          '<ul class="oh-pm" aria-label="Ways to pay"><li title="Visa"><span class="oh-pmi"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#1A1F71" d="M9.112 8.262L5.97 15.758H3.92L2.374 9.775c-.094-.368-.175-.503-.461-.658C1.447 8.864.677 8.627 0 8.479l.046-.217h3.3a.904.904 0 01.894.764l.817 4.338 2.018-5.102zm8.033 5.049c.008-1.979-2.736-2.088-2.717-2.972.006-.269.262-.555.822-.628a3.66 3.66 0 011.913.336l.34-1.59a5.207 5.207 0 00-1.814-.333c-1.917 0-3.266 1.02-3.278 2.479-.012 1.079.963 1.68 1.698 2.04.756.367 1.01.603 1.006.931-.005.504-.602.725-1.16.734-.975.015-1.54-.263-1.992-.473l-.351 1.642c.453.208 1.289.39 2.156.398 2.037 0 3.37-1.006 3.377-2.564m5.061 2.447H24l-1.565-7.496h-1.656a.883.883 0 00-.826.55l-2.909 6.946h2.036l.405-1.12h2.488zm-2.163-2.656l1.02-2.815.588 2.815zm-8.16-4.84l-1.603 7.496H8.34l1.605-7.496z"/></svg></span><span class="oh-pml">Visa</span></li><li title="Mastercard"><span class="oh-pmi"><svg viewBox="0 0 38 24" aria-hidden="true"><circle cx="14" cy="12" r="9" fill="#EB001B"/><circle cx="24" cy="12" r="9" fill="#F79E1B"/><path fill="#FF5F00" d="M19 4.9a9 9 0 0 1 0 14.2 9 9 0 0 1 0-14.2z"/></svg></span><span class="oh-pml">Mastercard</span></li><li title="American Express"><span class="oh-pmi"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#2E77BC" d="M16.015 14.378c0-.32-.135-.496-.344-.622-.21-.12-.464-.135-.81-.135h-1.543v2.82h.675v-1.027h.72c.24 0 .39.024.478.125.12.13.104.38.104.55v.35h.66v-.555c-.002-.25-.017-.376-.108-.516-.06-.08-.18-.18-.33-.234l.02-.008c.18-.072.48-.297.48-.747zm-.87.407l-.028-.002c-.09.053-.195.058-.33.058h-.81v-.63h.824c.12 0 .24 0 .33.05.098.048.156.147.15.255 0 .12-.045.215-.134.27zM20.297 15.837H19v.6h1.304c.676 0 1.05-.278 1.05-.884 0-.28-.066-.448-.187-.582-.153-.133-.392-.193-.73-.207l-.376-.015c-.104 0-.18 0-.255-.03-.09-.03-.15-.105-.15-.21 0-.09.017-.166.09-.21.083-.046.177-.066.272-.06h1.23v-.602h-1.35c-.704 0-.958.437-.958.84 0 .9.776.855 1.407.87.104 0 .18.015.225.06.046.03.082.106.082.18 0 .077-.035.15-.08.18-.06.053-.15.07-.277.07zM0 0v10.096L.81 8.22h1.75l.225.464V8.22h2.043l.45 1.02.437-1.013h6.502c.295 0 .56.057.756.236v-.23h1.787v.23c.307-.17.686-.23 1.12-.23h2.606l.24.466v-.466h1.918l.254.465v-.466h1.858v3.948H20.87l-.36-.6v.585h-2.353l-.256-.63h-.583l-.27.614h-1.213c-.48 0-.84-.104-1.08-.24v.24h-2.89v-.884c0-.12-.03-.12-.105-.135h-.105v1.036H6.067v-.48l-.21.48H4.69l-.202-.48v.465H2.235l-.256-.624H1.4l-.256.624H0V24h23.786v-7.108c-.27.135-.613.18-.973.18H21.09v-.255c-.21.165-.57.255-.914.255H14.71v-.9c0-.12-.018-.12-.12-.12h-.075v1.022h-1.8v-1.066c-.298.136-.643.15-.928.136h-.214v.915h-2.18l-.54-.617-.57.6H4.742v-3.93h3.61l.518.602.554-.6h2.412c.28 0 .74.03.942.225v-.24h2.177c.202 0 .644.045.903.225v-.24h3.265v.24c.163-.164.508-.24.803-.24h1.89v.24c.194-.15.464-.24.84-.24h1.176V0H0zM21.156 14.955c.004.005.006.012.01.016.01.01.024.01.032.02l-.042-.035zM23.828 13.082h.065v.555h-.065zM23.865 15.03v-.005c-.03-.025-.046-.048-.075-.07-.15-.153-.39-.215-.764-.225l-.36-.012c-.12 0-.194-.007-.27-.03-.09-.03-.15-.105-.15-.21 0-.09.03-.16.09-.204.076-.045.15-.05.27-.05h1.223v-.588h-1.283c-.69 0-.96.437-.96.84 0 .9.78.855 1.41.87.104 0 .18.015.224.06.046.03.076.106.076.18 0 .07-.034.138-.09.18-.045.056-.136.07-.27.07h-1.288v.605h1.287c.42 0 .734-.118.9-.36h.03c.09-.134.135-.3.135-.523 0-.24-.045-.39-.135-.526zM18.597 14.208v-.583h-2.235V16.458h2.235v-.585h-1.57v-.57h1.533v-.584h-1.532v-.51M13.51 8.787h.685V11.6h-.684zM13.126 9.543l-.007.006c0-.314-.13-.5-.34-.624-.217-.125-.47-.135-.81-.135H10.43v2.82h.674v-1.034h.72c.24 0 .39.03.487.12.122.136.107.378.107.548v.354h.677v-.553c0-.25-.016-.375-.11-.516-.09-.107-.202-.19-.33-.237.172-.07.472-.3.472-.75zm-.855.396h-.015c-.09.054-.195.056-.33.056H11.1v-.623h.825c.12 0 .24.004.33.05.09.04.15.128.15.25s-.047.22-.134.266zM15.92 9.373h.632v-.6h-.644c-.464 0-.804.105-1.02.33-.286.3-.362.69-.362 1.11 0 .512.123.833.36 1.074.232.238.645.31.97.31h.78l.255-.627h1.39l.262.627h1.36v-2.11l1.272 2.11h.95l.002.002V8.786h-.684v1.963l-1.18-1.96h-1.02V11.4L18.11 8.744h-1.004l-.943 2.22h-.3c-.177 0-.362-.03-.468-.134-.125-.15-.186-.36-.186-.662 0-.285.08-.51.194-.63.133-.135.272-.165.516-.165zm1.668-.108l.464 1.118v.002h-.93l.466-1.12zM2.38 10.97l.254.628H4V9.393l.972 2.205h.584l.973-2.202.015 2.202h.69v-2.81H6.118l-.807 1.904-.876-1.905H3.343v2.663L2.205 8.787h-.997L.01 11.597h.72l.26-.626h1.39zm-.688-1.705l.46 1.118-.003.002h-.915l.457-1.12zM11.856 13.62H9.714l-.85.923-.825-.922H5.346v2.82H8l.855-.932.824.93h1.302v-.94h.838c.6 0 1.17-.164 1.17-.945l-.006-.003c0-.78-.598-.93-1.128-.93zM7.67 15.853l-.014-.002H6.02v-.557h1.47v-.574H6.02v-.51H7.7l.733.82-.764.824zm2.642.33l-1.03-1.147 1.03-1.108v2.253zm1.553-1.258h-.885v-.717h.885c.24 0 .42.098.42.344 0 .243-.15.372-.42.372zM9.967 9.373v-.586H7.73V11.6h2.237v-.58H8.4v-.564h1.527V9.88H8.4v-.507"/></svg></span><span class="oh-pml">American Express</span></li><li title="Discover"><span class="oh-pmi"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#FF6000" d="M14.58 12a2.023 2.023 0 1 1-2.025-2.023h.002c1.118 0 2.023.906 2.023 2.023zm-5.2-2.001c-1.124 0-2.025.884-2.025 1.99 0 1.118.878 1.984 2.007 1.984.319 0 .593-.063.93-.221v-.873c-.296.297-.559.416-.895.416-.747 0-1.277-.542-1.277-1.312 0-.73.547-1.306 1.243-1.306.354 0 .622.126.93.428v-.873a1.898 1.898 0 0 0-.913-.233zm-3.352 1.545c-.445-.165-.576-.273-.576-.479 0-.239.233-.422.553-.422.222 0 .405.091.598.308l.388-.508a1.665 1.665 0 0 0-1.117-.422c-.673 0-1.186.467-1.186 1.089 0 .524.239.792.936 1.043.291.103.438.171.513.217a.456.456 0 0 1 .222.394c0 .308-.245.536-.576.536-.354 0-.639-.177-.809-.507l-.479.461c.342.502.752.724 1.317.724.771 0 1.311-.513 1.311-1.249-.002-.603-.252-.876-1.095-1.185zM24 10.3a.29.29 0 0 1-.288.291.29.29 0 0 1-.291-.291v-.003A.29.29 0 1 1 24 10.3zm-.059.001a.235.235 0 0 0-.231-.239.234.234 0 0 0-.232.239c0 .132.104.239.232.239a.235.235 0 0 0 .231-.239zM3.472 13.887h.742v-3.803h-.742v3.803zm12.702-1.248l-1.014-2.554h-.81l1.614 3.9h.399l1.643-3.9h-.804l-1.028 2.554zm2.166 1.248h2.104v-.644h-1.362v-1.027h1.312v-.644h-1.312v-.844h1.362v-.644H18.34v3.803zm5.409-3.557l.11.138h-.097l-.094-.13v.13h-.08v-.334h.107c.081 0 .126.036.126.103.001.046-.025.08-.072.093zm-.006-.092c0-.029-.021-.043-.06-.043h-.014v.087h.014c.039 0 .06-.014.06-.044zm-1.228 2.047l1.197 1.602H22.8l-1.027-1.528h-.097v1.528h-.741v-3.803h1.1c.855 0 1.346.411 1.346 1.123 0 .583-.308.965-.866 1.078zm.103-1.038c0-.37-.251-.563-.713-.563h-.228v1.152h.217c.473-.001.724-.207.724-.589zm-19.487.742a1.91 1.91 0 0 1-.69 1.46c-.365.303-.781.439-1.357.439H.001v-3.803H1.09c1.202 0 2.041.781 2.041 1.904zm-.764-.006c0-.364-.154-.718-.411-.947-.245-.222-.536-.308-1.015-.308H.742v2.515h.199c.479 0 .782-.092 1.015-.302.256-.228.411-.593.411-.958z"/></svg></span><span class="oh-pml">Discover</span></li><li title="Apple Pay"><span class="oh-pmi"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#000000" d="M2.15 4.318a42.16 42.16 0 0 0-.454.003c-.15.005-.303.013-.452.04a1.44 1.44 0 0 0-1.06.772c-.07.138-.114.278-.14.43-.028.148-.037.3-.04.45A10.2 10.2 0 0 0 0 6.222v11.557c0 .07.002.138.003.207.004.15.013.303.04.452.027.15.072.291.142.429a1.436 1.436 0 0 0 .63.63c.138.07.278.115.43.142.148.027.3.036.45.04l.208.003h20.194l.207-.003c.15-.004.303-.013.452-.04.15-.027.291-.071.428-.141a1.432 1.432 0 0 0 .631-.631c.07-.138.115-.278.141-.43.027-.148.036-.3.04-.45.002-.07.003-.138.003-.208l.001-.246V6.221c0-.07-.002-.138-.004-.207a2.995 2.995 0 0 0-.04-.452 1.446 1.446 0 0 0-1.2-1.201 3.022 3.022 0 0 0-.452-.04 10.448 10.448 0 0 0-.453-.003zm0 .512h19.942c.066 0 .131.002.197.003.115.004.25.01.375.032.109.02.2.05.287.094a.927.927 0 0 1 .407.407.997.997 0 0 1 .094.288c.022.123.028.258.031.374.002.065.003.13.003.197v11.552c0 .065 0 .13-.003.196-.003.115-.009.25-.032.375a.927.927 0 0 1-.5.693 1.002 1.002 0 0 1-.286.094 2.598 2.598 0 0 1-.373.032l-.2.003H1.906c-.066 0-.133-.002-.196-.003a2.61 2.61 0 0 1-.375-.032c-.109-.02-.2-.05-.288-.094a.918.918 0 0 1-.406-.407 1.006 1.006 0 0 1-.094-.288 2.531 2.531 0 0 1-.032-.373 9.588 9.588 0 0 1-.002-.197V6.224c0-.065 0-.131.002-.197.004-.114.01-.248.032-.375.02-.108.05-.199.094-.287a.925.925 0 0 1 .407-.406 1.03 1.03 0 0 1 .287-.094c.125-.022.26-.029.375-.032.065-.002.131-.002.196-.003zm4.71 3.7c-.3.016-.668.199-.88.456-.191.22-.36.58-.316.918.338.03.675-.169.888-.418.205-.258.345-.603.308-.955zm2.207.42v5.493h.852v-1.877h1.18c1.078 0 1.835-.739 1.835-1.812 0-1.07-.742-1.805-1.808-1.805zm.852.719h.982c.739 0 1.161.396 1.161 1.089 0 .692-.422 1.092-1.164 1.092h-.979zm-3.154.3c-.45.01-.83.28-1.05.28-.235 0-.593-.264-.981-.257a1.446 1.446 0 0 0-1.23.747c-.527.908-.139 2.255.374 2.995.249.366.549.769.944.754.373-.014.52-.242.973-.242.454 0 .586.242.98.235.41-.007.667-.366.915-.733.286-.417.403-.82.41-.841-.007-.008-.79-.308-.797-1.209-.008-.754.615-1.113.644-1.135-.352-.52-.9-.578-1.09-.593a1.123 1.123 0 0 0-.092-.002zm8.204.397c-.99 0-1.606.533-1.652 1.256h.777c.072-.358.369-.586.845-.586.502 0 .803.266.803.711v.309l-1.097.064c-.951.054-1.488.484-1.488 1.184 0 .72.548 1.207 1.332 1.207.526 0 1.032-.281 1.264-.727h.019v.659h.788v-2.76c0-.803-.62-1.317-1.591-1.317zm1.94.072l1.446 4.009c0 .003-.073.24-.073.247-.125.41-.33.571-.711.571-.069 0-.206 0-.267-.015v.666c.06.011.267.019.335.019.83 0 1.226-.312 1.568-1.283l1.5-4.214h-.868l-1.012 3.259h-.015l-1.013-3.26zm-1.167 2.189v.316c0 .521-.45.917-1.024.917-.442 0-.731-.228-.731-.579 0-.342.278-.56.769-.593z"/></svg></span><span class="oh-pml">Apple Pay</span></li><li title="Google Pay"><span class="oh-pmi"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#5F6368" d="M3.963 7.235A3.963 3.963 0 00.422 9.419a3.963 3.963 0 000 3.559 3.963 3.963 0 003.541 2.184c1.07 0 1.97-.352 2.627-.957.748-.69 1.18-1.71 1.18-2.916a4.722 4.722 0 00-.07-.806H3.964v1.526h2.14a1.835 1.835 0 01-.79 1.205c-.356.241-.814.379-1.35.379-1.034 0-1.911-.697-2.225-1.636a2.375 2.375 0 010-1.517c.314-.94 1.191-1.636 2.225-1.636a2.152 2.152 0 011.52.594l1.132-1.13a3.808 3.808 0 00-2.652-1.033zm6.501.55v6.9h.886V11.89h1.465c.603 0 1.11-.196 1.522-.588a1.911 1.911 0 00.635-1.464 1.92 1.92 0 00-.635-1.456 2.125 2.125 0 00-1.522-.598zm2.427.85a1.156 1.156 0 01.823.365 1.176 1.176 0 010 1.686 1.171 1.171 0 01-.877.357H11.35V8.635h1.487a1.156 1.156 0 01.054 0zm4.124 1.175c-.842 0-1.477.308-1.907.925l.781.491c.288-.417.68-.626 1.175-.626a1.255 1.255 0 01.856.323 1.009 1.009 0 01.366.785v.202c-.34-.193-.774-.289-1.3-.289-.617 0-1.11.145-1.479.434-.37.288-.554.677-.554 1.165a1.476 1.476 0 00.525 1.156c.35.308.785.463 1.305.463.61 0 1.098-.27 1.465-.81h.038v.655h.848v-2.909c0-.61-.19-1.09-.568-1.44-.38-.35-.896-.525-1.551-.525zm2.263.154l1.946 4.422-1.098 2.38h.915L24 9.963h-.965l-1.368 3.391h-.02l-1.406-3.39zm-2.146 2.368c.494 0 .88.11 1.156.33 0 .372-.147.696-.44.973a1.413 1.413 0 01-.997.414 1.081 1.081 0 01-.69-.232.708.708 0 01-.293-.578c0-.257.12-.47.363-.647.24-.173.54-.26.9-.26Z"/></svg></span><span class="oh-pml">Google Pay</span></li><li title="Bank account (ACH)"><span class="oh-pmi"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#3c4257" d="M12 2 2 7v2h20V7L12 2zm-7 9v7h2v-7H5zm5 0v7h2v-7h-2zm5 0v7h2v-7h-2zm4 0v7h2v-7h-2zM2 20v2h20v-2H2z"/></svg></span><span class="oh-pml">Bank Account (ACH)</span></li></ul></div>' +
          '<figcaption>The invoice will be emailed once the review is complete. It is processed by Stripe, which allows you to pay how you want.</figcaption></figure>' +
      '</div>';
  })();
  // The hosting steps live in the last step's right pane, so the How It Works tab drops its own copy (Gregg, Dec 14)
  (function () {
    var hs = document.getElementById('hosting'), last = lis.length - 1;
    if (!hs || !views[last] || !views[last].querySelector('.oh-host')) return;
    hs.style.display = 'none';
    // capture on the window, so the page's own #hosting link handler (which leaves the steps) never runs
    window.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('a[href="#hosting"]');
      if (!a || !lis[last].contains(a)) return;
      e.preventDefault(); e.stopImmediatePropagation(); show(last, true);
    }, true);
  })();
  // What You Get: Gregg's wording, a picture of the customer page's Contact tab, and both media versions (Gregg, Dec 14)
  (function () {
    var sec = document.getElementById('delivered'); if (!sec) return;
    var p = sec.querySelector('p.body');
    if (p) {
      // Gregg, Dec 14: no Contact tab picture; say where Novak|GS shows (the Contact tab and the footer credit)
      p.textContent = 'Your customer-facing Land Intelligence Package arrives with calls-to-action (CTA) buttons leading buyers directly to calling/texting or emailing you. Everything on the page is branded for United Country\u2019s brands. Novak|GS information is only shown on the Contact tab, and in a one-line \u201cMaps, imagery and video \u00a9 2026 Novak Geospatial Solutions\u2122, a BUCK2NINETY LLC company\u201d credit in the footer.';
    }
    sec.querySelectorAll('.card').forEach(function (c) {
      var t = c.querySelector('strong'), sp = c.querySelector('span');
      if (t && sp && /Aerial Photos and Video/i.test(t.textContent))
        sp.textContent = 'Edited aerial photos, ground-level exterior photos, and the aerial video play right in the browser, full size, with no app to install. Photos and videos are delivered in both MLS-compliant versions and full-resolution versions, for the listing gallery, social posts, and email.';
    });
  })();
  // Portal footer: right-justified, no tagline, no city/state or Part 107 line (Gregg, Dec 14)
  (function () {
    var f = document.querySelector('footer.pfoot'); if (!f) return;
    f.textContent = '\u00a9 2026 Novak Geospatial Solutions\u2122, a BUCK2NINETY LLC company';
    f.style.textAlign = 'right';
  })();
  // No Intro tab: drop it and its pane, and open on the tab after it (Gregg, Dec 14)
  (function () {
    var t = document.querySelector('.ptab[data-pane="note"]'), pane = document.getElementById('pp-note');
    if (!t) return;
    var wasOn = t.classList.contains('on'), next = t.nextElementSibling;
    // hidden, not removed: the page's own tab script still looks the pane up by id
    t.hidden = true; t.style.display = 'none'; if (pane) pane.style.display = 'none';
    if (wasOn && next && next.click) next.click();
  })();
  // Founding Partner card: Novak|GS logo on top, "Prepared for", then Travis's two logos; no 40% line (Gregg, Dec 14)
  (function () {
    var card = document.querySelector('#founding-partners .fp'); if (!card) return;
    var pair = card.querySelector('.fp-pair');
    if (pair) {
      pair.querySelectorAll('.uch-x,.uch-nlogo').forEach(function (x) { x.remove(); });
      pair.setAttribute('aria-label', 'UC Hunting Properties and United Country Midwest Lifestyle Properties');
      var top = document.createElement('div');
      top.className = 'oh-prep';
      top.innerHTML = '<span class="oh-prep-n" role="img" aria-label="Novak Geospatial Solutions">' +
        '<picture class="ucb-w"><source srcset="/logo-dark-v2.webp" type="image/webp"><img src="/logo-dark-v2.png" alt="" width="1200" height="555"></picture>' +
        '<picture class="ucb-d"><source srcset="/logo-light-v2.webp" type="image/webp"><img src="/logo-light-v2.png" alt="" width="571" height="262"></picture></span>' +
        '<span class="oh-prep-t">Prepared For</span>';
      pair.parentNode.insertBefore(top, pair);
      pair.classList.add('oh-prep-pair');
    }
    card.querySelectorAll('p.fp-deal').forEach(function (d) { if (/40%/.test(d.textContent)) d.remove(); });
    // Gregg, Dec 14: no paragraph under the logos; the 15% line in two bold paragraphs
    var why = card.querySelector('p.fp-why'); if (why) why.remove();
    var nx = card.querySelector('p.fp-next');
    if (nx && /15%/.test(nx.textContent)) {
      nx.innerHTML = '<b>15% off through 2027</b>';
      var nx2 = document.createElement('p'); nx2.className = 'fp-deal fp-next oh-fp2';
      nx2.innerHTML = '<b>Every UC Hunting Properties and United Country Midwest Lifestyle Properties Listing</b>';
      nx.parentNode.insertBefore(nx2, nx.nextSibling);
    }
  })();
  // Peaceful Waters Listing tab: the customer-facing listing page is the large card on the left (Card 1),
  // the MLS-ready media (Card 2) and the 3D map (Card 3) stack on the right (Gregg, Dec 14)
  (function () {
    var g = sample && sample.querySelector('.dv-g'); if (!g || g.classList.contains('oh-flip')) return;
    var big = g.querySelector('a.dv-c[href*="/listings/"]'), mls = g.querySelector('.dv-off'), d3 = g.querySelector('.dv-ft'), sep = g.querySelector('.dv-sep');
    if (!big || !mls || !d3) return;
    g.classList.add('oh-flip'); big.classList.add('oh-big');
    [big, sep, mls, d3].forEach(function (n) { if (n) g.appendChild(n); });
    var bt = big.querySelector('.dv-t b'); if (bt) bt.textContent = 'Customer-Facing Listing Page';
    // Gregg, Dec 14: a wider capture that shows the whole property on the Thermal & Deer view
    // Gregg, Dec 14 (later): the picture becomes a strip of "pages", one per real Peaceful Waters map layer,
    // like the novakgs.com home page: Ortho, Thermal, Landforms, Parcels, Soils.
    (function () {
      // Gregg, Dec 15: the strip is a still picture now (no tapping, dragging, Reset or layer chips);
      // the whole card is one link to the customer-facing listing page
      var card = big; card.target = '_blank'; card.rel = 'noopener';
      var di = card.querySelector('.dv-i'); if (!di) return;
      var P = [['ortho', 'Orthomosaic', 'Ortho', 'Leaf-off drone orthomosaic of Peaceful Waters, December 3, 2026'],
               ['thermal', 'Night Thermal', 'Thermal', 'Night thermal map of Peaceful Waters, December 7, 2026'],
               ['landforms', 'Landforms', 'Landforms', 'Landforms layer over the drone aerial: ridges, shoulders, bottoms and drainages'],
               ['parcels', 'Tax Parcels', 'Parcels', 'County tax parcel lines over the drone aerial'],
               ['soils', 'Soils', 'Soils', 'NRCS soil map units over the drone aerial']];
      var n = P.length, h = '<div class="ohm" data-ohm data-static role="img" aria-label="Peaceful Waters map layers: Orthomosaic, Night Thermal, Landforms, Tax Parcels, and Soils"><div class="ohm-stage">';
      P.forEach(function (p, i) { h += '<div class="ohm-layer"' + (i ? ' style="clip-path:inset(0 0 0 ' + (i / n * 100).toFixed(3) + '%)"' : '') + '><img src="' + HUB_BASE + 'fan-' + p[0] + '.webp" alt="' + p[3] + '" width="1000" height="700" decoding="async"' + (i ? ' loading="lazy"' : '') + '></div>'; });
      P.forEach(function (p, i) { h += '<span class="ohm-label" data-full="' + p[1] + '" data-short="' + p[2] + '" aria-hidden="true"><span><b>' + (i + 1) + '</b><span class="nm">' + p[1] + '</span></span></span>'; });
      for (var i = 1; i < n; i++) h += '<div class="ohm-handle" style="left:' + (i / n * 100).toFixed(3) + '%"><span class="ohm-curve"></span><span class="ohm-corner"></span></div>';
      h += '</div></div>';
      var w = document.createElement('div'); w.className = 'oh-msw'; w.innerHTML = h;
      di.parentNode.replaceChild(w, di);
      ohmInit(w.querySelector('[data-ohm]'));
    })();
    var hm = d3.querySelector('.dv-home'); if (hm) hm.textContent = hm.textContent.replace(/client-facing/i, 'customer-facing');
    // Gregg, Dec 15: Card 3 opens the 3D Interactive Map on the customer-facing listing page (the Drone Model; the draped aerial is gone)
    if (d3.tagName === 'A') { d3.href = '/listings/UCHP/peaceful-waters/#3d'; d3.target = '_blank'; d3.rel = 'noopener'; }
    var d3i = d3.querySelector('img'); if (d3i) d3i.alt = 'Peaceful Waters in 3D: the Drone Model built from the December 2026 drone photos';
    var smp = document.querySelector('#pp-sample .smp'); if (!smp) return;
    var it = smp.querySelectorAll('.smpi'); if (it.length !== 3) return;
    var fix = function (el, from, to) { var t = el.querySelector(':scope > b'); if (t && t.firstChild) t.firstChild.nodeValue = t.firstChild.nodeValue.replace(from, to); };
    var txt = function (el, from, to) { var sp = el.querySelector(':scope > span'); if (sp) sp.innerHTML = sp.innerHTML.replace(from, to); };
    fix(it[1], /Card 2: Client-Facing/, 'Card 1: Customer-Facing'); txt(it[1], 'The second card opens', 'The large card on the left opens');
    fix(it[0], /Card 1:/, 'Card 2:'); txt(it[0], 'The first (top) card will take you', 'The top card on the right will take you');
    fix(it[2], /Card 3:/, 'Card 3:'); txt(it[2], 'The third card will open', 'The bottom card on the right will open');
    smp.insertBefore(it[1], it[0]);
    // The tab becomes "What You Get" (Gregg, Dec 16; was "Sample", Dec 14); each card shows its title only and opens on a click, closing any other
    var st = document.querySelector('.ptab[data-pane="sample"]'); if (st) st.textContent = 'What You Get';
    var acc = smp.querySelectorAll('.smpi');
    // Gregg, Dec 15: the open card on the left highlights its card on the right (Card 1 the listing page, Card 2 the MLS media, Card 3 the 3D map)
    var right = [big, mls, d3];
    var openOne = function (el) {
      acc.forEach(function (x, i) {
        var on = x === el && !x.classList.contains('oh-open'); x.classList.toggle('oh-open', on); var h = x.querySelector(':scope > b'); if (h) h.setAttribute('aria-expanded', on ? 'true' : 'false');
        if (right[i]) { right[i].classList.toggle('oh-hl', on); if (on && right[i].scrollIntoView) { var r = right[i].getBoundingClientRect(); if (r.top < 0 || r.bottom > window.innerHeight) right[i].scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } }
      });
    };
    acc.forEach(function (x) {
      var h = x.querySelector(':scope > b'); if (!h) return;
      x.classList.add('oh-acc'); h.setAttribute('role', 'button'); h.setAttribute('tabindex', '0'); h.setAttribute('aria-expanded', 'false');
      h.addEventListener('click', function (e) { if (e.target.closest('a')) return; openOne(x); });
      h.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openOne(x); } });
    });
    // Gregg, Dec 15: Card 3 (3D map) goes away, since it's part of Card 1 now; Card 1 reads as four bullets in his words
    if (acc[2]) acc[2].remove(); d3.remove();
    var c1 = acc[0] && acc[0].querySelector(':scope > span');
    if (c1) c1.innerHTML = '<ul class="oh-c1"><li>Customer-facing interactive page hosted on Novak|GS servers under your URL, website style, and branding.</li>' +
      '<li>Measurable 2D/3D maps with 2 dozen or more layers of data.</li>' +
      '<li>Full-resolution aerial photography and videos with geo-tagged flight trails on map.</li>' +
      '<li>Full suite of downloadable reports including the site&rsquo;s complete map book, online map files (OnX, HuntWise, etc.), and GIS files.</li></ul>';
    var tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), nd;
    while ((nd = tw.nextNode())) if (/see\s+three\s+cards/.test(nd.nodeValue)) nd.nodeValue = nd.nodeValue.replace(/see(\s+)three(\s+)cards/, 'see$1two$2cards');

    // Gregg, Dec 16: "move the MLS Media Package card (image and all) to the left pane under the card descriptions. Make the
    // sample generic, not just focused on Peaceful Waters. Then make the right pane a series of images showcasing the various
    // features of the interactive map including layers, flight routes, inlaid videos and photos, measurement tools etc."
    (function () {
      var pane = document.getElementById('pp-sample'); if (!pane || pane.querySelector('.oh-mlsl')) return;
      var css = document.createElement('style');
      css.textContent =
        '.oh-mlsl{display:flex;flex-direction:column;width:100%;max-width:400px;margin:14px 0 4px}' +
        '.oh-mlsl .dv-i{aspect-ratio:2/1;min-height:0}' +
        '.oh-show{max-width:1000px}' +
        '.oh-show-h{display:flex;flex-wrap:wrap;align-items:flex-end;justify-content:space-between;gap:10px 18px;margin:0 0 14px}' +
        '.oh-show-h h2{margin:2px 0 4px;font-size:24px;line-height:1.2}.oh-show-h p{margin:0;color:var(--muted);font-size:14.5px;line-height:1.5}' +
        '.oh-show-h a.dv-b{flex:none;text-decoration:none}' +
        '.oh-shots{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}' +
        '.oh-shot{margin:0;display:flex;flex-direction:column;background:var(--panel-solid,#fff);border:1px solid var(--edge,#e3e6ea);border-radius:12px;overflow:hidden}' +
        '.oh-shot.oh-wide,.oh-shot.oh-wide~.oh-shot:last-child:nth-child(even){grid-column:1 / -1}' +
        '.oh-shot>img{display:block;width:100%;aspect-ratio:16/10;object-fit:cover;object-position:50% 50%;background:#1a1f26}' +
        '.oh-shot .oh-msw{border-bottom:1px solid var(--edge,#e3e6ea)}' +
        '.oh-shot figcaption{padding:11px 14px 13px;font-size:13.5px;line-height:1.5;color:var(--muted)}' +
        '.oh-shot figcaption b{display:block;margin:0 0 2px;font-size:15.5px;color:var(--ink)}' +
        '.oh-show.oh-hl,.oh-mlsl.oh-hl{outline:3px solid var(--or);outline-offset:4px;border-radius:12px}' +
        '@media (max-width:1100px){.oh-shots{grid-template-columns:1fr}}';
      document.head.appendChild(css);

      // generic wording on the left (the page's own words name Peaceful Waters)
      var h2 = pane.querySelector('h2');
      if (h2) {
        var kick = h2.previousElementSibling, desc = h2.nextElementSibling;
        if (kick && kick.textContent.trim().length < 40 && kick.tagName === 'P') kick.remove();   // no "Sample" kicker (Gregg, Dec 16)
        h2.textContent = 'What Every Listing Gets';
        if (desc && desc.tagName === 'P') desc.innerHTML = 'Each Land Intelligence Package is delivered in two parts: the customer-facing listing page your buyers explore, and MLS-ready media for your listing. The pictures on this tab come from a delivered listing; yours is flown and built for your property.';
      }
      pane.querySelectorAll('p').forEach(function (p) { if (/not a sample|Peaceful Waters itself/i.test(p.textContent) && !p.closest('.smpi')) p.remove(); });
      var c2 = acc[1] && acc[1].querySelector(':scope > span');
      if (c2) {
        var keep = [].slice.call(c2.querySelectorAll('.smp-pdf, a[href$=".pdf"]')).filter(function (a) { return !a.parentElement.closest('.smp-pdf') || a.matches('.smp-pdf'); });
        c2.innerHTML = 'Every aerial photo sized and numbered to your MLS&rsquo;s photo rules, with no logos or contact info, ready to upload, plus the aerial videos. Download them one at a time or all at once from the card below.';
        keep.forEach(function (k) { c2.appendChild(document.createTextNode(' ')); c2.appendChild(k); });
      }
      // the MLS card, image and all, goes under the card descriptions
      mls.classList.add('oh-mlsl');
      smp.parentNode.insertBefore(mls, smp.nextSibling);
      right[1] = mls;

      // the right pane: the interactive map, feature by feature
      var strip = big.querySelector('.oh-msw'), href = big.getAttribute('href') || '';
      var d3src = d3i ? (d3i.currentSrc || d3i.src) : '';
      var SHOTS = [
        { k: 'layers', wide: 1, el: strip, h: 'Map Layers', x: 'Two dozen or more layers: the drone orthomosaic, night thermal, landforms, tax parcels, soils, and more. Buyers turn each one on and off and set how see-through it is.' },
        { k: 'kmz', alt: 'The Peaceful Waters map in Google Earth', h: 'Google Earth Map (KMZ)', x: 'Every map layer in one Google Earth file that opens on a phone or computer with a single tap. Terrain features, cover, edges, and contours also come as GPX and KML files for outdoor apps such as onX, Gaia GPS, HuntStand, and BaseMap.' },
        { k: 'routes', h: 'Flight Routes', x: 'Each video&rsquo;s flight path is drawn on the map, so buyers see exactly where every clip was flown.' },
        { k: 'photos', h: 'Photos on the Map', x: 'Numbered pins show where each aerial photo was taken and which way the camera faced. Click one to open it on the map, with the property line drawn in.' },
        { k: 'video', h: 'Videos in the Map', x: 'Click a flight path and its aerial video plays right on the map, with the drone&rsquo;s height shown.' },
        { k: 'measure', fit: 1, h: 'Measuring &amp; Elevations', x: 'Measure a distance, an area or an ellipse, or drop a GPS point. Every shape gets an elevation chart (a profile along a line; high and low spots, relief and volume inside an area), and the list exports as CSV or a PDF report.' },
        { k: 'mreport', h: 'Measurement Report (PDF)', x: 'One click turns every measurement into a branded PDF: a map of each shape with numbered points, its elevation profile or chart, the numbers, and the GPS position of every point, signed with a name and timestamp.' },
        { k: 'thermal', h: 'Night Thermal &amp; Deer Count', x: 'A night thermal flight finds the deer. Each sighting is pinned on the map with its clearest heat photo, the time, and how much warmer it was than the ground.' },
        { k: 'report', h: 'Deer Count Report', x: 'A printable report goes with the thermal map: the confirmed count, how repeat sightings of the same deer were merged, and every sighting plotted.' },
        { k: 'gallery', h: 'Aerial Photo Gallery', x: 'Every aerial photo with the parcel boundary drawn in and a north arrow in the corner. Buyers tap one to see it full size and download it at full resolution.' },
        { k: 'facts', h: 'Property Facts', x: 'The numbers buyers ask about first: acres, deer counted, timber, elevation, flood zone, tax parcels, watershed and the public land next door, each with a button that shows it on the map.' },
        { k: 'water', h: 'Water, Wet Ground &amp; Contours', x: 'Open water, wet ground and cover shaded from the survey, with elevation contours and nearby DNR records flagged.' },
        { k: 'parcels', h: 'Parcels &amp; Soils', x: 'Tax parcel lines and numbers, soil map units, and the public land next door, all on the drone imagery.' },
        { k: '3d', src: d3src, h: '3D Interactive Map', x: 'A true-to-scale 3D model of the whole property that buyers can fly around and measure, with canopy height, 3D flight routes, and photo points at drone height.' },
        // its picture is a view from the public sample listing, the same one on every portal (Gregg, Jan 1: its own card)
        { k: 'novak360', src: HUB_BASE + 'showcase/novak360.webp?v=20270101b', alt: 'A Novak360 view from above the property, with the property lines and labeled viewpoints', h: 'Novak360&trade;', x: 'Buyers look in every direction from above the property, with the property lines and labels in the view, and move from one viewpoint to the next.' }
      ];
      var show = document.createElement('section');
      show.className = 'oh-show'; show.setAttribute('aria-label', 'The interactive map, feature by feature');
      show.innerHTML = '<div class="oh-show-h"><div><h2>The Interactive Map</h2><p>What buyers explore on the customer-facing listing page.</p></div>' +
        (href ? '<a class="dv-b" href="' + esc(href) + '" target="_blank" rel="noopener">Open the Peaceful Waters Listing Page &rarr;</a>' : '') + '</div><div class="oh-shots"></div>';
      var grid = show.querySelector('.oh-shots');
      SHOTS.forEach(function (s) {
        var f = document.createElement('figure');
        f.className = 'oh-shot' + (s.wide ? ' oh-wide' : ''); f.setAttribute('data-k', s.k);
        if (s.el) f.appendChild(s.el);
        else {
          // a feature without its picture yet (client-order/showcase/<key>.webp) is left out until the file is there
          var im = document.createElement('img');
          im.src = s.src || HUB_BASE + 'showcase/' + s.k + '.webp?v=3';
          if (s.fit) { im.style.objectFit = 'contain'; im.style.background = '#3a2e24'; }
          im.alt = s.alt || s.h.replace(/&amp;/g, '&') + ' on the interactive map'; im.loading = 'lazy'; im.decoding = 'async';
          im.addEventListener('error', function () { f.remove(); });
          f.appendChild(im);
        }
        var cap = document.createElement('figcaption'); cap.innerHTML = '<b>' + s.h + '</b>' + s.x; f.appendChild(cap);
        grid.appendChild(f);
      });
      g.parentNode.insertBefore(show, g);
      g.remove();
      right[0] = show;
    })();
  })();
  // Pricing tab: the Lot Series and Farm Data add-ons have no listed price, so their label says Quoted Separately (Gregg, Dec 15)
  (function () {
    function qs() {
      var n = 0;
      document.querySelectorAll('strong').forEach(function (b) {
        var t = b.textContent.trim();
        if (t !== 'Lot Series' && t !== 'Farm Data') return;
        var k = b.previousElementSibling;
        if (!k || !/^Add-On/i.test(k.textContent.trim())) return;
        if (!/Quoted Separately/i.test(k.textContent)) k.textContent = 'Add-On \u00b7 Quoted Separately';
        n++;
      });
      return n;
    }
    if (qs() < 2) { setTimeout(qs, 300); setTimeout(qs, 1500); }
  })();
  // How It Works: no "From My LinkedIn" section at the bottom (Gregg, Dec 15)
  (function () {
    function drop() {
      var hs = document.querySelectorAll('h2');
      for (var i = 0; i < hs.length; i++) {
        if (hs[i].textContent.trim() !== 'From My LinkedIn') continue;
        var box = hs[i].parentElement;
        if (box && box.querySelectorAll('h2').length === 1) box.remove(); else hs[i].remove();
        return true;
      }
      return false;
    }
    if (!drop()) { setTimeout(drop, 300); setTimeout(drop, 1500); }
  })();
  // Peaceful Waters Listing tab: no "Peaceful Waters · Town of Caledonia" line or "Your First Listing" heading over the cards (Gregg, Dec 15)
  (function () {
    function drop() {
      var root = document.querySelector('.psample') || document, hs = root.querySelectorAll('h1,h2,h3');
      for (var i = 0; i < hs.length; i++) {
        if (hs[i].textContent.trim() !== 'Your First Listing') continue;
        var h = hs[i], pv = h.previousElementSibling, box = h.parentElement;
        if (pv && /Peaceful Waters/i.test(pv.textContent) && pv.textContent.length < 120) pv.remove();
        h.remove();
        if (box && box !== root && !box.textContent.trim() && !box.querySelector('img,a,button')) box.remove();
        var first = root.querySelector('.dv-g'); if (first) first.style.marginTop = '0';
        return true;
      }
      return false;
    }
    if (!drop()) { setTimeout(drop, 300); setTimeout(drop, 1500); }
  })();
  // MLS rules PDFs (Gregg, Dec 15): one general SCWMLS Photo and Video Rules PDF with no realtor named, kept at
  // /docs/mls-photo-video-rules.pdf; the separate "Summary of Listing Rules" PDF comes off the page
  (function () {
    var DOC = '/docs/mls-photo-video-rules.pdf';
    function fix() {
      var n = 0;
      document.querySelectorAll('a').forEach(function (a) {
        var t = a.textContent, h = a.getAttribute('href') || '';
        if (/Summary of Listing Rules/i.test(t)) { var box = a.parentElement; (box && box.children.length === 1 && !box.matches('.smp-pdf') ? box : a).remove(); n++; }
        else if (/SCWMLS Photo and Video Rules/i.test(t) || /SCWMLS-Photo-and-Video-Rules\.pdf/i.test(h)) { if (h !== DOC) { a.setAttribute('href', DOC); a.setAttribute('target', '_blank'); a.setAttribute('rel', 'noopener'); } n++; }
      });
      return n;
    }
    if (!fix()) { setTimeout(fix, 300); setTimeout(fix, 1500); }
  })();
  // "Behind the Scenes & FAQ" becomes "UC Listing Pages": its content moves to the end of How It Works,
  // and its right pane lists every listing package delivered for the company, each linked (Gregg, Dec 14)
  (function () {
    var tab = document.querySelector('.ptab[data-pane="how"]'), how = document.getElementById('pp-how');
    // the cards come from the server (window.NV_LISTINGS, functions/_lib/agents.js), so an agent's page holds only
    // the listings that agent may see
    if (!tab || !how || !Array.isArray(window.NV_LISTINGS)) return;
    while (how.firstChild) pilot.appendChild(how.firstChild);
    tab.textContent = 'UC Listing Pages';
    how.innerHTML = '<section class="sec"><p class="kick">UC Listing Pages</p><h2>Your Listing Pages</h2>' +
      '<p class="body">Every Land Intelligence Package delivered for UC Hunting Properties and United Country Midwest Lifestyle Properties is in the pane to the right, each with a link to its customer-facing listing page. New listings are added as they&rsquo;re finished.</p><p class="body oh-ulb"><b>These are the links that will be posted under your listings&rsquo; web addresses.</b></p></section>';
    // In progress (Gregg, Dec 20): quotes and projects not yet delivered go in this left pane, under the text above;
    // live listings stay on the right. The cards come from the server (window.NV_PROJECTS, functions/_lib/agents.js): the
    // hand-written ones, each quote read from the request sent through this portal's Step 1 form, and since Dec 21 one for
    // each quote whose SOW Gregg made on his admin page, with the SOW's price.
    var PJ = Array.isArray(window.NV_PROJECTS) ? window.NV_PROJECTS : [];
    // an empty In Progress section too, for visitors who may see quotes, so the Menu's link lands somewhere (Gregg, Dec 22)
    if (PJ.length || Array.isArray(window.NV_PROJECTS) || /^\/samples\//.test(location.pathname)) {
      var ipx = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
      var ipMap = function (rings) {
        if (!Array.isArray(rings) || !rings.length) return '';
        var pts = [].concat.apply([], rings), lat0 = pts.reduce(function (a, p) { return a + p[1]; }, 0) / pts.length, k = Math.cos(lat0 * Math.PI / 180);
        var xs = pts.map(function (p) { return p[0] * k; }), ys = pts.map(function (p) { return p[1]; });
        var x0 = Math.min.apply(0, xs), x1 = Math.max.apply(0, xs), y0 = Math.min.apply(0, ys), y1 = Math.max.apply(0, ys);
        var W = 120, H = 120, pad = 8, sc = Math.min((W - 2 * pad) / (x1 - x0 || 1), (H - 2 * pad) / (y1 - y0 || 1));
        var ox = (W - (x1 - x0) * sc) / 2, oy = (H - (y1 - y0) * sc) / 2;
        return '<svg class="ip-map" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Property outline">' + rings.map(function (r) {
          return '<polygon points="' + r.map(function (p) { return ((p[0] * k - x0) * sc + ox).toFixed(1) + ',' + ((y1 - p[1]) * sc + oy).toFixed(1); }).join(' ') + '"/>';
        }).join('') + '</svg>';
      };
      // the stage badge on the collapsed card (Gregg, Dec 22; functions/_lib/stages.js), in his words; a card without one keeps its status
      var IP_ST = ['Quote Requested', 'Quote Received - Pending Signature', 'Quote Accepted - Awaiting Flight(s)', 'Flight(s) Flown', 'Data Processing', 'Listing Package Assembly', 'Delivered', 'Live'];
      var ipStage = function (p) {
        var i = IP_ST.indexOf(p.stage);
        if (i < 0) return p.status ? '<em class="ip-s">' + ipx(p.status) + '</em>' : '';
        // the date the stage last changed, Central time (Gregg, Dec 22: "make sure there's a date on the badge")
        var d = '';
        try { if (p.stageAt && !isNaN(Date.parse(p.stageAt))) d = new Date(p.stageAt).toLocaleDateString('en-US', { timeZone: 'America/Chicago', month: 'short', day: 'numeric' }); } catch (e) {}
        return '<em class="ip-stg ip-stg-' + (i < 2 ? 'q' : i < 6 ? 'w' : 'd') + '" title="Stage ' + (i + 1) + ' of ' + IP_ST.length + (d ? ', updated ' + d : '') + '">' + ipx(p.stage) +
          (d ? '<span class="ip-sd"> &middot; ' + ipx(d) + '</span>' : '') + '</em>';
      };
      var ipCard = function (p) {
        var q = p.quote, body;
        if (q && (q.lines && q.lines.length || q.estimate || q.total)) {
          var rows = (q.lines || []).map(function (l) { return '<div><dt>' + ipx(l[0]) + '</dt><dd>' + ipx(l[1]) + '</dd></div>'; }).join('');
          var tot = '';
          if (q.estimate) tot += '<div class="ip-tr' + (q.total ? '' : ' ip-big') + '"><span>' + ipx(q.estimateLabel || 'Estimated Total, Before Discounts') + '</span><b>' + ipx(q.estimate) + '</b></div>';
          if (q.discount) tot += '<div class="ip-tr"><span>' + ipx(q.discount.label) + '</span><b>' + ipx(q.discount.amount) + '</b></div>';
          if (q.total) tot += '<div class="ip-tr ip-big"><span>' + ipx(q.totalLabel === 'Your Price' || !q.totalLabel ? 'Quoted Price' : q.totalLabel) + '</span><b>' + ipx(q.total) + '</b></div>';
          body = (rows ? '<dl class="ip-q">' + rows + '</dl>' : '') + (tot ? '<div class="ip-tot">' + tot + '</div>' : '') +
            '<p class="ip-n">' + (q.note ? ipx(q.note) + ' ' : '') + 'Questions or changes? Call or text Gregg at <a href="tel:+16088200224">608-820-0224</a>.</p>';
        } else {
          body = '<p class="ip-w">The quote details will appear here once they&rsquo;re ready for your review.</p>';
        }
        // the quote's PDF, saved when Gregg made its SOW and opened only through the portal's sign-in (Gregg, Dec 22)
        if (p.pdf) body += '<a class="ip-pdf" href="' + ipx(p.pdf) + '" target="_blank" rel="noopener"><span class="ip-pdf-i" aria-hidden="true">PDF</span>' +
          '<span><b>View the ' + (p.sample ? 'Sample ' : '') + 'Quote PDF</b><small>Land Access Consent and Scope of Work and Quote</small></span></a>';
        // SignWell signing (Gregg, Dec 22; functions/_lib/signwell.js): the agent who asked for the quote signs it here
        // opens in its own tab, where SignWell's window fills the screen (Gregg, Dec 22: "can the pdf open in its own window for signing?")
        if (p.sign) body += '<a class="btn-or ip-sign" href="' + ipx(p.sign.url) + '" target="_blank" rel="opener">Review and Sign</a>';
        if (p.signed) body += '<p class="ip-n"><b>Signed.</b> The PDF link above opens the signed copy.</p>';
        // a sample card shows what a quote looks like, marked Sample on the card and in its PDF (Gregg, Dec 22)
        if (p.sample) body = '<p class="ip-sn">This is a sample, with a made-up property, to show what a quote looks like. Your real quotes show up here the same way.</p>' + body;
        // collapsed to the outline, name and tags, and the line under them; a tap on that top part opens the rest (Gregg, Dec 20)
        var bid = 'ip-b-' + ipx(p.id);
        return '<article class="ip-c" id="ip-' + ipx(p.id) + '"><button type="button" class="ip-hd" aria-expanded="false" aria-controls="' + bid + '">' + ipMap(p.shape) +
          '<span class="ip-ti"><span class="ip-top"><b>' + ipx(p.name) + '</b>' + (p.sample ? '<em class="ip-smp">Sample</em>' : '') + '<em class="ip-k">' + ipx(p.kind || 'Project') + '</em>' +
          ipStage(p) + '</span>' +
          '<span class="ip-m">' + [p.where, p.ac].filter(Boolean).map(ipx).join(' &middot; ') + '</span></span>' +
          '<span class="ip-cv" aria-hidden="true"></span></button><div class="ip-b" id="' + bid + '" hidden>' + body +
          (p.adminNote ? '<p class="ip-ad">Admin only: ' + ipx(p.adminNote) + '</p>' : '') + '</div></article>';
      };
      var ip = document.createElement('section');
      ip.className = 'sec oh-ip';
      ip.innerHTML = '<p class="kick">In Progress</p><h2>Quotes &amp; Projects in Progress</h2>' +
        '<p class="body">Quotes waiting on your review and Land Intelligence Packages being made. Once a Land Intelligence Package is delivered, its listing moves to the pane on the right.</p>' +
        (PJ.length ? '<div class="ip-l">' + PJ.map(ipCard).join('') + '</div>' : '<p class="ip-e">Nothing is in progress right now. When you request a Land Intelligence Package, its quote shows up here.</p>');
      ip.addEventListener('click', function (e) {
        if (e.target.closest && e.target.closest('.ip-sign')) return;   // a link: its own tab
        var b = e.target.closest && e.target.closest('.ip-hd'); if (!b || !ip.contains(b)) return;
        var open = b.getAttribute('aria-expanded') !== 'true', bd = document.getElementById(b.getAttribute('aria-controls'));
        b.setAttribute('aria-expanded', open ? 'true' : 'false');
        if (bd) bd.hidden = !open;
      });
      how.appendChild(ip);
      // a link to one quote, like the "quote is ready" email's (Gregg, Dec 22): #ip-<card id> opens this tab, scrolls to the
      // card and opens it; #in-progress goes to the section
      var ipGo = function () {
        var h = (location.hash || '').slice(1);
        if (!h) { try { h = (sessionStorage.getItem('nvIp') || '').slice(1); sessionStorage.removeItem('nvIp'); } catch (e) {} }   // kept through sign-in
        if (!/^(in-progress|ip-[\w-]+)$/.test(h)) return;
        var c = h === 'in-progress' ? null : document.getElementById(h), t = c || ip;
        if (h !== 'in-progress' && !c) return;
        var tb = document.querySelector('.ptab[data-pane="how"]');
        if (tb && !(tb.classList.contains('on') || tb.getAttribute('aria-selected') === 'true')) tb.click();
        setTimeout(function () {
          if (c) { var hd = c.querySelector('.ip-hd'); if (hd && hd.getAttribute('aria-expanded') !== 'true') hd.click(); }
          t.scrollIntoView({ behavior: 'smooth', block: 'start' });
          t.classList.remove('pm-hl'); void t.offsetWidth; t.classList.add('pm-hl');
        }, 300);
      };
      setTimeout(ipGo, 400); window.addEventListener('hashchange', ipGo);
    }
    var L = window.NV_LISTINGS;
    var uc = document.createElement('section');
    uc.className = 'pstage puc'; uc.setAttribute('aria-label', 'UC listing pages'); uc.hidden = true;
    uc.innerHTML = '<div class="uc-w"><p class="kick">UC Hunting Properties &middot; United Country Midwest Lifestyle Properties</p><h1 class="uc-h">UC Listing Pages</h1>' +
      '<p class="uc-n">' + L.length + (L.length === 1 ? ' listing' : ' listings') + '</p><div class="uc-l">' +
      L.map(function (l) {
        return '<a class="uc-c" href="' + l.href + '" target="_blank" rel="noopener"><span class="uc-i"><img src="' + l.img + '" alt="The ' + l.name + ' listing page" loading="lazy" decoding="async"></span>' +
          '<span class="uc-t"><span class="uc-top"><b>' + l.name + '</b><em class="uc-s">' + l.status + '</em>' +
          (l.agent ? '<span class="uc-a"><i>Listing Agent:</i> ' + l.agent + '</span>' : '') + '</span>' +
          '<span class="uc-m">' + [l.where, l.ac].filter(Boolean).join(' &middot; ') + (l.pkg ? ' &middot; <span class="uc-p">' + l.pkg + '</span>' : '') + '</span>' +
          (l.flown || l.note ? '<span class="uc-d">' + [l.flown, l.note].filter(Boolean).join('. ') + '.</span>' : '') + '<span class="dv-b">Open the Listing Page &rarr;</span></span></a>';
      }).join('') +
      '<p class="uc-e">' + (L.length ? 'Your next listing will appear here once its Land Intelligence Package is delivered.' : window.NV_LISTINGS_TOTAL === 0 ? 'Your first listing will appear here once its Land Intelligence Package is delivered.' : 'No listings are shared with you yet. Ask your agency admin or Novak Geospatial Solutions&trade;.') + '</p></div></div>';
    (sample || main).insertAdjacentElement('afterend', uc);
    function syncUC() {
      var on = how.classList.contains('on');
      if (on) { main.hidden = true; if (sample) sample.hidden = true; uc.hidden = false; uc.scrollTop = 0; }
      else uc.hidden = true;
    }
    new MutationObserver(syncUC).observe(how, { attributes: true, attributeFilter: ['class'] });
    syncUC();
  })();
  var cur = 0;
  function show(i, user) {
    cur = i;
    lis.forEach(function (l, j) { l.classList.toggle('oh-on', j === i); l.setAttribute('aria-pressed', j === i); });
    views.forEach(function (v, j) { v.hidden = j !== i; });
    if (i === 0) initMap();
    if (i === 1) forProp();
    if (user) {
      var narrow = window.matchMedia('(max-width: 1000px)').matches;
      if (narrow) pord.scrollIntoView({ behavior: 'smooth', block: 'start' }); else pord.scrollTop = 0;
    }
  }
  function sync() {
    var on = pilot.classList.contains('on');
    if (on) { main.hidden = true; if (sample) sample.hidden = true; pord.hidden = false; show(cur, false); }
    else pord.hidden = true;
  }
  new MutationObserver(sync).observe(pilot, { attributes: true, attributeFilter: ['class'] });
  sync();

  // ---- link to the page's package comparison PDF, with a small picture of it ----
  // The current chart (See, Read, Know, Experience; Dec 13) lives with the Land Intelligence page on novakgs.com.
  // A client page published earlier can carry an older copy, so both the hub link and the page's own PDF bar point here.
  (function () {
    var r = document.querySelector('[aria-label="Package comparison (PDF)"]'); if (!r) return;
    r.querySelectorAll('a[href$=".pdf"]').forEach(function (a) { a.setAttribute('href', CUR_PDF); });
    r.querySelectorAll('img').forEach(function (i) { i.removeAttribute('srcset'); i.setAttribute('src', CUR_THUMB); });
  })();
  function pdfHTML() {
    var pic = '<img src="' + CUR_THUMB + '" alt="" loading="lazy">';
    return '<a class="oh-pdf" href="' + CUR_PDF + '" target="_blank" rel="noopener">' + pic +
      '<span><b>Land Intelligence Package Comparison Chart</b><small>PDF &middot; Every feature in each Land Intelligence Package, side by side</small></span><em>Open the PDF</em></a>';
  }

  // ---- Step 1 form ----
  function formHTML() {
    var pk = PK.map(function (o) {
      return '<label class="oh-pk" data-k="' + o.key + '"><input type="radio" name="package" value="' + esc(o.name + ' (' + o.full + ')') + '" data-k="' + o.key + '" required>' +
        '<span class="oh-pkb"><span class="oh-pkn"><b class="oh-nm" tabindex="0" aria-describedby="oh-pop-' + o.key + '">' + o.name + '</b><i class="oh-i" aria-hidden="true">i</i></span>' +
        '<span class="oh-pkf">' + esc(o.full) + (o.key === 'exp' ? ' <em class="oh-exw" style="text-transform:none;letter-spacing:.02em">w/ 3D Map</em>' : '')   /* Gregg, Dec 21: 'w/ 3D Map' */ + '</span>' +
        '<span class="oh-pkp" data-k="' + o.key + '">' + rateTxt(o) + '</span></span>' +
        '<span class="oh-pop" id="oh-pop-' + o.key + '" role="tooltip"><strong>' + o.name + ': ' + esc(o.full) + '</strong>' + features(o.name) +
        (o.key === 'exp' ? '<p class="oh-pb">The 3D Interactive Map is included.</p><p class="oh-pb oh-n360" hidden>Novak360&trade; is included.</p>' : '') + '</span></label>';
    }).join('');
    var chip = function (name, vals) { return vals.map(function (v) { return '<label class="oh-chip"><input type="radio" name="' + name + '" value="' + esc(v) + '"><span>' + esc(v) + '</span></label>'; }).join(''); };
    return '<div class="phead"><div><p class="kick">Step 1 of ' + lis.length + '</p><h1>Requested Land Intelligence Package/Service</h1>' +
      '<p class="sub">Pick the Land Intelligence Package for this listing and fill in what you know about the property. Prices update as you go.</p></div></div>' +
      '<form class="oh-form" novalidate>' +
      '<fieldset class="oh-fs"><legend>Land Intelligence Package</legend>' + pdfHTML() + '<p class="oh-help">Hover over or tap a Land Intelligence Package name to see what it includes.</p><div class="oh-pks">' + pk + '</div></fieldset>' +
      '<fieldset class="oh-fs"><legend>Add or Leave Out</legend>' +
        '<label class="oh-opt" id="oh-o3d"><input type="checkbox" name="addOn3d" value="1" disabled><span><b>3D Interactive Map</b><small class="oh-o3dn">Pick &lsquo;See,&rsquo; &lsquo;Read,&rsquo; or &lsquo;Know&rsquo; the Land Packages to add it. &lsquo;Experience&rsquo; the Land Package already includes it.</small></span><em class="oh-op" id="oh-p3d"></em></label>' +
        '<label class="oh-opt oh-n360" id="oh-o360" hidden><input type="checkbox" name="addOn360" value="1" disabled><span><b>Novak360&trade;</b><small class="oh-o360n"></small></span><em class="oh-op" id="oh-p360"></em></label>' +
        '<label class="oh-opt" id="oh-osee"><input type="checkbox" name="skipSee" value="1" disabled><span><b>Leave out &lsquo;See&rsquo; the Land Package (Listing Media)</b><small>Already have someone doing your standard aerial photos and videos? Works with &lsquo;Read,&rsquo; &lsquo;Know,&rsquo; or &lsquo;Experience&rsquo; the Land Packages.</small></span><em class="oh-op" id="oh-psee">&minus; 75% of &lsquo;See&rsquo; the Land Package</em></label>' +
        '<label class="oh-opt" id="oh-ognd"><input type="checkbox" name="noGroundPhotos" value="1"><span><b>No ground-level photos</b><small>Can&rsquo;t be combined with leaving out &lsquo;See&rsquo; the Land Package.</small></span><em class="oh-op">&minus;$50</em></label>' +
      '</fieldset>' +
      '<fieldset class="oh-fs"><legend>Your Information</legend><div class="oh-g2">' +
        '<label class="oh-f"><span>Name <i>*</i></span><input name="name" autocomplete="name" required></label>' +
        '<label class="oh-f"><span>Company/Business Name</span><input name="company" autocomplete="organization"></label>' +
        '<label class="oh-f"><span>Phone</span><input name="phone" type="tel" autocomplete="tel"></label>' +
        '<label class="oh-f"><span>Email <i>*</i></span><input name="email" type="email" autocomplete="email" required></label>' +
      '</div></fieldset>' +
      '<fieldset class="oh-fs"><legend>Property</legend><p class="oh-help oh-help1">Give at least one: the address or location, the parcel number, or a pin on the map.</p><div class="oh-g2">' +
        '<label class="oh-f"><span>Address or location</span><input name="address" placeholder="Street address, or road and town"></label>' +
        '<label class="oh-f"><span>Parcel number</span><input name="parcel"></label></div>' +
        '<div class="oh-mapw"><div class="oh-maph"><span>GPS mark: tap the map to drop a pin</span><button type="button" class="oh-lnk" id="oh-clr" hidden>Clear the pin</button></div><div id="oh-map" class="oh-map" aria-label="Map for dropping a pin on the property"></div><p class="oh-pin" id="oh-pin">No pin yet.</p>' +
        '<input type="hidden" name="lat"><input type="hidden" name="lng"></div>' +
        '<div class="oh-g3">' +
        '<label class="oh-f"><span>Total acres</span><input name="acres" inputmode="decimal" placeholder="e.g. 80"></label>' +
        '<label class="oh-f"><span>Approximate listing price</span><input name="listPrice" inputmode="numeric" placeholder="$"></label>' +
        '<label class="oh-f"><span>Target listing date</span><input name="listDate" type="date"></label></div>' +
        '<div class="oh-f"><span>Current listing status</span><div class="oh-chips">' + chip('listStatus', ['Coming Soon', 'Active', 'Prospective']) + '</div></div>' +
        // Gregg, Dec 22: whether the listing is already signed to the agent, and if not, about when it will be (for flight planning)
        '<div class="oh-f"><span>Is the listing signed to you yet? <i>*</i></span><div class="oh-chips">' + chip('listingSigned', ['Yes, Signed', 'Not Yet']) + '</div></div>' +
        '<div class="oh-f oh-sgt" hidden><span>If not, about when do you expect it to be signed? <i>*</i></span><div class="oh-chips">' + chip('signTimeline', ['Within 2 Weeks', '2\u20134 Weeks', '1\u20133 Months', '3+ Months', 'Not Sure']) + '</div></div>' +
        '<div class="oh-f"><span>Property type</span><div class="oh-chips">' + chip('propertyType', ['Farm', 'Recreation/Hunting', 'Commercial', 'Lots/Development', 'Home/Structure on Acreage', 'Other']) + '</div>' +
        '<input name="propertyTypeOther" class="oh-other" placeholder="Describe the property type" hidden></div>' +
        '<label class="oh-f"><span>Anything else I should know?</span><textarea name="notes" rows="3"></textarea></label>' +
      '</fieldset>' +
      '<fieldset class="oh-fs"><legend>Land Access Consent</legend><p class="oh-help">These go on the Land Access Consent for this property.</p>' +
        '<label class="oh-f"><span>Landowner</span><input name="landowner" autocomplete="off"></label>' +
        '<label class="oh-opt"><input type="checkbox" name="notifyBeforeVisits" value="1"><span><b>Notify before any trips to the land</b><small>Check this if the realtor or the owner wants a heads-up before each visit.</small></span></label>' +
        '<div class="oh-f"><span>Access notes</span>' +
          '<p class="oh-help">Use this space for land access, codes, gates, things you want featured prominently, things you want left out of the pictures, hazards, and the name and phone of who to contact before visits.</p>' +
          '<textarea name="accessNotes" rows="6"></textarea>' +
          '<label class="oh-na"><input type="checkbox" name="notesNA" value="1"><span>N/A</span></label></div>' +
      '</fieldset>' +
      '<input type="hidden" name="estimate"><div class="oh-hp" aria-hidden="true"><label>Website <input name="website" tabindex="-1" autocomplete="off"></label></div>' +
      '<div class="oh-est" aria-live="polite"><div class="oh-estl" id="oh-estl"></div><div class="oh-estt"><span>Estimated Total, Before Discounts</span><b id="oh-tot">&mdash;</b></div>' +
        '<p class="oh-estn">This estimate is before any discount we&rsquo;ve already agreed on. Each Land Intelligence Package is a base price plus a rate for each acre. Your final price, with any agreed discount applied, comes on the Scope of Work and Quote in Step 2.</p></div>' +
      '<p class="oh-err" id="oh-err" role="alert" hidden></p>' +
      '<div class="oh-sub"><button type="submit" class="btn-or">Send My Request</button></div>' +
      '</form><div class="oh-done" hidden></div>';
  }

  var form = pord.querySelector('.oh-form');
  var done = pord.querySelector('.oh-done');
  var f = form.elements;
  function acres() { var a = parseFloat(String(f.acres.value).replace(/,/g, '')); return a > 0 ? a : 0; }
  function pick() { var r = form.querySelector('input[name=package]:checked'); return r ? PK.filter(function (o) { return o.key === r.dataset.k; })[0] : null; }
  function update() {
    var ac = acres(), p = pick(), lines = [], tot = 0;
    form.querySelectorAll('.oh-pk').forEach(function (l) { l.classList.toggle('on', !!(p && p.key === l.dataset.k)); });
    PK.forEach(function (o) { var el = form.querySelector('.oh-pkp[data-k=' + o.key + ']'); el.textContent = ac ? usd(priceOf(o, ac)) : rateTxt(o); });
    var is3dIncl = p && p.key === 'exp';
    f.addOn3d.disabled = !p || is3dIncl; if (is3dIncl) f.addOn3d.checked = true; else if (!p) f.addOn3d.checked = false;
    if (p && !is3dIncl && f.addOn3d.dataset.wasIncl) { f.addOn3d.checked = false; }
    f.addOn3d.dataset.wasIncl = is3dIncl ? '1' : '';
    pord.querySelector('#oh-o3d').classList.toggle('dis', f.addOn3d.disabled);
    pord.querySelector('.oh-o3dn').innerHTML = is3dIncl ? 'Included with &lsquo;Experience&rsquo; the Land Package.' : p ? 'The whole property as a true-to-scale 3D model: canopy height, 3D flight routes, photo points at drone height, 2&#8209;ft contours, and measuring.' : 'Pick &lsquo;See,&rsquo; &lsquo;Read,&rsquo; or &lsquo;Know&rsquo; the Land Packages to add it. &lsquo;Experience&rsquo; the Land Package already includes it.';
    if (N360) {
      f.addOn360.disabled = !p || is3dIncl; if (is3dIncl) f.addOn360.checked = true; else if (!p || f.addOn360.dataset.wasIncl) f.addOn360.checked = false;
      f.addOn360.dataset.wasIncl = is3dIncl ? '1' : '';
      pord.querySelector('#oh-o360').classList.toggle('dis', f.addOn360.disabled);
      pord.querySelector('.oh-o360n').innerHTML = is3dIncl ? 'Included with &lsquo;Experience&rsquo; the Land Package.' : p ? 'Look in every direction from above the property: up to ' + N360.viewpoints + ' linked aerial 360 viewpoints, with the property lines and up to ' + N360.labels + ' labels.' : 'Pick &lsquo;See,&rsquo; &lsquo;Read,&rsquo; or &lsquo;Know&rsquo; the Land Packages to add it. &lsquo;Experience&rsquo; the Land Package already includes it.';
      pord.querySelector('#oh-p360').textContent = is3dIncl ? 'Included' : ac && p ? '+' + usd(add360(p, ac, f.addOn3d.checked)) : '+' + rate360();
    }
    pord.querySelector('#oh-psee').innerHTML = ac ? '&minus;' + usd(skipSee(ac)) : '&minus; 75% of &lsquo;See&rsquo; the Land Package';
    pord.querySelector('#oh-p3d').textContent = is3dIncl ? 'Included' : ac ? '+' + usd(p ? add3d(p, ac) : priceOf(P3D, ac)) : '+' + rateTxt(P3D);
    f.skipSee.disabled = !p || p.key === 'see'; if (f.skipSee.disabled) f.skipSee.checked = false;
    pord.querySelector('#oh-osee').classList.toggle('dis', f.skipSee.disabled);
    f.noGroundPhotos.disabled = f.skipSee.checked; if (f.skipSee.checked) f.noGroundPhotos.checked = false;
    pord.querySelector('#oh-ognd').classList.toggle('dis', f.noGroundPhotos.disabled);
    var sg = form.querySelector('input[name=listingSigned]:checked'), sgt = pord.querySelector('.oh-sgt');
    sgt.hidden = !(sg && sg.value === 'Not Yet');
    if (sgt.hidden) sgt.querySelectorAll('input').forEach(function (x) { x.checked = false; });
    f.propertyTypeOther.hidden = !(form.querySelector('input[name=propertyType]:checked') || {}).value || form.querySelector('input[name=propertyType]:checked').value !== 'Other';
    if (p && ac) {
      var pp = priceOf(p, ac); tot += pp;
      lines.push(['&lsquo;' + p.name + '&rsquo; the Land Package: ' + p.full + ' <small>' + acTxt(ac) + ' at ' + rateTxt(p) + '</small>', usd(pp)]);
      if (is3dIncl) lines.push(['3D Interactive Map', 'Included']);
      else if (f.addOn3d.checked) { var a3 = add3d(p, ac); tot += a3; lines.push(['3D Interactive Map' + (a3 < priceOf(P3D, ac) ? ' <small>held to the &lsquo;Experience&rsquo; the Land Package price</small>' : ''), '+' + usd(a3)]); }
      if (N360 && is3dIncl) lines.push(['Novak360&trade;', 'Included']);
      else if (N360 && f.addOn360.checked) { var a6 = add360(p, ac, f.addOn3d.checked); tot += a6; lines.push(['Novak360&trade;' + (a6 < priceOf(N360, ac) ? ' <small>held to the &lsquo;Experience&rsquo; the Land Package price</small>' : ''), '+' + usd(a6)]); }
      if (f.skipSee.checked) { var ss = skipSee(ac); tot -= ss; lines.push(['Leave out &lsquo;See&rsquo; the Land Package', '&minus;' + usd(ss)]); }
      if (f.noGroundPhotos.checked) { tot -= NO_GROUND; lines.push(['No ground-level photos', '&minus;' + usd(NO_GROUND)]); }
      pord.querySelector('#oh-tot').textContent = usd(tot);
      f.estimate.value = usd(tot);
    } else {
      pord.querySelector('#oh-tot').innerHTML = '&mdash;';
      f.estimate.value = '';
      lines.push([!p && !ac ? 'Pick a Land Intelligence Package and enter total acres to see the estimate.' : !p ? 'Pick a Land Intelligence Package to see the estimate.' : 'Enter total acres to see the estimate.', '']);
    }
    pord.querySelector('#oh-estl').innerHTML = lines.map(function (l) { return '<div><span>' + l[0] + '</span><em>' + l[1] + '</em></div>'; }).join('');
  }
  form.addEventListener('input', update); form.addEventListener('change', update); update();
  fetch('/client-order/novak360-price.json', { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (j) {
    if (!(j.base > 0)) return;
    N360 = j; var w = pord.querySelector('.oh-exw'); if (w) w.innerHTML = 'w/ 3D Map &amp; Novak360&trade;'; pord.querySelectorAll('.oh-n360').forEach(function (x) { x.hidden = false; }); update();
  }).catch(function () {});
  f.notesNA.addEventListener('change', function () { f.accessNotes.disabled = this.checked; if (this.checked) f.accessNotes.value = ''; });

  // pop-ups: hover on devices with a mouse, tap/click toggles anywhere
  form.querySelectorAll('.oh-nm, .oh-i').forEach(function (n) {
    n.addEventListener('click', function (e) {
      var pop = n.closest('.oh-pk').querySelector('.oh-pop'), was = pop.classList.contains('open');
      form.querySelectorAll('.oh-pop.open').forEach(function (x) { x.classList.remove('open'); });
      if (!was) pop.classList.add('open');
    });
  });
  document.addEventListener('click', function (e) { if (!e.target.closest('.oh-pk')) form.querySelectorAll('.oh-pop.open').forEach(function (x) { x.classList.remove('open'); }); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') form.querySelectorAll('.oh-pop.open').forEach(function (x) { x.classList.remove('open'); }); });

  // ---- map inlay (Leaflet, loaded the first time Step 1 shows) ----
  var map = null, pin = null, mapLoading = false;
  function initMap() {
    if (map) { setTimeout(function () { map.invalidateSize(); }, 50); return; }
    if (mapLoading) return; mapLoading = true;
    var css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css'; document.head.appendChild(css);
    var s = document.createElement('script'); s.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
    s.onload = function () {
      var L = window.L;
      map = L.map('oh-map', { scrollWheelZoom: true, dragging: !L.Browser.mobile }).setView([43.1, -89.4], 8);
      var img = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, attribution: 'Imagery &copy; Esri' });
      var road = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap contributors' });
      road.addTo(map);
      L.control.layers({ 'Streets': road, 'Aerial': img }, null, { position: 'topright' }).addTo(map);
      map.on('click', function (e) { setPin(e.latlng.lat, e.latlng.lng); });
      setTimeout(function () { map.invalidateSize(); }, 80);
    };
    s.onerror = function () { pord.querySelector('#oh-map').innerHTML = '<p class="oh-pin">The map couldn&rsquo;t load. Use the address or parcel number instead.</p>'; };
    document.head.appendChild(s);
  }
  function setPin(lat, lng) {
    var L = window.L;
    if (pin) pin.setLatLng([lat, lng]); else pin = L.circleMarker([lat, lng], { radius: 9, color: '#fff', weight: 3, fillColor: (getComputedStyle(document.documentElement).getPropertyValue('--or').trim() || '#e8711a'), fillOpacity: 1 }).addTo(map);
    f.lat.value = lat.toFixed(6); f.lng.value = lng.toFixed(6);
    pord.querySelector('#oh-pin').textContent = 'Pin at ' + lat.toFixed(5) + ', ' + lng.toFixed(5);
    pord.querySelector('#oh-clr').hidden = false;
  }
  pord.querySelector('#oh-clr').addEventListener('click', function () {
    if (pin) { map.removeLayer(pin); pin = null; }
    f.lat.value = ''; f.lng.value = ''; pord.querySelector('#oh-pin').textContent = 'No pin yet.'; this.hidden = true;
  });

  // ---- send ----
  var err = pord.querySelector('#oh-err');
  function fail(msg, el) { err.textContent = msg; err.hidden = false; if (el && el.focus) el.focus(); }
  form.addEventListener('submit', function (e) {
    e.preventDefault(); err.hidden = true;
    if (!pick()) return fail('Please pick a Land Intelligence Package.', form.querySelector('input[name=package]'));
    if (!f.name.value.trim()) return fail('Please add your name.', f.name);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.value.trim())) return fail('Please add a valid email.', f.email);
    if (!f.address.value.trim() && !f.parcel.value.trim() && !f.lat.value) return fail('Please add the property address, a parcel number, or drop a pin on the map.', f.address);
    if (f.acres.value.trim() && !acres()) return fail('Please enter total acres as a number.', f.acres);
    var sgd = form.querySelector('input[name=listingSigned]:checked');
    if (!sgd) return fail('Please say whether the listing is signed to you yet.', form.querySelector('input[name=listingSigned]'));
    if (sgd.value === 'Not Yet' && !form.querySelector('input[name=signTimeline]:checked')) return fail('Please pick about when you expect the listing to be signed.', form.querySelector('input[name=signTimeline]'));
    var btn = form.querySelector('button[type=submit]'); btn.disabled = true; btn.textContent = 'Sending...';
    var fd = new FormData(form);
    fetch('_order', { method: 'POST', body: fd, credentials: 'same-origin' }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { r: r, j: j }; }); })
      .then(function (x) {
        if (!x.r.ok || !x.j.ok) throw new Error(x.j.error || 'Something went wrong. Please try again, or call or text (608) 820-0224.');
        var p = pick();
        rememberReq(f.address.value || (f.parcel.value ? 'Parcel ' + f.parcel.value : 'Map pin ' + f.lat.value + ', ' + f.lng.value), p.name + ': ' + p.full, x.j.ref || '');
        done.innerHTML = '<div class="oh-card oh-thx"><h2>Thanks, your request is in.</h2><p>I&rsquo;ll be in touch soon.</p>' +
          '<p class="oh-sum"><b>' + esc(p.name + ': ' + p.full) + '</b>' + (f.estimate.value ? ' &middot; estimate ' + esc(f.estimate.value) : '') + '<br>' +
          esc(f.address.value || (f.parcel.value ? 'Parcel ' + f.parcel.value : 'Map pin ' + f.lat.value + ', ' + f.lng.value)) + '</p>' +
          (x.j.preview ? '<p class="oh-prev">Preview only: nothing was sent.</p>' + (x.j.lines ? '<div class="oh-sum" style="text-align:left;margin-top:10px"><b>What you would get (SharePoint row and alert email):</b><br>' + x.j.lines.map(function (l) { return esc(l[0]) + ': ' + esc(l[1]); }).join('<br>') + '</div>' : '') : '') +
          '<div class="oh-next"><button type="button" class="btn-or oh-go2">Next: Step 2</button><button type="button" class="btn-ol oh-again">Start Another Request</button></div></div>';
        form.hidden = true; done.hidden = false; pord.scrollTop = 0; done.scrollIntoView({ block: 'nearest' });
        done.querySelector('.oh-go2').addEventListener('click', function () { show(1, true); });
        done.querySelector('.oh-again').addEventListener('click', function () { form.reset(); if (pin) { map.removeLayer(pin); pin = null; } pord.querySelector('#oh-pin').textContent = 'No pin yet.'; pord.querySelector('#oh-clr').hidden = true; f.accessNotes.disabled = false; update(); done.hidden = true; form.hidden = false; });
      })
      .catch(function (ex) { fail(ex.message); })
      .then(function () { btn.disabled = false; btn.textContent = 'Send My Request'; });
  });
  // ---- Step 2: what happens after the request (Gregg's words, Dec 14) ----
  function accessHTML(li) {
    var b = li.querySelector('b');
    return '<div class="phead"><div><p class="kick">Step 2 of ' + lis.length + '</p><h1>' + esc(b ? b.textContent.trim() : '') + '</h1></div></div>' +
      '<div class="oh-card oh-s2"><p>Once reviewed, you will receive an email requesting your electronic signature:</p><ul>' +
        '<li>granting access to the land for the drone flights</li>' +
        '<li>reviewing the Scope of Work (SOW) and final quote</li>' +
        '<li>once signed, the flights will be scheduled (Step 3)</li>' +
      '</ul><h3 class="oh-pt">Payment Timeline</h3>' +
      '<p>Projects can be cancelled at no charge any time before the first flight. If a project is cancelled after flights have been flown, a partial refund is issued, less the cost of the flight time and travel already completed. Otherwise, payment is due at delivery and final review (Step 5), when an invoice will be sent.</p></div>';
  }
  var REQ_KEY = 'ohReq:' + location.pathname;
  function rememberReq(where, pkg, ref) { try { sessionStorage.setItem(REQ_KEY, JSON.stringify({ where: where, pkg: pkg, ref: ref })); } catch (e) {} }
  function forProp() {}
})();

/* Live portal: load the 15% Founding Partner pricing and quoted package names for the Pricing tab once (the preview adds it itself). */
(function () {
  if (document.querySelector('script[src*="pricing-fp.js"]')) return;
  var me = document.currentScript, base = (me && me.src) ? new URL('.', me.src).href : '/client-order/';
  var s = document.createElement('script');
  s.src = base + 'pricing-fp.js?v=20261230e';
  document.body.appendChild(s);
})();

/* Novak360 on the Pricing tab (Gregg, Dec 30). */
(function () {
  if (document.querySelector('script[src*="novak360-pricing.js"]')) return;
  var s = document.createElement('script');
  s.src = '/client-order/novak360-pricing.js?v=20261230e';
  document.body.appendChild(s);
})();

/* MLS-Ready Media Package card (Gregg, Dec 15): opens the download panel once the job's mls/mls.json exists. */
(function () {
  if (document.querySelector('script[src*="mls-package.js"]')) return;
  var me = document.currentScript, base = (me && me.src) ? new URL('.', me.src).href : '/client-order/';
  var s = document.createElement('script');
  s.src = base + 'mls-package.js?v=7';
  document.body.appendChild(s);
})();

/* Company Portal: light only (Gregg, Dec 16: "the portal should not have a dark toggle option. default light only").
   The light/dark switch in the header is hidden, and the page is kept on its light theme even if a dark choice was saved. */
(function () {
  if (!/^\/client-portals\/|^\/clientportals\/|^\/clients\/hamele-26-244\//i.test(location.pathname)) return;
  var root = document.documentElement;
  function light() { if (root.getAttribute('data-theme') !== 'light') root.setAttribute('data-theme', 'light'); }
  light();
  if (window.MutationObserver) new MutationObserver(light).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  var st = document.createElement('style');
  st.textContent = '.oh-nodark{display:none!important}';
  document.head.appendChild(st);
  ['uch', 'uch-mini'].forEach(function (id) {
    var h = document.getElementById(id); if (!h) return;
    [].forEach.call(h.querySelectorAll('.theme-toggle,button,[role="button"]'), function (b) {
      if (b.classList.contains('theme-toggle') || /theme|dark mode|light mode/i.test((b.getAttribute('aria-label') || '') + ' ' + (b.title || ''))) b.classList.add('oh-nodark');
    });
  });
})();

/* Company Portal tour (Gregg, Dec 16): a click-through tour of the portal, with a Tour button beside Menu. */
(function () {
  if (!document.getElementById('pp-pilot') || document.querySelector('script[src*="portal-tour.js"]')) return;
  var me = document.currentScript, base = (me && me.src) ? new URL('.', me.src).href : '/client-order/';
  var s = document.createElement('script');
  s.src = base + 'portal-tour.js?v=20261230e';
  document.body.appendChild(s);
})();

// Gregg, Dec 16: the "Featured" tag on the Pricing tab (Experience card, 3D Interactive Parcel Map) sat as a big pill
// across the line's text. Any short Featured tag on the portal reads as a small inline tag instead, in the portal's colour.
(function () {
  var st = document.createElement('style');
  st.textContent = '.oh-ftag{display:inline-block!important;position:static!important;transform:none!important;float:none!important;inset:auto!important;' +
    'margin:0 6px!important;padding:1px 6px!important;border-radius:4px!important;background:var(--or,#556d3d)!important;color:var(--on-or,#fff)!important;' +
    'font-size:10px!important;font-weight:700!important;line-height:1.5!important;letter-spacing:.1em!important;text-transform:uppercase!important;vertical-align:2px!important;' +
    'white-space:nowrap!important;box-shadow:none!important;border:0!important;min-height:0!important;height:auto!important;width:auto!important}';
  document.head.appendChild(st);
  function fix() {
    var all = document.querySelectorAll('span,em,b,i,small,strong,mark,sup,div');
    for (var i = 0; i < all.length; i++) {
      var e = all[i]; if (e.classList.contains('oh-ftag') || e.children.length) continue;
      if (/^\s*featured\s*$/i.test(e.textContent) && !e.closest('#ptour,.oh-show,button,a')) e.classList.add('oh-ftag');
    }
  }
  var t = 0; function soon() { clearTimeout(t); t = setTimeout(fix, 60); }
  fix(); new MutationObserver(soon).observe(document.body, { childList: true, subtree: true });
})();

/* Gregg, Dec 18 (company portal): "under what you get' on company portal remove "Card 1:" and "Card 2:" leave the parts
   after the :", "center-justify the 'founding partner' chip at the top", and on the Pricing tab: "put a jump link button to
   the package descriptions. put the value listing cap at the top, above the featured card '3d interactive parcel map' the the
   add-ons at the very bottom, put the package comparison charge above the pricing table." Each step applies once the part it
   moves is on the page (the page and the Founding Partner pricing build in steps), and leaves the page as it is otherwise. */
(function () {
  var st = document.createElement('style');
  st.textContent = '#uch .uch-t .for{display:flex!important;width:-moz-fit-content;width:fit-content;max-width:100%;margin-left:auto!important;margin-right:auto!important;align-self:center!important}' +
    '.oh-jump{display:inline-flex;align-items:center;gap:8px;margin:12px 0 4px;padding:10px 16px;border:0;border-radius:999px;background:var(--or,#556d3d);color:var(--on-or,#fff);font:700 14px/1.2 "Open Sans",Arial,sans-serif;cursor:pointer;text-decoration:none}' +
    '.hsteps .oh-jump.oh-req{display:flex;width:-moz-fit-content;width:fit-content;margin:10px 0 2px}.oh-jump:hover{filter:brightness(.93)}.oh-jump:focus-visible{outline:2px solid #e8711a;outline-offset:2px}' +
    '.li-pk2{scroll-margin-top:72px}.oh-cmp-moved{margin:14px 0}.oh-addons-moved{margin-top:22px}';
  document.head.appendChild(st);
  var pane = function () { return document.getElementById('pp-pricing') || (function () { var t = document.querySelector('table.prt2'); return t && (t.closest('[role=tabpanel]') || t.closest('section')); })(); };
  var done = {};
  // 1. What You Get: "Card 1: Customer-Facing Listing Page" reads "Customer-Facing Listing Page"
  function cards() {
    var root = document.getElementById('pp-sample'); if (!root) return false;
    var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), n, hit = false;
    while ((n = w.nextNode())) if (/^\s*Card \d+:\s*/.test(n.nodeValue)) { n.nodeValue = n.nodeValue.replace(/^(\s*)Card \d+:\s*/, '$1'); hit = true; }
    return hit || !!root.querySelector('.smpi');
  }
  // 2. Pricing: the Value Listing Cap first, above the featured 3D Interactive Parcel Map line
  function cap() {
    var p = pane(), c = p && p.querySelector('.licap'); if (!c) return false;
    if (!/0\.6%/.test(c.textContent)) return false;   // wait for the Founding Partner wording (pricing-fp.js)
    var feat = null;
    for (var s = c.previousElementSibling; s; s = s.previousElementSibling) if (/3D Interactive (Parcel )?Map/i.test(s.textContent)) feat = s;
    if (feat) c.parentNode.insertBefore(c, feat);
    return true;
  }
  // 3. Pricing: the Package Comparison Chart just above the price table
  function chart() {
    var p = pane(), t = p && p.querySelector('table.prt2'); if (!t) return false;
    var a = document.querySelector('[aria-label="Package comparison (PDF)"]');
    if (!a) { var l = document.querySelector('.pstage a[href*="Land-Intelligence-Packages.pdf"]'); a = l && l.closest('section,div[class]'); }
    if (!a || p.contains(a)) return !!a;
    var box = t.parentNode; if (box.classList.contains('nvp-tscroll')) box = box.parentNode;
    if (!box || !p.contains(box) || box === p) return false;
    a.classList.add('oh-cmp-moved');
    box.parentNode.insertBefore(a, box);
    return true;
  }
  // 4. Pricing: a button that jumps to the package descriptions (the tiered package cards)
  function jump() {
    var p = pane(), cardsEl = document.querySelector('.li-pk2'); if (!p || !cardsEl) return false;
    if (p.querySelector('.oh-jump')) return true;
    var h = null; p.querySelectorAll('h2').forEach(function (x) { if (!h && /Land Intelligence Packages/i.test(x.textContent)) h = x; });
    if (!h) return false;
    var at = h.nextElementSibling && h.nextElementSibling.tagName === 'P' ? h.nextElementSibling : h;
    var b = document.createElement('button'); b.type = 'button'; b.className = 'oh-jump';
    b.innerHTML = 'See What&rsquo;s in Each Package <span aria-hidden="true">&darr;</span>';
    b.addEventListener('click', function () { var c = document.querySelector('.li-pk2'); if (c) c.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
    at.parentNode.insertBefore(b, at.nextSibling);
    return true;
  }
  // 5. Pricing: the Lot Series and Farm Data add-ons at the very bottom, after the package descriptions
  function addons() {
    var cardsEl = document.querySelector('.li-pk2'); if (!cardsEl) return false;
    var lot = null; document.querySelectorAll('strong').forEach(function (b) { if (!lot && b.textContent.trim() === 'Lot Series') lot = b; });
    if (!lot) return false;
    var box = lot.parentElement;
    while (box && box.parentElement && !/Farm Data/.test(box.textContent)) box = box.parentElement;
    if (!box || box.contains(cardsEl) || /Founding Partner Terms|Listing Media, Plus/.test(box.textContent)) return false;
    var stage = cardsEl.closest('.pstage') || cardsEl.parentNode;
    if (box.parentNode === stage && !box.nextElementSibling) return true;
    box.classList.add('oh-addons-moved');
    stage.appendChild(box);
    return true;
  }
  // 6. How It Works, Step 1: a button that goes to the Request tab (Gregg, Dec 18: "step one should have a jump link button
  //    taking them to the request tab"). Phones use the Request button in the portal's section bar; wider screens open Step 1's form.
  function reqBtn() {
    var li = document.querySelector('#pp-pilot .hsteps > li'); if (!li) return false;
    if (li.querySelector('.oh-jump')) return true;
    var b = document.createElement('button'); b.type = 'button'; b.className = 'oh-jump oh-req';
    b.innerHTML = 'Go to the Request Tab <span aria-hidden="true">&rarr;</span>';
    b.addEventListener('click', function (e) {
      e.stopPropagation();
      var bar = document.querySelector('.nvp-pbar button[data-nvp-k="request"]');
      if (bar) bar.click(); else li.click();
    });
    li.appendChild(b);
    return true;
  }
  var steps = { cards: cards, cap: cap, chart: chart, jump: jump, addons: addons, reqBtn: reqBtn }, tries = 0;
  function run() {
    Object.keys(steps).forEach(function (k) { if (!done[k]) { try { done[k] = steps[k](); } catch (e) { done[k] = true; } } });
    if (Object.keys(steps).some(function (k) { return !done[k]; }) && ++tries < 40) setTimeout(run, 250);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run();
})();

// The portal's Menu (Gregg, Dec 22): "this menu shouldn't link back to the main site. Just one button should. It should
// however link directly to the live and in progress listings, and provide a sign-out button." The page's own Menu (built
// with the portal page) is rewritten here, so every company portal gets it without a new page upload:
//   Live Listings                   the listings tab, its right pane (on a phone, the listings under the tab's text)
//   Quotes & Projects in Progress   the same tab, its In Progress section (only for visitors who may see quotes)
//   Visit novakgs.com               the one way back to the main site
//   Sign Out                        <portal>/_signout, which ends the agent and portal-password sessions on this device;
//                                   in Gregg's admin view it signs him out of the admin pages; the sample portal has no session
(function () {
  var I = {
    live: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 10.5 12 4l9 6.5"/><path d="M5 9.5V20h14V9.5"/><path d="M10 20v-5h4v5"/></svg>',
    ip: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>',
    site: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.4 2.3 3.6 5.1 3.6 8.5s-1.2 6.2-3.6 8.5c-2.4-2.3-3.6-5.1-3.6-8.5S9.6 5.8 12 3.5z"/></svg>',
    out: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4"/><path d="M10 16l-4-4 4-4"/><path d="M6 12h10"/></svg>'
  };
  function build() {
    var menu = document.getElementById('uch-menu'), tab = document.querySelector('.ptab[data-pane="how"]');
    if (!menu || !tab) return false;
    if (menu.getAttribute('data-pm')) return true;
    menu.setAttribute('data-pm', '1');
    var sample = /^\/samples\//.test(location.pathname);
    var admin = !!document.querySelector('.nv-admin');
    var at = location.pathname.match(/^\/(?:client-portals|clients)\/[^\/]+\//);
    var out = sample ? '' : admin ? '/clients/admin/logout' : at ? at[0] + '_signout' : '';
    // the server sends NV_PROJECTS as a list to Gregg, the portal password and agency admins, and null to other agents
    var seesIP = sample || Array.isArray(window.NV_PROJECTS);
    var logo = menu.querySelector('.uch-menu-logo');
    menu.innerHTML = (logo ? '<span class="uch-menu-logo">' + logo.innerHTML + '</span>' : '') +
      '<a class="pm-go" href="#live-listings" data-pm="live">' + I.live + '<span>Live Listings</span></a>' +
      (seesIP ? '<a class="pm-go" href="#in-progress" data-pm="ip">' + I.ip + '<span>Quotes &amp; Projects in Progress</span></a>' : '') +
      '<span class="pm-rule" aria-hidden="true"></span>' +
      '<a class="nav-quote pm-site" href="/" target="_blank" rel="noopener">' + I.site + '<span>Visit novakgs.com</span></a>' +
      (out || sample ? '<a class="pm-out" href="' + (out || '#') + '" data-pm="out">' + I.out + '<span>Sign Out</span></a>' : '');
    function close() {
      menu.hidden = true;
      document.querySelectorAll('.uch-mbtn').forEach(function (b) { b.setAttribute('aria-expanded', 'false'); });
    }
    function phone() { return document.documentElement.classList.contains('nvp-portal'); }
    function land(k) {
      var t = k === 'ip' ? document.querySelector('.oh-ip') : document.querySelector('.puc');
      if (!t) return;
      if (phone() || window.matchMedia('(max-width: 1000px)').matches) {
        // the page scrolls: put the section just under whatever is pinned to the top
        var bar = document.querySelector('.nvp-pbar'), pin = 0;
        [bar, document.querySelector('#uch-mini.on')].forEach(function (p) { if (p) pin = Math.max(pin, p.getBoundingClientRect().bottom); });
        window.scrollTo({ top: Math.max(0, t.getBoundingClientRect().top + window.pageYOffset - pin - 10), behavior: 'smooth' });
      } else if (k === 'ip') {
        t.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else {
        var w = t.querySelector('.uc-w'); if (w) w.scrollTop = 0;
      }
      if (k === 'ip') { t.classList.remove('pm-hl'); void t.offsetWidth; t.classList.add('pm-hl'); }
    }
    function note(text) {
      var n = document.querySelector('.pm-note');
      if (!n) { n = document.createElement('div'); n.className = 'pm-note'; n.setAttribute('role', 'status'); document.body.appendChild(n); }
      n.textContent = text; n.classList.add('on');
      clearTimeout(n._t); n._t = setTimeout(function () { n.classList.remove('on'); }, 6000);
    }
    menu.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('a[data-pm]'); if (!a) return;
      var k = a.getAttribute('data-pm');
      if (k === 'out') {
        if (sample) { e.preventDefault(); close(); note('This is a sample portal, so there\u2019s nothing to sign out of. In your company\u2019s portal, Sign Out ends your session on this device.'); }
        return;
      }
      e.preventDefault(); close();
      var on = tab.classList.contains('on') || tab.getAttribute('aria-selected') === 'true';
      if (!on) tab.click();
      setTimeout(function () { land(k); }, on ? 0 : 120);
    });
    return true;
  }
  var n = 0;
  function run() { if (!build() && ++n < 40) setTimeout(run, 250); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run();
})();
