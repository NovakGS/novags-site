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
  // Company portals get the phone layout on phones like every other client page (Gregg, Dec 16 2026: "Put it live").
  // ?view=phonepreview still forces it on any screen, for checking on a computer.
  var PREVIEW = /[?&]view=phonepreview\b/.test(location.search);
  var q = (location.search.match(/[?&]view=(phone|desktop|auto)\b/) || [])[1], pref = null;
  try { if (q === 'auto') localStorage.removeItem(KEY); else if (q) localStorage.setItem(KEY, q); pref = localStorage.getItem(KEY); } catch (e) { pref = q || null; }
  var small = window.matchMedia('(max-width: 760px), (max-height: 500px) and (pointer: coarse)').matches;
  var on = PREVIEW || pref === 'phone' || (pref !== 'desktop' && small);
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
      if (!$('#app,body.app,.pab')) return;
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
    play: '<path d="M7 4.5v15l12-7.5-12-7.5Z" fill="currentColor"/>',
    steps: '<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1.6"/><circle cx="4.5" cy="12" r="1.6"/><circle cx="4.5" cy="18" r="1.6"/>',
    price: '<path d="M3 12.6V4a1 1 0 0 1 1-1h8.6a1 1 0 0 1 .7.3l7.4 7.4a1 1 0 0 1 0 1.4l-8.6 8.6a1 1 0 0 1-1.4 0l-7.4-7.4a1 1 0 0 1-.3-.7Z"/><circle cx="7.6" cy="7.6" r="1.4"/>',
    gift: '<path d="M3 8h18v4H3zM5 12v9h14v-9M12 8v13"/><path d="M12 8S10.5 3 7.8 3.6C5.6 4.1 6.4 8 12 8Zm0 0s1.5-5 4.2-4.4C18.4 4.1 17.6 8 12 8Z"/>',
    request: '<path d="M14 3H6a1.5 1.5 0 0 0-1.5 1.5v15A1.5 1.5 0 0 0 6 21h12a1.5 1.5 0 0 0 1.5-1.5V8.5L14 3Z"/><path d="M14 3v5.5h5.5M8.5 13h7M8.5 17h5"/>',
    back: '<path d="m15 5-7 7 7 7"/>'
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

  // ------------------------------------------------------------------ 3D viewer frames inside the map
  // The 3D Site and 3D: Inspection Model tabs show the job's own 3D viewer in a frame over the map (Gregg, Dec 19 2026:
  // the Inspection Photos list "is currently overtaking the majority of the map"). On a phone:
  // - while a frame shows, the round map buttons sit in the middle of the right edge, clear of the frame's view and tool bars;
  // - the Inspection Photos list starts folded to its title bar, a small tab at the bottom left; a tap opens it, a tap on its
  //   title folds it again. Picking a point (or its Photos) folds it so the model has the screen. The page's own scripts
  //   still open it to show a new spot and during the tour, and it folds again when the tour ends.
  // Only frames from this same site can be reached; the viewer's own files are not changed.
  var IP_CSS = '#ipList{left:10px!important;width:min(330px,calc(100% - 84px))!important;max-width:calc(100% - 84px)!important;'
    + 'max-height:max(170px,min(40vh,calc(100vh - 230px)))!important;border-radius:12px!important;box-shadow:0 3px 14px rgba(16,32,48,.32)!important}'
    + '#ipList .h{min-height:44px;box-sizing:border-box;padding:8px 12px!important;gap:8px!important;-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none}'
    + '#ipList .h:before{content:"";flex:none;width:18px;height:18px;background:no-repeat center/18px 18px url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 24 24%27 fill=%27none%27 stroke=%27%2317324F%27 stroke-width=%272.2%27 stroke-linecap=%27round%27 stroke-linejoin=%27round%27%3E%3Cpath d=%27M4 8h3l2-3h6l2 3h3v11H4z%27/%3E%3Ccircle cx=%2712%27 cy=%2713%27 r=%273.5%27/%3E%3C/svg%3E")}'
    + '#ipList .h b{font-size:11.5px!important;white-space:nowrap}'
    + '#ipList .h .ch{display:inline-block;width:22px;height:22px;line-height:22px;text-align:center;border-radius:50%;background:#eef1f4;color:#17324F!important;font-size:12px!important;transition:transform .2s}'
    + '#ipList.min .h .ch{transform:rotate(180deg)}'
    + '#ipList.min{width:auto!important;border-radius:999px!important}'
    + '#ipList.min .h{border-bottom:0!important;padding:8px 10px 8px 14px!important}'
    + '#ipList.min .h b{flex:none!important}'
    + '#ipList .b{-webkit-overflow-scrolling:touch;overscroll-behavior:contain}'
    + '#ipList .it{padding:9px 12px!important}'
    + '#ipList .acts .vp{height:30px!important;padding:0 9px!important}'
    // the tool bar beside it: short labels on one line (the full names stay for screen readers and tooltips)
    + '#ipTools{flex-wrap:nowrap!important;white-space:nowrap!important;max-width:calc(100% - 20px)!important}'
    + '#ipTools .ml{display:none!important}'
    + '#ipTools button.tb{font-size:0!important;white-space:nowrap!important;display:inline-flex!important;align-items:center;gap:5px}'
    + '#ipTools button.tb svg{width:16px!important;height:16px!important;flex:none}'
    + '#ipTools button.tb:after{font:700 12.5px/1 Arial,sans-serif}'
    // (the second content line keeps screen readers to the button's own full name)
    + '#ipFind:after{content:"Find Photos";content:"Find Photos"/""}#ipFind.on:after{content:"Tap the Model\\2026";content:"Tap the Model\\2026"/""}'
    + '#ipPdf:after{content:"PDF";content:"PDF"/""}#ipTour:after{content:"Tour";content:"Tour"/""}#ipSave:after{content:"Save";content:"Save"/""}';
  function frames(map) {
    function shown(f) { return f.offsetWidth > 0 && f.offsetHeight > 0 && getComputedStyle(f).visibility !== 'hidden'; }
    var pend = 0;
    function sync() { pend = 0; H.classList.toggle('nvp-frame', $$('iframe', map).some(shown)); }
    function soon() { if (!pend) pend = requestAnimationFrame(sync); }
    function inFrame(f) {
      var fd; try { fd = f.contentDocument; } catch (e) { return; }   // another site's frame: leave it as it is
      if (!fd || !fd.head || !fd.body || fd.getElementById('nvp-ip-css')) return;
      var st = fd.createElement('style'); st.id = 'nvp-ip-css'; st.textContent = IP_CSS; fd.head.appendChild(st);
      var box = null, inTour = false;
      function fold() { if (box) box.classList.add('min'); }
      function grab() {
        var b = fd.getElementById('ipList'); if (!b || b === box) return !!box;
        box = b; fold();   // starts folded: the model gets the screen
        // a tap on a point or its Photos button: fold the list after the page's own handler has run
        box.addEventListener('click', function (e) {
          var t = e.target; if (!t.closest || !t.closest('.it') || t.closest('input,textarea,.del')) return;
          setTimeout(fold, 0);
        }, true);
        return true;
      }
      if (!grab()) {
        var mo = new MutationObserver(function () { if (grab()) mo.disconnect(); });
        mo.observe(fd.body, { childList: true, subtree: true });
        setTimeout(function () { mo.disconnect(); }, 120000);
      }
      // the tour opens the list to show it; fold it again once the tour card goes away
      new MutationObserver(function () {
        var on = !!fd.getElementById('ipCard');
        if (inTour && !on) fold();
        inTour = on;
      }).observe(fd.body, { childList: true });
    }
    function hook(f) {
      if (f.__nvpHooked) return; f.__nvpHooked = 1;
      f.addEventListener('load', function () { inFrame(f); soon(); });
      inFrame(f);
    }
    $$('iframe', map).forEach(hook);
    new MutationObserver(function (list) {
      list.forEach(function (m) { [].forEach.call(m.addedNodes, function (n) { if (n.nodeType !== 1) return; if (n.tagName === 'IFRAME') hook(n); else $$('iframe', n).forEach(hook); }); });
      soon();
    }).observe(map, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style', 'hidden'] });
    map.addEventListener('click', function () { setTimeout(soon, 60); setTimeout(soon, 400); });
    window.addEventListener('resize', soon);
    sync();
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
    frames(map);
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

  // ------------------------------------------------------------------ adapter: company portal (a partner company's own page)
  // The portal's four tabs and its order form become a tab bar pinned to the top of the screen. Each tab is one screen: the tab's own text, then the
  // panel that sits beside it on a computer. The six steps open in place, as on a computer: tapping one opens it and closes the others.
  function portal() {
    var uch = $('#uch'), pab = $('.pab'), side = pab && $('.pside', pab), ptabs = side && $('.ptabs', side), pord = $('.pord');
    var pilot = $('#pp-pilot'), steps = pilot ? $$('.hsteps > li', pilot) : [];
    if (!uch || !pab || !side || !ptabs || !pord || !steps.length) return false;
    H.classList.add('nvp-portal');
    // the page keeps a hidden Intro tab first, so pick the tabs by the pane they open, not by position
    var vis = $$('[role=tab]', ptabs).filter(function (t) { return !t.hidden && t.style.display !== 'none'; });
    var tabs = ['pilot', 'pricing', 'sample', 'how'].map(function (k, i) { return $('[role=tab][data-pane="' + k + '"]', ptabs) || vis[i]; });
    var mini = $('#uch-mini'); if (mini) mini.hidden = true;
    var M = [
      { k: 'how', label: 'How It Works', icon: 'steps', tab: tabs[0] },
      { k: 'pricing', label: 'Pricing', icon: 'price', tab: tabs[1] },
      { k: 'get', label: 'What You Get', icon: 'gift', tab: tabs[2] },
      { k: 'listings', label: 'Listings', icon: 'property', tab: tabs[3] },
      { k: 'request', label: 'Request', icon: 'request', tab: tabs[0] }
    ].filter(function (m) { return m.tab; });
    var bar = el('nav', 'nvp-bar nvp-pbar'); bar.setAttribute('aria-label', 'Portal sections');
    M.forEach(function (m) {
      var b = el('button', '', icon(m.icon) + '<span class="nvp-tl">' + m.label + '</span>'); b.type = 'button';
      b.setAttribute('data-nvp-k', m.k); m.btn = b; bar.appendChild(b);
    });
    uch.parentNode.insertBefore(bar, uch.nextSibling);   // tabs sit under the header and stay pinned to the top
    // last thing on every screen: the switch to the desktop layout
    var foot = el('div', 'nvp-pfoot'), dl = el('button', 'nvp-desk', 'Switch to Desktop Version'); dl.type = 'button';
    dl.onclick = function () {   // the test link: drop it without saving a choice on this device
      var u = new URL(location.href); u.searchParams.delete('view'); location.replace(u.toString());
    }; foot.appendChild(dl);
    pab.parentNode.insertBefore(foot, pab.nextSibling);
    var mode = '', busy = false;
    function top() { window.scrollTo(0, 0); }
    function set(k, keepScroll) {
      mode = k; H.setAttribute('data-nvp-pt', k);
      M.forEach(function (m) {
        var a = m.k === k;
        m.btn.classList.toggle('nvp-act', a); m.btn.setAttribute('aria-current', a ? 'page' : 'false');
      });
      if (!keepScroll) { top(); requestAnimationFrame(top); setTimeout(top, 450); }   // the page scrolls to the order steps on its own
    }
    function isOn(t) { return !!t && (t.classList.contains('on') || t.getAttribute('aria-selected') === 'true'); }
    function pick(k) {
      var m = M.filter(function (x) { return x.k === k; })[0]; if (!m) return;
      busy = true;
      if (!isOn(m.tab)) m.tab.click();
      if (k === 'request') steps[0].click();
      busy = false;
      set(k);
    }
    bar.addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) pick(b.getAttribute('data-nvp-k')); });
    // the six steps open in place: each step's own panel (steps 2 to 6) sits right under it, and the page's own script
    // opens the one tapped and closes the others. Step 1's panel is the request form, which stays on the Request tab.
    steps.forEach(function (li, i) {
      var v = i > 0 && d.getElementById('oh-v' + (i + 1));
      if (v) {
          v.classList.add('nvp-inl'); li.parentNode.insertBefore(v, li.nextSibling);
          // the open card repeats the step's own text: show it once, inside the card
          var sp = li.querySelector('span'), norm = function (t) { return (t || '').replace(/\s+/g, ' ').trim(); };
          if (sp && [].some.call(v.querySelectorAll('.oh-card p'), function (q) { return norm(q.textContent) === norm(sp.textContent); })) li.classList.add('nvp-dup');
        }
      li.addEventListener('click', function (e) {
        if (busy || e.target.closest('a,button,input,select,textarea')) return;
        setTimeout(function () {   // keep the tapped step in view when a longer one above it closes
          var t = li.getBoundingClientRect().top, b = bar.getBoundingClientRect().bottom;
          if (t < b + 8) window.scrollBy(0, t - b - 12);
        }, 30);
      });
    });
    // page scripts (the tour, links between tabs) can switch tabs too: follow them
    new MutationObserver(function () {
      if (busy) return;
      var i = tabs.map(isOn).indexOf(true), k = ['how', 'pricing', 'get', 'listings'][i];
      if (k && !(k === 'how' && mode === 'request') && k !== mode) set(k, true);
    }).observe(ptabs, { attributes: true, subtree: true, attributeFilter: ['class', 'aria-selected'] });
    // the price table is wider than a phone: let it slide sideways, with the row names held in place
    var pt = $('table.prt2');
    if (pt && !pt.parentNode.classList.contains('nvp-tscroll')) {
      var wrap = el('div', 'nvp-tscroll'); pt.parentNode.insertBefore(wrap, pt); wrap.appendChild(pt);
      wrap.parentNode.insertBefore(el('p', 'nvp-thint', 'Slide the table sideways to see every Land Package \u2192'), wrap);
    }
    // on a phone the listings sit below this text, not beside it
    (function () {
      var w = d.createTreeWalker(side, NodeFilter.SHOW_TEXT, null), n;
      while ((n = w.nextNode())) if (/in the pane to the right/.test(n.nodeValue)) n.nodeValue = n.nodeValue.replace(/in the pane to the right/g, 'below');
    })();
    pick('how');
    return true;
  }

  // ------------------------------------------------------------------ start
  var tries = 0;
  function start() {
    if (viewer() || landmap() || portal()) { H.classList.add('nvp-ready'); return; }
    if (++tries < 16) setTimeout(start, 250);       // the 3D viewer builds its page from a script
    else H.classList.remove('nv-phone');              // not a page this layout knows: leave it as it is
  }
  ready(start);
})();
