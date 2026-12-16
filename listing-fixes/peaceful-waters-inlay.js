/* Peaceful Waters listing (Gregg, Dec 15): "clicking V7 start should play the video at the bottom left in an inlay,
   with the option to expand to full screen", "same with all videos", "and pictures".
   A tap on a video's start, end or hover label (or its path on the 3D map) plays that listing video in a small player
   at the bottom left of the map; a tap on a photo pin shows that photo there. Each has a Parcel / Clean switch,
   a full-screen button and a close button. Used by peaceful-waters-photo-map.js (2D) and -3d-pins.js (3D).
   Gregg, Dec 16: "the silo example has a dot that follows the flight path to correspond to the video as it plays.
   i want that on this map". While a video plays, its spot on the flight path is sent to both maps as a 'pw-vpos'
   event (detail {i, t, lon, lat, alt}, or null when the video stops), and the player shows the drone's height.
   Gregg, Dec 16: "video inlay's should start small like they are, but have an intermediary option to make it twice
   as large without going directly to full screen. full screeen option should remain." A 2x button doubles the player
   (as far as the map and window allow); it opens small every time, and full screen stays as it was. */
(function () {
  'use strict';
  var BASE = '/listings/UCHP/peaceful-waters/';
  // each flight path's video, as the listing video it became (matched by clip length);
  // the three short hover clips from the night thermal flight have no listing video
  var VID = { linear_45dwn_deerstand: 2, linear_low_pond_to_high_trees: 5, POI_orb_left_deer_stand: 3, POI_orb_left_deerstand_treetops: 4, POI_orb_rt_rivers: 1 };
  var list = null;
  function videos() {
    return list || (list = fetch(BASE + 'videos.json', { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : { videos: [] }; })
      .catch(function () { return { videos: [] }; }));
  }

  var css = document.createElement('style');
  css.textContent =
    '#pw-in{position:fixed;z-index:2147482000;width:380px;max-width:calc(100vw - 24px);background:#111820;border-radius:10px;overflow:hidden;' +
    'box-shadow:0 6px 24px rgba(0,0,0,.45),0 0 0 1px rgba(255,255,255,.12);font-family:\'Open Sans\',Arial,sans-serif;color:#fff}' +
    '#pw-in[hidden],#pw-in [hidden]{display:none!important}' +
    '#pw-in .bar{display:flex;align-items:center;gap:6px;padding:6px 6px 6px 10px;background:#1d2a33}' +
    '#pw-in .t{flex:1;min-width:0;color:#fff;font:700 12.5px/1.3 \'Open Sans\',Arial,sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
    '#pw-in .t i{display:inline-block;width:9px;height:9px;border-radius:999px;margin-right:6px;vertical-align:0}' +
    '#pw-in .sw{display:flex;border-radius:6px;overflow:hidden;border:1px solid rgba(255,255,255,.35)}' +
    '#pw-in .sw button{border:0;background:transparent;color:#dfe6ea;font:600 11px/1 \'Open Sans\',Arial,sans-serif;padding:5px 7px;cursor:pointer}' +
    '#pw-in .sw button[aria-pressed="true"]{background:#687d53;color:#fff}#pw-in .sw button:disabled{opacity:.4;cursor:default}' +
    '#pw-in .ic{border:0;background:rgba(255,255,255,.1);color:#fff;width:26px;height:26px;border-radius:6px;cursor:pointer;font:700 14px/26px Arial,sans-serif;padding:0;text-align:center}' +
    '#pw-in .ic:hover,#pw-in .sw button:hover{background:rgba(255,255,255,.22)}#pw-in .sw button[aria-pressed="true"]:hover{background:#687d53}' +
    '#pw-in .bd{position:relative;background:#000;aspect-ratio:16/9}' +
    '#pw-in video,#pw-in img{display:block;width:100%;height:100%;object-fit:contain;background:#000}' +
    '#pw-in img{cursor:zoom-in}' +
    '#pw-in .msg{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:14px;text-align:center;font:600 13px/1.45 \'Open Sans\',Arial,sans-serif;color:#dfe6ea}' +
    '#pw-in .msg[hidden]{display:none}' +
    '#pw-in .ht{flex:none;padding:2px 7px;border-radius:5px;background:#f28c28;color:#fff;font:700 11.5px/1.35 \'Open Sans\',Arial,sans-serif;white-space:nowrap}' +
    '#pw-in .ht[hidden]{display:none}' +
    '#pw-in .ic.sz{width:auto;min-width:26px;padding:0 6px;font:700 12px/26px \'Open Sans\',Arial,sans-serif}' +
    '#pw-in .ic.sz[aria-pressed="true"]{background:#687d53}' +
    // left/right arrows to step through the map's photos without closing the player (Gregg, Dec 16)
    '#pw-in .nv{position:absolute;top:50%;transform:translateY(-50%);z-index:2;width:34px;height:34px;border:0;border-radius:999px;padding:0;cursor:pointer;' +
    'background:rgba(0,0,0,.55);color:#fff;font:700 22px/34px Arial,sans-serif;text-align:center;box-shadow:0 0 0 1px rgba(255,255,255,.35)}' +
    '#pw-in .nv:hover{background:rgba(0,0,0,.8)}#pw-in .nv.pv{left:8px}#pw-in .nv.nx{right:8px}';
  document.head.appendChild(css);

  var box = document.createElement('div'); box.id = 'pw-in'; box.hidden = true;
  box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Video and photo player');
  box.innerHTML = '<div class="bar"><span class="t"></span><span class="ht" hidden title="The drone\'s height above its takeoff spot"></span>' +
    '<span class="sw"><button type="button" data-ver="parceled" aria-pressed="true">Parcel</button><button type="button" data-ver="clean" aria-pressed="false">Clean</button></span>' +
    '<button type="button" class="ic sz" data-act="size" title="Twice as large" aria-label="Twice as large" aria-pressed="false">2&times;</button>' +
    '<button type="button" class="ic" data-act="full" title="Full screen" aria-label="Full screen">&#x26F6;</button>' +
    '<button type="button" class="ic" data-act="close" title="Close" aria-label="Close">&#x2715;</button></div>' +
    '<div class="bd"><video controls playsinline preload="metadata"></video><img alt=""><div class="msg" hidden></div>' +
    '<button type="button" class="nv pv" data-act="prev" title="Previous photo" aria-label="Previous photo" hidden>&#x2039;</button>' +
    '<button type="button" class="nv nx" data-act="next" title="Next photo" aria-label="Next photo" hidden>&#x203A;</button></div>';
  document.body.appendChild(box);
  var tEl = box.querySelector('.t'), vEl = box.querySelector('video'), iEl = box.querySelector('img'), mEl = box.querySelector('.msg');
  var bP = box.querySelector('[data-ver="parceled"]'), bC = box.querySelector('[data-ver="clean"]'), bS = box.querySelector('[data-act="size"]'), big = false;
  var st = null, tok = 0, hEl = box.querySelector('.ht'), nvs = box.querySelectorAll('.nv');
  function navShow(on) { for (var k = 0; k < nvs.length; k++) nvs[k].hidden = !on; }
  // the photos the maps show (those with a position), in number order; the arrows step through them and wrap around
  function mapNums() { var P = window.__pwPhotos; if (!P || !P.nums) return []; return P.nums.filter(function (x) { return P.positions && P.positions[x] && P.positions[x].lat != null; }); }
  function step(d) {
    if (!st || st.kind !== 'photo') return;
    var L = mapNums(); if (!L.length) return;
    var i = L.indexOf(+st.n); i = i < 0 ? 0 : (i + d + L.length) % L.length;
    showPhoto(L[i], st.ver);
  }

  // ---- where the drone is at this moment of the video. The path's points are evenly spaced in time over the
  // flight's recording (every few frames), so the video's time picks a spot between two points.
  function at(t, sec) {
    var p = t && t.path; if (!p || !p.length) return null;
    var dur = t.seconds || (isFinite(vEl.duration) ? vEl.duration : 0); if (!(dur > 0)) return null;
    var f = Math.max(0, Math.min(1, sec / dur)) * (p.length - 1), k = Math.min(p.length - 2, Math.floor(f)), r = f - k;
    if (p.length === 1) return { lon: p[0][0], lat: p[0][1], alt: p[0][2] };
    var a = p[k], b = p[k + 1], alt = (a[2] != null && b[2] != null) ? a[2] + (b[2] - a[2]) * r : (a[2] != null ? a[2] : b[2]);
    return { lon: a[0] + (b[0] - a[0]) * r, lat: a[1] + (b[1] - a[1]) * r, alt: alt };
  }
  var last = null, raf = 0;
  function send(d) {
    if (!d && !last) return; last = d;
    var ev; try { ev = new CustomEvent('pw-vpos', { detail: d }); } catch (e) { ev = document.createEvent('CustomEvent'); ev.initCustomEvent('pw-vpos', false, false, d); }
    window.dispatchEvent(ev);
  }
  function tick() {
    raf = 0;
    if (!st || st.kind !== 'video' || vEl.hidden || !vEl.getAttribute('src')) { hEl.hidden = true; send(null); return; }
    var P = window.__pwPhotos, t = P && P.tracks && P.tracks[st.i], q = at(t, vEl.currentTime || 0);
    if (!q) { hEl.hidden = true; send(null); return; }
    if (q.alt != null && isFinite(q.alt)) { hEl.textContent = '~' + Math.round(q.alt * 3.28084) + ' ft'; hEl.hidden = false; } else hEl.hidden = true;
    send({ i: st.i, t: t, lon: q.lon, lat: q.lat, alt: q.alt });
    if (!vEl.paused && !vEl.ended) raf = requestAnimationFrame(tick);
  }
  function kick() { if (!raf) raf = requestAnimationFrame(tick); }
  ['play', 'playing', 'seeked', 'seeking', 'timeupdate', 'loadedmetadata', 'pause', 'ended'].forEach(function (n) { vEl.addEventListener(n, kick); });

  // sit at the bottom left of whichever map is showing, above the 3D map's credit line
  function mapEl() {
    var o3 = document.getElementById('ov-3d');
    if (o3 && o3.offsetParent !== null && o3.getBoundingClientRect().width > 50) return { el: o3, lift: 34 };
    var ws = document.querySelectorAll('.mapwrap');
    for (var i = 0; i < ws.length; i++) if (ws[i].offsetParent !== null && ws[i].getBoundingClientRect().width > 50) return { el: ws[i], lift: 12 };
    return null;
  }
  function place() {
    if (box.hidden) return;
    var m = mapEl(), vw = window.innerWidth, vh = window.innerHeight;
    var r = m ? m.el.getBoundingClientRect() : { left: 0, bottom: vh, width: vw };
    var w = vw < 640 ? Math.min(340, vw - 24) : Math.min(400, vw - 24);
    // 2x: twice as wide, but kept inside the map's width and the window's height (picture is 16:9 under a ~38 px bar)
    if (big) w = Math.max(w, Math.min(w * 2, (m ? r.width : vw) - 24, (vh - 24 - 38 - (m ? m.lift : 12)) * 16 / 9));
    box.style.width = w + 'px';
    box.style.left = Math.max(12, r.left + 12) + 'px';
    box.style.top = '';
    box.style.bottom = Math.max(12, vh - Math.min(r.bottom, vh) + (m ? m.lift : 12)) + 'px';
  }
  window.addEventListener('resize', place);
  window.addEventListener('scroll', place, true);

  function setVer(v) {
    bP.setAttribute('aria-pressed', v === 'parceled' ? 'true' : 'false');
    bC.setAttribute('aria-pressed', v === 'clean' ? 'true' : 'false');
  }
  function msg(t) { mEl.textContent = t; mEl.hidden = !t; }
  function stopVideo() { try { vEl.pause(); } catch (e) {} vEl.removeAttribute('src'); try { vEl.load(); } catch (e) {} }
  function open() { box.hidden = false; place(); }
  function close() { stopVideo(); box.hidden = true; st = null; hEl.hidden = true; send(null); setBig(false); }
  function setBig(on) {
    big = !!on;
    bS.setAttribute('aria-pressed', big ? 'true' : 'false');
    bS.innerHTML = big ? '1&times;' : '2&times;';
    bS.title = big ? 'Back to the small size' : 'Twice as large';
    bS.setAttribute('aria-label', bS.title);
    place();
  }

  function showVideo(i, ver, at) {
    var P = window.__pwPhotos, t = P && P.tracks && P.tracks[i], my = ++tok;
    var COL = ['#e8711a', '#1f6fd1', '#9b5fd7', '#2ca25f', '#d62728', '#0fa3b1', '#c99a00', '#e754a6', '#8c564b', '#17becf', '#7f7f00', '#393b79'];
    st = { kind: 'video', i: i, ver: ver };
    tEl.innerHTML = '<i style="background:' + COL[i % COL.length] + '"></i>Video ' + (i + 1);
    iEl.hidden = true; vEl.hidden = false; navShow(false); msg(''); setVer(ver); open();
    hEl.hidden = true; kick();
    if (t && t.src) {
      // a December 15 flight: its own trimmed clip, with no parcel-line version
      bP.disabled = true; bC.disabled = false; setVer('clean'); st.ver = 'clean';
      msg('Loading video…');
      vEl.src = t.src;
      vEl.onloadedmetadata = function () { if (my !== tok) return; msg(''); if (at) { try { vEl.currentTime = Math.min(at, vEl.duration || at); } catch (e) {} } };
      vEl.onerror = function () { if (my === tok) msg('This video couldn’t be loaded.'); };
      var p0 = vEl.play(); if (p0 && p0.catch) p0.catch(function () { /* the browser wants a tap on play first */ });
      return;
    }
    var num = t && (t.vnum || VID[t.video]);
    if (!num) {
      stopVideo(); vEl.hidden = true; bP.disabled = bC.disabled = true; kick();
      msg('Video ' + (i + 1) + ' is a few seconds from the night thermal flight, so it isn’t one of the listing videos.');
      return;
    }
    bP.disabled = bC.disabled = false;
    msg('Loading video…');
    videos().then(function (J) {
      if (my !== tok) return;
      var g = ver === 'clean' ? 'videos' : 'videos-parcel', re = new RegExp('_0*' + num + '\\.mp4$', 'i');
      var hit = (J.videos || []).filter(function (x) { return x.g === g && re.test(x.name); })[0];
      if (!hit) { vEl.hidden = true; msg('This video isn’t available right now.'); return; }
      var src = BASE + 'mls-video/' + g + '/' + encodeURIComponent(hit.name);
      vEl.src = src;
      vEl.onloadedmetadata = function () { if (my !== tok) return; msg(''); if (at) { try { vEl.currentTime = Math.min(at, vEl.duration || at); } catch (e) {} } };
      vEl.onerror = function () { if (my === tok) msg('This video couldn’t be loaded.'); };
      var p = vEl.play(); if (p && p.catch) p.catch(function () { /* the browser wants a tap on play first */ });
    });
  }

  function showPhoto(n, ver) {
    var P = window.__pwPhotos, pr = P && P.pair && P.pair(n), my = ++tok;
    if (!pr) { if (P && P.open) P.open(n, ver); return; }
    if (!pr[ver]) ver = pr.parceled ? 'parceled' : 'clean';
    st = { kind: 'photo', n: n, ver: ver };
    stopVideo(); vEl.hidden = true; iEl.hidden = false; msg(''); hEl.hidden = true; send(null);
    tEl.textContent = 'Photo ' + n;
    navShow(mapNums().length > 1);
    bP.disabled = !pr.parceled; bC.disabled = !pr.clean; setVer(ver);
    var it = pr[ver];
    iEl.src = it.thumb; iEl.alt = 'Aerial photo ' + n;
    if (it.full && it.full !== it.thumb) { var im = new Image(); im.onload = function () { if (my === tok) iEl.src = it.full; }; im.src = it.full; }
    open();
  }

  bP.addEventListener('click', function () { flip('parceled'); });
  bC.addEventListener('click', function () { flip('clean'); });
  function flip(v) {
    if (!st || st.ver === v) return;
    if (st.kind === 'video') showVideo(st.i, v, vEl.currentTime || 0);
    else showPhoto(st.n, v);
  }
  function full() {
    if (!st) return;
    if (st.kind === 'photo') { var P = window.__pwPhotos, n = st.n, v = st.ver; close(); if (P && P.open) P.open(n, v); return; }
    var f = vEl.requestFullscreen || vEl.webkitRequestFullscreen || vEl.msRequestFullscreen;
    if (f) { try { var r = f.call(vEl); if (r && r.catch) r.catch(function () {}); } catch (e) {} }
    else if (vEl.webkitEnterFullscreen) { try { vEl.webkitEnterFullscreen(); } catch (e) {} }
  }
  box.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-act]');
    if (b) { var a = b.getAttribute('data-act'); if (a === 'close') close(); else if (a === 'size') setBig(!big); else if (a === 'prev') step(-1); else if (a === 'next') step(1); else full(); }
  });
  iEl.addEventListener('click', full);
  document.addEventListener('keydown', function (e) {
    if (box.hidden || document.fullscreenElement) return;
    if (e.key === 'Escape') close();
    else if (st && st.kind === 'photo' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      var lbo = document.querySelector('.pw-lb'); if (lbo && !lbo.hidden) return;
      var tg = e.target && e.target.tagName; if (tg === 'INPUT' || tg === 'SELECT' || tg === 'TEXTAREA') return;
      e.preventDefault(); step(e.key === 'ArrowLeft' ? -1 : 1);
    }
  });
  // swipe on the photo to step too, on phones
  var sx = null;
  iEl.addEventListener('touchstart', function (e) { sx = e.touches[0].clientX; }, { passive: true });
  iEl.addEventListener('touchend', function (e) { if (sx === null) return; var dx = e.changedTouches[0].clientX - sx; sx = null; if (Math.abs(dx) > 40) { e.preventDefault(); step(dx < 0 ? 1 : -1); } });
  // close the player when the map it belongs to is hidden (another tab or map picked)
  setInterval(function () { if (!box.hidden && !mapEl()) close(); else place(); }, 700);

  window.__pwInlay = {
    video: function (i, ver) { showVideo(+i, ver || 'parceled', 0); },
    photo: function (n, ver) { showPhoto(+n, ver || 'parceled'); },
    close: close,
    at: at
  };
})();
