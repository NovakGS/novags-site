/* York 26-246 (Town of York, EXIT): adds the Thermals & Hunting Conditions card to the maps of the live listing page.
   Served only on York by functions/listings/[[path]].js (EXTRA). Live wind comes from /api/conditions (NWS). */
(function () {
  var V = '6';
  function css(h) { var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = h; document.head.appendChild(l); }
  function js(s) { return new Promise(function (ok, no) { var e = document.createElement('script'); e.src = s; e.onload = ok; e.onerror = no; document.body.appendChild(e); }); }
  // a card at the top right of the map: under the Measure bar and left of the zoom buttons on the 2D map, under the bar and above the
  // locate button and compass on the 3D map. In the 3D map's full screen it moves into that map's own page, and back afterwards.
  function place(sec) {
    var map = document.getElementById('mapwrap'), o3 = document.getElementById('ov-3d'), R = document.documentElement;
    if (!map) return false;
    var api = null, was = '', full = null, seen = null, mt = function (e) { return parseFloat(getComputedStyle(e).getPropertyValue('--mt-b')) || 51; };
    function put(host, top, right, foot, wide) {
      if (sec.parentNode !== host) host.appendChild(host.ownerDocument === sec.ownerDocument ? sec : host.ownerDocument.adoptNode(sec));
      var v = [top, right, foot, wide].join(); if (v === was) return; was = v;
      sec.style.setProperty('--th-top', top + 'px'); sec.style.setProperty('--th-right', right + 'px'); sec.style.setProperty('--th-foot', foot + 'px'); sec.style.maxWidth = wide;
    }
    function frame() { var f = o3 && o3.querySelector('iframe'); try { return f && f.contentDocument && f.contentDocument.getElementById('mtools') ? f.contentWindow : null; } catch (e) { return null; } }
    function shown(e) { return !!e && !e.hidden && e.offsetWidth > 0; }
    function lay() {
      var phone = R.classList.contains('nv-phone'), w = o3 && !o3.hidden ? frame() : null, d = w && w.document, head = sec.querySelector('.th-head'), h = (head ? head.offsetHeight : 42) + 8;
      if (o3 && !o3.hidden && !w) { sec.style.visibility = 'hidden'; return; } sec.style.visibility = '';
      if (d) {
        if (seen !== d) { seen = d; hookFrame(w, d); }
        var small = w.innerWidth <= 720, t = mt(d.documentElement) + 11, r = small ? 104 : 12;
        d.documentElement.style.setProperty('--th-h', h + 'px');
        put(full === d && d.fullscreenElement ? (d.fullscreenElement === d.documentElement ? d.body : d.fullscreenElement) : o3, t, r, small ? 50 : 262, small ? 'calc(100% - 114px)' : 'calc(100% - 24px)');
        if (api && api.isOpen() && (shown(d.getElementById('help')) || shown(d.getElementById('mlog')))) api.close();
      } else {
        put(map, mt(map) + (phone ? 10 : 11), 64, 48, 'calc(100% - 76px)'); map.style.setProperty('--th-h', h + 'px');
        if (api && api.isOpen() && (shown(document.getElementById('dpop')) || shown(document.getElementById('pwm-log')))) api.close();
      }
    }
    function hookFrame(w, d) {      // the 3D map's own boxes at this corner open under the closed card; on a phone the measurement list is only as tall as what is in it (Dec 31, 2026)
      var s = d.createElement('style'), V = 'calc(var(--mt-b,51px) + 11px + var(--th-h,50px))!important'; s.textContent = 'html #mlog,html .help{top:' + V + '}.nv-thc{z-index:20!important}@media(max-width:720px){html #mlog{bottom:auto!important}#mlog .mi{max-height:calc(30vh - 40px)}}'; d.head.appendChild(s);
      [].forEach.call(document.querySelectorAll('link[href*="listing-fixes/thermals.css"]'), function (l) { var c = d.createElement('link'); c.rel = 'stylesheet'; c.href = l.href; d.head.appendChild(c); });
      d.addEventListener('fullscreenchange', function () { full = d.fullscreenElement ? d : null; lay(); });
    }
    var s = document.createElement('style'), V = 'calc(var(--mt-b,51px) + 11px + var(--th-h,50px))!important';
    s.textContent = '.mapwrap.pw-hasmt #pwm-log,.mapwrap.pw-hasmt #dpop{top:' + V + '}html.nv-phone .mapwrap.pw-hasmt #hint{top:' + V + '}'; document.head.appendChild(s);
    ['pointerdown', 'mousedown', 'touchstart', 'wheel', 'dblclick', 'contextmenu', 'click', 'keydown'].forEach(function (t) { sec.addEventListener(t, function (e) { e.stopPropagation(); }, { passive: true }); });
    sec.className = 'nv-thc'; lay(); setInterval(lay, 400); window.addEventListener('resize', lay); if (o3) new MutationObserver(lay).observe(o3, { attributes: true, attributeFilter: ['hidden'] });
    return function (a) {
      api = a; lay();
      sec.querySelector('.th-head').addEventListener('click', function () {      // on a phone, put the Maps sheet away so the open card can be seen
        if (!api.isOpen() || !R.classList.contains('nv-phone')) return;
        [].forEach.call(document.querySelectorAll('.nvp-sx'), function (x) { var r = x.getBoundingClientRect(); if (r.width && r.top < window.innerHeight && getComputedStyle(x).visibility !== 'hidden') x.click(); });
      });
    };
  }
  function go() {
    var sec = document.createElement('section'); sec.id = 'thermals'; sec.setAttribute('aria-label', 'Thermals and hunting conditions');
    var ready = place(sec); if (!ready) return;
    css('/listing-fixes/thermals.css?v=' + V);
    js('/listing-fixes/vendor/suncalc-1.9.0.js').then(function () { return js('/listing-fixes/thermals-3d.js?v=' + V); }).then(function () { return js('/listing-fixes/thermals.js?v=' + V); }).then(function () {
      ready(window.NovakThermals.mount(sec, { data: '/listing-fixes/data/york-26-246-thermals.json?v=' + V, conditionsUrl: '/api/conditions' }));
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
})();
