/* Novak|GS phone layout for client pages (map viewers, 3D models, land maps).
   Loaded in <head> of client pages. On a phone it switches the page to a phone-first layout:
   full-screen map, compact title bar, bottom tab bar, and the side panel as a bottom sheet.
   The desktop layout is untouched on larger screens.
   ?view=phone or ?view=desktop picks a layout and remembers it on this device; ?view=auto forgets the choice.
   It moves the page's own buttons and panels rather than copying them, so every click handler and the
   visit tracking keep working as they do on a computer. */
(function () {
  'use strict';
  var d = document, H = d.documentElement, KEY = 'nvView';
  if (window.__nvPhone) return; window.__nvPhone = 1;
  var q = (location.search.match(/[?&]view=(phone|desktop|auto)\b/) || [])[1], pref = null;
  try { if (q === 'auto') localStorage.removeItem(KEY); else if (q) localStorage.setItem(KEY, q); pref = localStorage.getItem(KEY); } catch (e) { pref = q || null; }
  var small = window.matchMedia('(max-width: 760px), (max-height: 500px) and (pointer: coarse)').matches;
  var on = pref === 'phone' || (pref !== 'desktop' && small);
  window.NV_PHONE = on;

  function setView(v) {
    try { localStorage.setItem(KEY, v); } catch (e) {}
    var u = new URL(location.href); u.searchParams.delete('view');
    if (v === 'phone' || !small) u.searchParams.set('view', v);   // keeps working where storage is blocked
    location.replace(u.toString());
  }
  function ready(fn) { if (d.readyState !== 'loading') fn(); else d.addEventListener('DOMContentLoaded', fn); }
  function el(tag, cls, html) { var e = d.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function $(s, r) { return (r || d).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || d).querySelectorAll(s)); }

  if (!on) {
    // a phone that chose the computer layout gets a small way back
    if (small) ready(function () {
      if (!$('#app,body.app')) return;
      var b = el('button', 'nvp-back', 'Phone View'); b.type = 'button';
      b.style.cssText = 'position:fixed;right:10px;bottom:calc(10px + env(safe-area-inset-bottom,0px));z-index:60;border:0;border-radius:999px;padding:10px 16px;background:#1F3444;color:#fff;font:700 13px Arial,sans-serif;box-shadow:0 3px 12px rgba(0,0,0,.3)';
      b.onclick = function () { setView('phone'); };
      d.body.appendChild(b);
    });
    return;
  }

  H.classList.add('nv-phone');
  var vp = $('meta[name=viewport]');
  if (vp && !/viewport-fit/.test(vp.content)) vp.content += ', viewport-fit=cover';

  // ------------------------------------------------------------------ icons
  var P = {
    layers: '<path d="M12 3 2 8l10 5 10-5-10-5Z"/><path d="m2 13 10 5 10-5"/><path d="m2 17.5 10 5 10-5" opacity=".55"/>',
    results: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    downloads: '<path d="M12 3v12m0 0-5-5m5 5 5-5M4 20h16"/>',
    about: '<circle cx="12" cy="12" r="9.5"/><path d="M12 11v6M12 7.2v.1"/>',
    display: '<path d="M12 2 3 7v10l9 5 9-5V7l-9-5Z"/><path d="m3 7 9 5 9-5M12 12v10"/>',
    measure: '<path d="m3 17 14-14 4 4L7 21l-4-4Z"/><path d="m7 13 2 2m1-5 2 2m1-5 2 2"/>',
    property: '<path d="M3 11 12 3l9 8"/><path d="M5 9.5V21h14V9.5"/><path d="M10 21v-6h4v6"/>',
    deer: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.2"/><path d="M12 1.5v3M12 19.5v3M1.5 12h3M19.5 12h3"/>',
    guide: '<path d="M4 4.5A2.5 2.5 0 0 1 6.5 2H20v17H6.5A2.5 2.5 0 0 0 4 21.5v-17Z"/><path d="M4 21.5A2.5 2.5 0 0 1 6.5 19H20v3H6.5"/>',
    contact: '<path d="M6.6 10.8a15 15 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25c1.1.37 2.3.57 3.6.57a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1L6.6 10.8Z"/>',
    dot: '<circle cx="12" cy="12" r="4"/>',
    fit: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
    ruler: '<path d="m3 17 14-14 4 4L7 21l-4-4Z"/><path d="m7 13 2 2m1-5 2 2m1-5 2 2"/>',
    key: '<path d="M8 6h13M8 12h13M8 18h13"/><rect x="2.5" y="4.5" width="3" height="3" rx=".5"/><rect x="2.5" y="10.5" width="3" height="3" rx=".5"/><rect x="2.5" y="16.5" width="3" height="3" rx=".5"/>',
    camera: '<path d="M3 8.5A1.5 1.5 0 0 1 4.5 7h2.8l1.5-2.5h6.4L16.7 7h2.8A1.5 1.5 0 0 1 21 8.5V18a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18V8.5Z"/><circle cx="12" cy="13" r="3.6"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
    up: '<path d="m6 15 6-6 6 6"/>',
    down: '<path d="m6 9 6 6 6-6"/>',
    play: '<path d="M7 4.5v15l12-7.5-12-7.5Z" fill="currentColor"/>'
  };
  var ALIAS = { files: 'downloads', results: 'results', layers: 'layers' };
  function icon(name) {
    return '<svg class="nvp-i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (P[ALIAS[name] || name] || P.dot) + '</svg>';
  }
  // wrap a button's own text in a visually hidden span (still read by screen readers and by visit tracking) and add an icon
  function iconize(b, name, keepText) {
    if (!b || b.getAttribute('data-nvp-i')) return b;
    b.setAttribute('data-nvp-i', name);
    var txt = (b.textContent || '').replace(/\s+/g, ' ').trim();
    if (txt && !b.getAttribute('aria-label')) b.setAttribute('aria-label', txt);
    if (!keepText) { b.innerHTML = icon(name) + '<span class="nvp-vh">' + txt + '</span>'; }
    else { b.insertAdjacentHTML('afterbegin', icon(name)); }
    return b;
  }

  // ------------------------------------------------------------------ shared pieces
  // The sheet: the page's own side panel, slid up from the bottom.
  function makeSheet(cfg) {
    var side = cfg.side, bar = cfg.bar, tabs = cfg.tabs, kind = cfg.kind;
    side.classList.add('nvp-sheet');
    side.removeAttribute('aria-label');
    var head = el('div', 'nvp-sh',
      '<span class="nvp-grab" aria-hidden="true"></span><b class="nvp-st"></b>' +
      '<button type="button" class="nvp-sx" data-nvp="expand" aria-label="Expand">' + icon('up') + '</button>' +
      '<button type="button" class="nvp-sx" data-nvp="close" aria-label="Close">' + icon('close') + '</button>');
    side.insertBefore(head, side.firstChild);
    var foot = el('div', 'nvp-sf');
    var dl = el('button', 'nvp-desk', 'Switch to Desktop Version'); dl.type = 'button';
    dl.onclick = function () { setView('desktop'); };
    if (cfg.footText) foot.appendChild(el('p', 'nvp-disc', cfg.footText));
    foot.appendChild(dl);
    side.appendChild(foot);
    var title = $('.nvp-st', head), open = false;

    function label(t) { return (t.getAttribute('aria-label') || t.textContent || '').replace(/\s+/g, ' ').trim(); }
    function current() { return tabs.filter(function (t) { return t.classList.contains('on'); })[0] || tabs[0]; }
    function sync() {
      var c = current();
      title.textContent = c ? label(c) : '';
      side.setAttribute('data-nvp-tab', c ? (c.getAttribute('data-p') || c.getAttribute('data-pane') || '') : '');
      tabs.forEach(function (t) { t.classList.toggle('nvp-act', open && t === c); });
    }
    function show(v, full) {
      open = v;
      side.classList.toggle('nvp-on', v);
      side.classList.toggle('nvp-full', !!(v && full));
      H.classList.toggle('nvp-sheet-open', v);
      $('[data-nvp=expand]', head).innerHTML = icon(side.classList.contains('nvp-full') ? 'down' : 'up');
      $('[data-nvp=expand]', head).setAttribute('aria-label', side.classList.contains('nvp-full') ? 'Shrink' : 'Expand');
      sync();
    }
    // tapping a tab opens its sheet; tapping the open tab again closes it
    var prev = null;
    bar.addEventListener('click', function (e) {     // capture: before the page's own tab handler changes the tab
      var t = e.target.closest('button'); prev = (t && open) ? current() : null;
    }, true);
    bar.addEventListener('click', function (e) {
      var t = e.target.closest('button'); if (!t || tabs.indexOf(t) < 0 || !e.isTrusted) return;   // page scripts switch tabs too: leave the sheet as it is
      var again = prev === t;
      setTimeout(function () { show(!again); }, 0);
    });
    head.addEventListener('click', function (e) {
      var b = e.target.closest('[data-nvp]');
      if (!b) { if (e.target.closest('.nvp-grab,.nvp-st')) show(true, !side.classList.contains('nvp-full')); return; }
      if (b.getAttribute('data-nvp') === 'close') show(false);
      else show(true, !side.classList.contains('nvp-full'));
    });
    // swipe the sheet's top edge: down closes (or shrinks), up expands
    var y0 = null;
    head.addEventListener('pointerdown', function (e) { if (!e.target.closest('button')) y0 = e.clientY; });
    head.addEventListener('pointerup', function (e) {
      if (y0 == null) return; var dy = e.clientY - y0; y0 = null;
      if (dy > 50) { if (side.classList.contains('nvp-full')) show(true, false); else show(false); }
      else if (dy < -50) show(true, true);
    });
    head.addEventListener('pointercancel', function () { y0 = null; });
    // results rows and "show on map" buttons should reveal the map
    side.addEventListener('click', function (e) {
      if (e.target.closest('#p_results tbody tr, .show, [data-nvp-map]')) show(false);
    });
    d.addEventListener('keydown', function (e) { if (e.key === 'Escape' && open) show(false); });
    new MutationObserver(sync).observe(bar, { attributes: true, subtree: true, attributeFilter: ['class'] });
    sync();
    return { show: show };
  }

  function makeBar(tabsEl, tabs, kind) {
    tabsEl.classList.add('nvp-bar');
    tabsEl.setAttribute('role', 'tablist');
    tabs.forEach(function (t) {
      var k = t.getAttribute('data-p') || t.getAttribute('data-pane') || 'dot';
      if (!t.getAttribute('data-nvp-i')) {
        t.setAttribute('data-nvp-i', k);
        t.insertAdjacentHTML('afterbegin', icon(k));
        var s = el('span', 'nvp-tl'); while (t.childNodes.length > 1) s.appendChild(t.childNodes[1]); t.appendChild(s);
      }
    });
  }

  // a floating column of round buttons on the right edge of the map
  // (a <header> element so visit tracking keeps logging these as tools, as it does on a computer)
  function makeFab(host) {
    var f = el('header', 'nvp-fab'); f.setAttribute('role', 'toolbar'); f.setAttribute('aria-label', 'Map tools');
    host.appendChild(f);
    return f;
  }
  function row(f) { var r = el('div', 'nvp-row'); f.appendChild(r); return r; }
  function roundBtn(name, title) {
    var b = el('button', 'nvp-rb', icon(name)); b.type = 'button'; b.title = title; b.setAttribute('aria-label', title); return b;
  }
  // opening a map tool means the map is wanted: put the sheet away
  // (when the sheet is open, close it first and act once it has slid away, then undo any sideways scroll the browser added)
  function unshift(n) {
    for (; n && n.nodeType === 1; n = n.parentNode) {
      if (n.scrollLeft) n.scrollLeft = 0;
      if (n.scrollTop && n !== document.scrollingElement && /hidden|clip/.test(getComputedStyle(n).overflowY)) n.scrollTop = 0;   // a box that can't be scrolled by hand shouldn't stay scrolled
    }
  }
  function mapFirst(n, then) {
    if (!H.classList.contains('nvp-sheet-open')) { then(); return; }
    var x = $('.nvp-sx[data-nvp=close]'); if (x) x.click();
    setTimeout(function () { then(); unshift(n); requestAnimationFrame(function () { unshift(n); }); }, 300);
  }
  function measureRow(f, tools, mapEl, needTip) {
    if (!tools.length) return null;
    var r = row(f), b = roundBtn('ruler', 'Measure'), tray = el('div', 'nvp-tray');
    b.setAttribute('aria-expanded', 'false');
    r.appendChild(b); r.appendChild(tray);
    tools.forEach(function (t) { t.classList.add('nvp-pill'); tray.appendChild(t); });
    function anyOn() { return tools.some(function (t) { return t.classList.contains('on'); }); }
    b.onclick = function () {
      var openNow = !r.classList.contains('nvp-open');
      function set() { r.classList.toggle('nvp-open', openNow); b.setAttribute('aria-expanded', String(openNow)); }
      if (openNow) { mapFirst(r, set); return; }
      if (anyOn()) { tools.filter(function (t) { return t.classList.contains('on'); })[0].click(); }
      set();
    };
    var tipEl = null;
    if (needTip) { tipEl = el('div', 'nvp-mhint'); tipEl.hidden = true; mapEl.appendChild(tipEl); }
    new MutationObserver(function () {
      var cur = tools.filter(function (t) { return t.classList.contains('on'); })[0];
      b.classList.toggle('on', !!cur);
      if (tipEl) {
        tipEl.hidden = !cur;
        if (cur) tipEl.textContent = /area/i.test(cur.id) ? 'Tap points around the area. Double-tap the last point to finish.' : 'Tap points along the line. Double-tap the last point to finish.';
      }
    }).observe(tray, { attributes: true, subtree: true, attributeFilter: ['class'] });
    return r;
  }
  function keyRow(f, legend, cls) {
    if (!legend) return null;
    var r = row(f), b = roundBtn('key', 'Map Key'); r.appendChild(b);
    b.onclick = function () { var v = !H.classList.contains('nvp-key'); function set() { H.classList.toggle('nvp-key', v); b.classList.toggle('on', v); } if (v) mapFirst(r, set); else set(); };
    function avail() { r.classList.toggle('nvp-off', legend.hidden || !legend.innerHTML.trim()); }
    new MutationObserver(avail).observe(legend, { attributes: true, childList: true, attributeFilter: ['hidden'] });
    avail();
    return r;
  }

  function partsText(n) {
    var kids = $$(':scope > *', n), t = kids.length ? kids.map(function (k) { return k.textContent; }) : [n.textContent];
    return t.map(function (x) { return x.replace(/\s+/g, ' ').trim(); }).filter(Boolean).join(' \u00b7 ');
  }

  // a row that scrolls sideways fades at the edge that has more to see
  function fadeRow(r) {
    if (!r) return;
    function upd() {
      var more = r.scrollWidth - r.clientWidth > 4;
      r.classList.toggle('nvp-fr', more && r.scrollLeft < r.scrollWidth - r.clientWidth - 4);
      r.classList.toggle('nvp-fl', more && r.scrollLeft > 4);
    }
    r.addEventListener('scroll', upd, { passive: true }); window.addEventListener('resize', upd);
    new MutationObserver(upd).observe(r, { childList: true }); setTimeout(upd, 300); upd();
  }

  // phones don't double-click: say "tap" in the measuring hints
  function tapWords(node) {
    if (!node) return;
    function fix() {
      var t = node.textContent, n = t.replace(/Right-click removes the last point/g, 'Clear Last removes the last point').replace(/Double-click/g, 'Double-tap').replace(/double-click/g, 'double-tap').replace(/\bClick\b/g, 'Tap').replace(/\bclick\b/g, 'tap');
      if (n !== t && node.children.length === 0) node.textContent = n;
    }
    new MutationObserver(fix).observe(node, { childList: true, characterData: true, subtree: true }); fix();
  }

  // ------------------------------------------------------------------ adapter: map viewers (3D model and volumetrics / cut-fill)
  function viewer() {
    var app = $('#app'), header = $('#app > header'), aside = $('#panel'), map = $('#map'), tabsEl = aside && $('.tabs', aside);
    if (!app || !header || !aside || !map || !tabsEl) return false;
    H.classList.add('nvp-viewer');
    var is3d = !!$('#mDist') || !!$('#flythru');
    if (is3d) H.classList.add('nvp-3d');
    var tabs = $$('button', tabsEl), tools = $('.tools', header) || header;
    // bottom bar: the page's own tabs, below the map
    makeBar(tabsEl, tabs);
    app.appendChild(tabsEl);
    // footer text moves into the sheet
    var foot = $('#app > footer'), ft = foot ? $('span', foot) : null;
    var sheet = makeSheet({ side: aside, bar: tabsEl, tabs: tabs, kind: 'viewer', footText: ft ? ft.textContent.replace(/\s+/g, ' ').trim() : '' });
    // map tools
    var f = makeFab(map);
    var home = $('#home', tools);
    if (home) row(f).appendChild(iconize(home, 'fit')).classList.add('nvp-rb');
    var mtools = ['#mDist', '#mLine', '#mHeight', '#mArea', '#mClear'].map(function (s) { return $(s, tools); }).filter(Boolean);
    measureRow(f, mtools, map, !$('#hint'));
    var legend = !is3d ? $('#legend', map) : null;
    if (legend) keyRow(f, legend);
    var shot = $('#shot', tools);
    if (shot) row(f).appendChild(iconize(shot, 'camera')).classList.add('nvp-rb');
    var fly = $('#flythru', tools);
    if (fly) { var fh = el('header', 'nvp-fly'); fh.setAttribute('role', 'toolbar'); fh.appendChild(fly); map.appendChild(fh); fly.insertAdjacentHTML('afterbegin', icon('play')); }
    // (header buttons not moved here, like the sample's package download, stay hidden: the Downloads sheet lists the same files)
    var tg = $('#toggle', tools); if (tg) tg.hidden = true;
    fadeRow($('#views', map));
    var tip = $('#hintText'); if (tip) tapWords(tip);
    // let the map catch up with its new size
    setTimeout(function () { window.dispatchEvent(new Event('resize')); }, 60);
    return true;
  }

  // ------------------------------------------------------------------ adapter: land intelligence interactive map
  function landmap() {
    var ab = $('.ab'), side = ab && $('.ab > .side'), stabs = side && $('.stabs', side), stage = $('#map.stage, .stage.viewer'), wrap = $('#mapwrap');
    if (!ab || !side || !stabs || !stage || !wrap) return false;
    H.classList.add('nvp-landmap');
    var tabs = $$('.st', stabs);
    makeBar(stabs, tabs);
    ab.parentNode.insertBefore(stabs, ab.nextSibling);
    var af = $('footer.af');
    makeSheet({ side: side, bar: stabs, tabs: tabs, kind: 'landmap', footText: af ? partsText(af) : '' });
    // the quote button joins the row above the title, so the property name has room
    var nav = $('.pvnav'), quote = $('header.ah .ah-b');
    if (nav && quote) { quote.classList.add('nvp-navq'); nav.insertBefore(quote, nav.firstChild); }
    // map tools join the zoom buttons on the right
    var zoom = $('.zoom', wrap);
    var f = zoom || makeFab(stage);
    if (zoom) { zoom.classList.add('nvp-fab'); $$('button', zoom).forEach(function (b) { b.classList.add('nvp-rb'); var r = el('div', 'nvp-row'); zoom.insertBefore(r, b); r.appendChild(b); }); }
    // every map tool the page put in its tool bar (listing pages add Ellipse, GPS, Undo and Clear All)
    var qt = $('.qv-tools', stage), mt = qt ? $$('button', qt) : [];
    if (!mt.length) mt = ['#msrLine', '#msrArea', '#msrClear'].map(function (s) { return $(s); }).filter(Boolean);
    var mr = measureRow(f, mt, wrap);
    if (mr) $('.nvp-tray', mr).classList.add('qv-tools');   // listing scripts treat taps inside .qv-tools as tool taps, not map taps
    var mkey = $('#mkey');
    if (mkey) { keyRow(f, mkey); mkey.classList.add('nvp-legend'); }
    var tip = $('.msr-tip', wrap); if (tip) tapWords(tip);
    var ptip = $('.pwm-tip', wrap); if (ptip) tapWords(ptip);   // listing pages: their own measure hint
    fadeRow($('.qv .presets', stage));
    var hint = $('#hint', wrap); if (hint) hint.hidden = true;
    setTimeout(function () { window.dispatchEvent(new Event('resize')); }, 60);
    // the measure tip is created by a later script on some pages
    setTimeout(function () { var t = $('.msr-tip', wrap); if (t) tapWords(t); var pt = $('.pwm-tip', wrap); if (pt && pt !== ptip) tapWords(pt); }, 800);
    return true;
  }

  // ------------------------------------------------------------------ start
  var tries = 0;
  function start() {
    if (viewer() || landmap()) { H.classList.add('nvp-ready'); return; }
    if (++tries < 12) setTimeout(start, 250);       // the 3D viewer builds its page from a script
    else H.classList.remove('nv-phone');              // not a page this layout knows: leave it as it is
  }
  ready(start);
  // ?nvdebug=1 (support only): lists the boxes around the Property heading, to find what stops a panel scrolling
  if (/[?&]nvdebug=1\b/.test(location.search)) setTimeout(function () {
    var h = $$('h2').filter(function (x) { return /property facts/i.test(x.textContent); })[0], out = [];
    for (var n = h; n && n !== d.documentElement; n = n.parentNode) { var c = getComputedStyle(n); out.push(n.tagName.toLowerCase() + (n.id ? '#' + n.id : '') + (typeof n.className === 'string' && n.className.trim() ? '.' + n.className.trim().split(/\s+/).join('.') : '') + ' | ' + c.display + ' ' + c.position + ' ov:' + c.overflowY + ' h:' + n.clientHeight + '/' + n.scrollHeight + ' ta:' + c.touchAction); }
    var b = d.createElement('pre'); b.textContent = out.join('\n'); b.style.cssText = 'position:fixed;left:0;right:0;top:0;z-index:99999;margin:0;padding:6px;background:#000;color:#0f0;font:10px/1.3 monospace;white-space:pre-wrap;max-height:70vh;overflow:auto'; d.body.appendChild(b);
  }, 2500);
})();
