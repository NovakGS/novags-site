/* Peaceful Waters listing (Gregg, Dec 15): a "GPS Point" tool on every map. Turn it on, tap the map, and a card
   shows that spot's latitude and longitude (decimal degrees, WGS 84) with a Copy button, ready to paste into
   onX, Gaia GPS, or Google Maps. 2D and thermal: the tool sits beside Distance and Area. 3D: a button on the model. */
(function () {
  'use strict';
  var stack = document.getElementById('stack'), tools = document.querySelector('.qv-tools');
  var wrap = stack && (stack.closest('.mapwrap') || stack.parentElement), o3 = document.getElementById('ov-3d');
  // map fractions <-> lon/lat: the same fit the page uses for "my location" (see peaceful-waters-photo-map.js)
  var U = [77.09324146597072, 0.0882868744442078, 6895.897890351774], V = [0.03416727393800113, -56.33310716293911, 2454.9507913543257];
  var DET = U[0] * V[1] - U[1] * V[0];
  function lonlat(x, y) { var a = x - U[2], b = y - V[2]; return [(a * V[1] - U[1] * b) / DET, (U[0] * b - V[0] * a) / DET]; }
  var XH = '<svg viewBox="0 0 34 34" aria-hidden="true"><g fill="none" stroke-linecap="round"><path d="M17 1v11M17 22v11M1 17h11M22 17h11" stroke="rgba(0,0,0,.75)" stroke-width="4.5"/><path d="M17 1v11M17 22v11M1 17h11M22 17h11" stroke="#ff8a1f" stroke-width="2"/><circle cx="17" cy="17" r="1.6" fill="#ff8a1f" stroke="rgba(0,0,0,.75)" stroke-width="1"/></g></svg>';
  var PIN = '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path fill="currentColor" d="M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z"/></svg>';

  var css = document.createElement('style');
  css.textContent =
    '.ah-tool.pw-gps-b{display:inline-flex;align-items:center;gap:5px}.ah-tool.pw-gps-b.pw-on{background:#687d53;color:#fff;border-color:#687d53}' +
    '.mapwrap.pw-picking,.mapwrap.pw-picking *{cursor:crosshair!important}' +
    '.stack>.pw-gl{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:140}.stack>.pw-gl[hidden]{display:none}' +
    '.mk .pw-gm{display:block;width:34px;height:34px;pointer-events:none}.mk .pw-gm svg{display:block;width:100%;height:100%;overflow:visible}' +
    '#pw-gps{position:fixed;z-index:2147482100;display:flex;flex-direction:column;gap:6px;min-width:250px;max-width:calc(100vw - 24px);padding:10px 12px;border-radius:10px;background:#fff;color:#1d2a33;box-shadow:0 6px 24px rgba(0,0,0,.35);font:13px/1.35 "Open Sans",Arial,sans-serif}' +
    '#pw-gps[hidden]{display:none!important}#pw-gps .t{display:flex;align-items:center;gap:6px;font-weight:700;font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:#687d53}' +
    '#pw-gps .t button{margin-left:auto;border:0;background:none;font-size:16px;line-height:1;cursor:pointer;color:#555;padding:0 2px}' +
    '#pw-gps .c{display:flex;align-items:center;gap:8px}#pw-gps code{font:600 15px/1.3 "Roboto Mono",Consolas,monospace;user-select:all}' +
    '#pw-gps .cp{margin-left:auto;padding:5px 12px;border-radius:6px;border:0;background:#687d53;color:#fff;font:700 12px/1.2 "Open Sans",Arial,sans-serif;cursor:pointer}' +
    '#pw-gps small{color:#5d6670}' +
    '';
  document.head.appendChild(css);

  // ---- the card
  var card = document.createElement('div'); card.id = 'pw-gps'; card.hidden = true; card.setAttribute('role', 'dialog'); card.setAttribute('aria-label', 'GPS point');
  card.innerHTML = '<div class="t">' + PIN + '<span>GPS Point</span><button type="button" aria-label="Close">&#10005;</button></div>' +
    '<div class="c"><code></code><button type="button" class="cp">Copy</button></div><small></small>';
  document.body.appendChild(card);
  var code = card.querySelector('code'), cp = card.querySelector('.cp'), sm = card.querySelector('small'), onClose = null;
  var HINT = 'Latitude, longitude (WGS 84). Paste into onX, Gaia GPS, or Google Maps.';
  function place(box) {
    var r = box.getBoundingClientRect(), w = card.offsetWidth || 280;
    card.style.left = Math.max(12, Math.min(window.innerWidth - w - 12, r.left + (r.width - w) / 2)) + 'px';
    card.style.top = 'auto'; card.style.bottom = Math.max(12, window.innerHeight - r.bottom + 14) + 'px';
  }
  function show(lat, lon, box, extra) {
    code.textContent = lat.toFixed(6) + ', ' + lon.toFixed(6);
    cp.textContent = 'Copy'; sm.textContent = HINT + (extra ? ' ' + extra : '');
    card.hidden = false; place(box);
  }
  function hide() { card.hidden = true; if (onClose) onClose(); }
  card.querySelector('.t button').addEventListener('click', hide);
  function copied(ok) { cp.textContent = ok ? 'Copied' : 'Select and copy'; }
  cp.addEventListener('click', function () {
    var s = code.textContent;
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(s).then(function () { copied(true); }, fallback);
    else fallback();
    function fallback() {
      var ta = document.createElement('textarea'); ta.value = s; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;left:-9999px;top:0';
      document.body.appendChild(ta); ta.select(); var ok = false; try { ok = document.execCommand('copy'); } catch (e) {} ta.remove(); copied(ok);
    }
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !card.hidden) hide(); });

  window.__pwPick = { on2d: false, on3d: false };
  // the card closes when its map is no longer on screen (another tab or card)
  setInterval(function () {
    if (card.hidden) return;
    var m = onClose === off3dRef() ? o3 : wrap, r = m && m.getBoundingClientRect();
    if (!r || !r.width || !r.height || (m.offsetParent === null && getComputedStyle(m).position !== 'fixed')) hide();
  }, 400);
  function off3dRef() { return window.__pwOff3d; }

  // ---- 2D map and thermal map
  if (stack && tools && wrap) {
    var layer = document.createElement('div'); layer.className = 'pw-gl'; layer.hidden = true;
    var mark = document.createElement('div'); mark.className = 'mk'; mark.innerHTML = '<span class="pw-gm">' + XH + '</span>'; layer.appendChild(mark); stack.appendChild(layer);
    var btn = document.createElement('button'); btn.type = 'button'; btn.className = 'ah-tool pw-gps-b'; btn.title = 'Tap the map for its GPS coordinates';
    btn.innerHTML = PIN + '<span>GPS Point</span>';
    var clr = document.getElementById('msrClear'); tools.insertBefore(btn, clr || null);
    function set2d(on) {
      window.__pwPick.on2d = on; btn.classList.toggle('pw-on', on); btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      wrap.classList.toggle('pw-picking', on);
      if (!on) { layer.hidden = true; if (!card.hidden && onClose === off2d) { card.hidden = true; } }
    }
    function off2d() { layer.hidden = true; }
    btn.addEventListener('click', function () {
      var on = !window.__pwPick.on2d;
      // one tool at a time: turn off Distance or Area first
      if (on) Array.prototype.forEach.call(tools.querySelectorAll('#msrLine,#msrArea'), function (b) { if (b.classList.contains('on') || b.classList.contains('active') || b.getAttribute('aria-pressed') === 'true') b.click(); });
      set2d(on);
    });
    Array.prototype.forEach.call(tools.querySelectorAll('#msrLine,#msrArea'), function (b) { b.addEventListener('click', function () { if (window.__pwPick.on2d) set2d(false); }); });
    var dn = null;
    wrap.addEventListener('pointerdown', function (e) { var t = e.target.closest ? e.target : null;
      dn = window.__pwPick.on2d && t && !t.closest('.ah-tools,.qv-tools,a,input,#pw-gps') && !(t.closest('button') && !t.closest('.mk')) ? { x: e.clientX, y: e.clientY } : null; }, true);
    wrap.addEventListener('pointerup', function (e) {
      if (!dn) return; var d = dn; dn = null;
      if (Math.abs(e.clientX - d.x) + Math.abs(e.clientY - d.y) > 6) return;
      var r = stack.getBoundingClientRect(); if (!r.width || !r.height) return;
      var fx = (e.clientX - r.left) / r.width, fy = (e.clientY - r.top) / r.height;
      if (fx < 0 || fx > 1 || fy < 0 || fy > 1) return;
      var ll = lonlat(fx, fy);
      mark.style.left = (fx * 100) + '%'; mark.style.top = (fy * 100) + '%'; layer.hidden = false;
      onClose = off2d; show(ll[1], ll[0], wrap);
    }, true);
    // in GPS mode a tap picks a point instead of opening a marker
    wrap.addEventListener('click', function (e) { if (window.__pwPick.on2d && !(e.target.closest && e.target.closest('.ah-tools,.qv-tools'))) { e.stopPropagation(); e.preventDefault(); } }, true);
    // switching cards (2D, 3D, thermal) closes the card
    Array.prototype.forEach.call(document.querySelectorAll('.mch'), function (b) { b.addEventListener('click', function () { if (!card.hidden) hide(); set2d(false); }); });
  }

  // ---- 3D map
  if (o3) {
    var b3 = null, ent = null, cur = null;
    function set3d(on) {
      window.__pwPick.on3d = on; if (b3) { b3.classList.toggle('on', on); b3.setAttribute('aria-pressed', on ? 'true' : 'false'); }
      if (cur) cur.canvas.style.cursor = on ? 'crosshair' : '';
      if (!on) off3d();
    }
    window.__pwOff3d = off3d;
    function off3d() { if (cur && ent) { cur.v.entities.remove(ent); ent = null; cur.v.scene.requestRender(); } if (!card.hidden && onClose === off3d) card.hidden = true; }
    function build(w, v) {
      if (!v || v.__pwGps) return; v.__pwGps = true;
      var C = w.Cesium, scene = v.scene; cur = { v: v, canvas: scene.canvas };
      // the button joins the 3D viewer's own Measure bar, after Area
      var d = w.document, bar = d.getElementById('mtools'), old = d.getElementById('mGps'); if (old) old.remove();
      if (!d.getElementById('pw3-gps-css')) { var st = d.createElement('style'); st.id = 'pw3-gps-css'; st.textContent = '#mGps svg{fill:currentColor;stroke:none}'; d.head.appendChild(st); }
      b3 = d.createElement('button'); b3.className = 'tb'; b3.id = 'mGps'; b3.type = 'button'; b3.title = 'Tap the model for its GPS coordinates';
      b3.innerHTML = PIN.replace('width="14" height="14" ', '') + 'GPS Point';
      if (bar) bar.insertBefore(b3, d.getElementById('mUndo') || null);
      else { b3.style.cssText = 'position:absolute;top:10px;right:60px;z-index:5'; d.body.appendChild(b3); }
      b3.addEventListener('click', function () {
        var on = !window.__pwPick.on3d;
        if (on) ['mLine', 'mArea'].forEach(function (id) { var m = d.getElementById(id); if (m && (m.classList.contains('on') || m.classList.contains('active') || m.getAttribute('aria-pressed') === 'true')) m.click(); });
        set3d(on);
      });
      ['mLine', 'mArea'].forEach(function (id) { var m = d.getElementById(id); if (m) m.addEventListener('click', function () { if (window.__pwPick.on3d) set3d(false); }); });
      var hd = new C.ScreenSpaceEventHandler(scene.canvas);
      hd.setInputAction(function (ev) {
        if (!window.__pwPick.on3d) return;
        var p = null;
        if (scene.pickPositionSupported) { try { p = scene.pickPosition(ev.position); } catch (x) {} }
        if (!p) { var ray = v.camera.getPickRay(ev.position); p = ray && scene.globe.pick(ray, scene); }
        if (!p) return;
        var c = C.Cartographic.fromCartesian(p); if (!c) return;
        var lat = C.Math.toDegrees(c.latitude), lon = C.Math.toDegrees(c.longitude);
        if (ent) v.entities.remove(ent);
        ent = v.entities.add({ position: p, billboard: { image: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(XH.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="68" height="68" ')), width: 34, height: 34, disableDepthTestDistance: Number.POSITIVE_INFINITY } });
        setTimeout(function () { try { v.selectedEntity = undefined; } catch (x) {} }, 0);
        scene.requestRender(); onClose = off3d; show(lat, lon, o3);
      }, C.ScreenSpaceEventType.LEFT_CLICK);
    }
    function hook() {
      var f = o3.querySelector('iframe'); if (!f) return;
      var w; try { w = f.contentWindow; if (!w || !w.document) return; } catch (e) { return; }
      if (w.__nvViewer) build(w, w.__nvViewer);
      else if (!w.__pwGpsWait) { w.__pwGpsWait = true; w.addEventListener('nv-viewer', function () { setTimeout(function () { build(w, w.__nvViewer); }, 0); }); }
    }
    var n = 0, iv = setInterval(function () { hook(); if (++n > 240) clearInterval(iv); }, 500);
    new MutationObserver(function () { setTimeout(hook, 50); }).observe(o3, { childList: true, subtree: true });
  }
})();
