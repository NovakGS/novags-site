/* Peaceful Waters listing (Gregg, Dec 15): the Photographs card opens a photo gallery of the full-resolution
   aerial photos, in two groups: with the parcel boundary and without it. The photos and gallery.json sit
   next to the page in gallery/ (uploaded from Final Media on Gregg's PC). Nothing changes until gallery.json exists.
   The full-size viewer has a Parcel / Clean switch between the same-numbered pair, and shows a small north arrow
   when gallery/positions.json gives the camera direction for that photo (read from the drone's flight data).
   The viewer is shared: the map's photo pins open it through window.__pwPhotos. */
(function () {
  'use strict';
  var q = new URLSearchParams(location.search);
  var MAN = q.get('galtest') === '1' ? '/listing-fixes/gallery-test.json' : 'gallery/gallery.json';
  var POS = q.get('ptest') === '1' ? '/listing-fixes/positions-test.json' : 'gallery/positions.json';
  var om = document.getElementById('ov-media'), card = document.querySelector('.mcard[data-m="photos"]');
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function mb(b) { return b ? (b / 1048576).toFixed(1) + ' MB' : ''; }
  function num(f) { var m = String(f).split('/').pop().match(/(\d+)(?!.*\d)/); return m ? +m[1] : null; }
  function getJson(u) { return fetch(u, { cache: 'no-store' }).then(function (r) { if (!r.ok) throw 0; return r.json(); }); }

  Promise.all([getJson(MAN), getJson(POS).catch(function () { return null; })]).then(function (res) {
    var G = res[0], PJ = res[1];
    var base = new URL(MAN, location.href).href, all = [], pairs = {}, nums = [];
    (G.groups || []).forEach(function (g) {
      var ver = /clean|without/i.test(g.id + ' ' + g.title) ? 'clean' : 'parceled';
      (g.items || []).forEach(function (it) {
        it.full = new URL(it.f, base).href; it.thumb = new URL(it.t || it.f, base).href; it.group = g.title; it.ver = ver; it.n = num(it.f); all.push(it);
        if (it.n != null) { if (!pairs[it.n]) { pairs[it.n] = {}; nums.push(it.n); } pairs[it.n][ver] = it; }
      });
    });
    if (!all.length) return;
    nums.sort(function (a, b) { return a - b; });
    var pos = {};
    if (PJ && PJ.photos) PJ.photos.forEach(function (p) { var n = num(p.f); if (n == null || p.lat == null) return; if (!pos[n] || (pos[n].yaw == null && p.yaw != null)) pos[n] = p; });
    function yawOf(n) { var p = pos[n]; return p && p.yaw != null && isFinite(p.yaw) ? +p.yaw : null; }

    var css = document.createElement('style');
    css.textContent =
      '.pw-cnt{font-style:normal;font-size:10px;font-weight:700;letter-spacing:.06em;color:#fff;background:#687d53;border-radius:3px;padding:2px 6px;white-space:nowrap}' +
      '.pw-gal h3{display:flex;align-items:baseline;gap:8px;margin:22px 0 10px;font-size:14px;font-weight:800;text-transform:uppercase;letter-spacing:.04em;color:#1a1a1a}' +
      '.pw-gal h3 span{font-size:12px;font-weight:600;color:#777;text-transform:none;letter-spacing:0}' +
      '.pw-gal .mgrid{grid-template-columns:repeat(auto-fill,minmax(240px,1fr))}' +
      '.pw-gal .mg{aspect-ratio:16/9;position:relative}.pw-gal .mg img{width:100%;height:100%;object-fit:cover;display:block}' +
      '.pw-na{position:absolute;left:8px;bottom:8px;width:38px;height:38px;border-radius:999px;background:rgba(10,13,18,.62);border:1px solid rgba(255,255,255,.55);pointer-events:none;box-shadow:0 1px 4px rgba(0,0,0,.35)}' +
      '.pw-na svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}' +
      '.pw-gal .pw-na{width:30px;height:30px;left:6px;bottom:6px}' +
      '.pw-lb{position:fixed;inset:0;z-index:2147483000;background:rgba(10,13,18,.94);display:flex;flex-direction:column;color:#fff;font-family:\'Open Sans\',Arial,sans-serif}' +
      '.pw-lb[hidden]{display:none}' +
      '.pw-lbt{display:flex;align-items:center;gap:12px;padding:10px 14px;font-size:13px}' +
      '.pw-lbt b{font-weight:700}.pw-lbt .sp{flex:1}' +
      '.pw-lbt a,.pw-lbt button{color:#fff;background:rgba(255,255,255,.12);border:1px solid rgba(255,255,255,.3);border-radius:4px;padding:7px 12px;font:600 12.5px \'Open Sans\',Arial,sans-serif;text-decoration:none;cursor:pointer}' +
      '.pw-lbt a:hover,.pw-lbt button:hover{background:rgba(255,255,255,.22)}' +
      '.pw-sw{display:inline-flex;border:1px solid rgba(255,255,255,.35);border-radius:5px;overflow:hidden}' +
      '.pw-lbt .pw-sw button{border:0;border-radius:0;background:transparent;padding:7px 12px}' +
      '.pw-lbt .pw-sw button[aria-pressed="true"]{background:#687d53}' +
      '.pw-lbt .pw-sw button[disabled]{opacity:.4;cursor:default}' +
      '.pw-lbs{position:relative;flex:1;min-height:0;display:flex;align-items:center;justify-content:center;padding:0 56px 14px}' +
      '.pw-fr{position:relative;display:inline-block;line-height:0}' +
      '.pw-fr img{display:block;max-width:calc(100vw - 112px);max-height:calc(100vh - 76px);object-fit:contain}' +
      '.pw-fr .pw-na{width:52px;height:52px;left:12px;bottom:12px}' +
      '.pw-lbn{position:absolute;top:50%;transform:translateY(-50%);width:42px;height:64px;border:0;border-radius:4px;background:rgba(255,255,255,.12);color:#fff;font-size:28px;cursor:pointer}' +
      '.pw-lbn:hover{background:rgba(255,255,255,.25)}.pw-lbp{left:8px}.pw-lbx{right:8px}' +
      '.pw-lbl{position:absolute;left:50%;bottom:22px;transform:translateX(-50%);font-size:12px;line-height:1.4;background:rgba(0,0,0,.55);padding:4px 10px;border-radius:4px}' +
      '@media (max-width:640px){.pw-lbs{padding:0 6px 10px}.pw-fr img{max-width:calc(100vw - 12px);max-height:calc(100vh - 120px)}.pw-lbn{width:34px;height:52px}.pw-lbt{flex-wrap:wrap}.pw-fr .pw-na{width:40px;height:40px;left:8px;bottom:8px}}';
    document.head.appendChild(css);

    // the north arrow: the photo's top points the way the camera faced, so north sits that many degrees to the left
    function arrow(n) {
      var y = yawOf(n); if (y == null) return '';
      return '<span class="pw-na" title="North"><svg viewBox="-20 -20 40 40" aria-label="North arrow"><g transform="rotate(' + (-y).toFixed(1) + ')">' +
        '<path d="M0,-11 L5,4 L0,1 L-5,4 Z" fill="#fff"/><path d="M0,11 L5,4 L0,1 L-5,4 Z" fill="rgba(255,255,255,.35)"/>' +
        '<text x="0" y="-13" text-anchor="middle" dominant-baseline="middle" font-family="Open Sans,Arial,sans-serif" font-size="8" font-weight="800" fill="#fff" transform="rotate(' + y.toFixed(1) + ' 0 -13)">N</text></g></svg></span>';
    }

    // ---- the shared full-size viewer
    var lb = document.createElement('div'); lb.className = 'pw-lb'; lb.hidden = true; lb.setAttribute('role', 'dialog'); lb.setAttribute('aria-label', 'Photo');
    lb.innerHTML = '<div class="pw-lbt"><b class="pw-lbc"></b><span class="pw-sw" role="group" aria-label="Photo version"><button type="button" data-v="parceled">Parcel</button><button type="button" data-v="clean">Clean</button></span>' +
      '<span class="sp"></span><a class="pw-lbd" href="#" download>Download Full Resolution</a><button type="button" class="pw-lbc2">Close</button></div>' +
      '<div class="pw-lbs"><span class="pw-fr"><img alt=""><span class="pw-nah"></span></span><button type="button" class="pw-lbn pw-lbp" aria-label="Previous photo">&lsaquo;</button><button type="button" class="pw-lbn pw-lbx" aria-label="Next photo">&rsaquo;</button><span class="pw-lbl" hidden>Loading full resolution&hellip;</span></div>';
    document.body.appendChild(lb);
    var li = lb.querySelector('img'), ld = lb.querySelector('.pw-lbl'), nah = lb.querySelector('.pw-nah'), cur = 0, ver = 'parceled', tok = 0;
    function show(i, v) {
      cur = (i + nums.length) % nums.length; if (v) ver = v;
      var n = nums[cur], pr = pairs[n], it = pr[ver] || pr.parceled || pr.clean, t = ++tok; ver = it.ver;
      lb.querySelector('.pw-lbc').textContent = 'Photo ' + n + ' of ' + nums.length;
      lb.querySelectorAll('.pw-sw button').forEach(function (b) { var k = b.getAttribute('data-v'); b.setAttribute('aria-pressed', k === ver ? 'true' : 'false'); b.disabled = !pr[k]; });
      var d = lb.querySelector('.pw-lbd'); d.href = it.full; d.setAttribute('download', it.f.split('/').pop()); d.textContent = 'Download Full Resolution' + (it.b ? ' (' + mb(it.b) + ')' : '');
      nah.innerHTML = arrow(n);
      li.src = it.thumb; li.alt = it.alt || it.group; ld.hidden = false;
      var im = new Image(); im.onload = function () { if (t === tok) { li.src = it.full; ld.hidden = true; } }; im.onerror = function () { if (t === tok) ld.hidden = true; }; im.src = it.full;
      lb.hidden = false;
    }
    lb.querySelectorAll('.pw-sw button').forEach(function (b) { b.addEventListener('click', function () { show(cur, b.getAttribute('data-v')); }); });
    lb.querySelector('.pw-lbp').addEventListener('click', function () { show(cur - 1); });
    lb.querySelector('.pw-lbx').addEventListener('click', function () { show(cur + 1); });
    lb.querySelector('.pw-lbc2').addEventListener('click', function () { lb.hidden = true; });
    lb.querySelector('.pw-lbs').addEventListener('click', function (e) { if (e.target === this) lb.hidden = true; });
    document.addEventListener('keydown', function (e) { if (lb.hidden) return; if (e.key === 'Escape') lb.hidden = true; else if (e.key === 'ArrowLeft') show(cur - 1); else if (e.key === 'ArrowRight') show(cur + 1); });
    var sx = null; li.addEventListener('touchstart', function (e) { sx = e.touches[0].clientX; }, { passive: true });
    li.addEventListener('touchend', function (e) { if (sx === null) return; var dx = e.changedTouches[0].clientX - sx; sx = null; if (Math.abs(dx) > 40) show(dx < 0 ? cur + 1 : cur - 1); });

    // the flight paths that became listing videos, numbered as the listing videos are (Gregg, Dec 15:
    // the three short night-flight clips came off the maps), then the December 15 flights (Gregg, Dec 15: "all the JPGs
    // and MP4's ... on the 3D map and ortho map with flight routes"), in the order they were flown, as Video 6 onward.
    // Each December 15 path is cut to its own trimmed clip (videos/<name>_trim.mp4), which has no parcel-line version.
    function listed(ts) {
      var VID = { POI_orb_rt_rivers: 1, linear_45dwn_deerstand: 2, POI_orb_left_deer_stand: 3, POI_orb_left_deerstand_treetops: 4, linear_low_pond_to_high_trees: 5 };
      var mls = ts.filter(function (t) { return VID[t.video]; }).map(function (t) { t.vnum = VID[t.video]; return t; })
        .sort(function (a, b) { return a.vnum - b.vnum; });
      var dec = ts.filter(function (t) { return !VID[t.video] && t.clip && /^videos\/[^/]+\.mp4$/i.test(t.clip); })
        .sort(function (a, b) { return a.video < b.video ? -1 : a.video > b.video ? 1 : 0; });
      dec.forEach(function (t, i) { t.vnum = 6 + i; t.src = '/listings/UCHP/peaceful-waters/' + t.clip; });
      return mls.concat(dec);
    }
    window.__pwPhotos = {
      nums: nums.slice(), positions: pos, tracks: listed((PJ && PJ.tracks) || []), yaw: yawOf,
      thumb: function (n) { var pr = pairs[n]; return pr ? (pr.parceled || pr.clean).thumb : null; },
      pair: function (n) { var pr = pairs[n]; if (!pr) return null; function o(it) { return it ? { thumb: it.thumb, full: it.full } : null; } return { parceled: o(pr.parceled), clean: o(pr.clean) }; },
      open: function (n, v) { var i = nums.indexOf(+n); if (i >= 0) show(i, v); }
    };
    try { document.dispatchEvent(new CustomEvent('pw-photos-ready')); } catch (e) { }

    // ---- the gallery in the media pane (only on pages with the Photographs card)
    if (!om || !card) return;
    var ovi = om.querySelector('.ovi'); if (!ovi) return;
    var soon = card.querySelector('.soon'); if (soon) { soon.className = 'pw-cnt'; soon.textContent = all.length + ' Photos'; }
    var sub = card.querySelector('.mc-s'); if (sub) sub.textContent = 'Full-resolution aerial photos by Novak Geospatial Solutions™, with and without the parcel boundary.';

    var html = '<div class="pw-gal"><p class="kick">Photos</p><h2>Aerial Photographs</h2><p class="body">Tap a photo to see it full size. Each one can be downloaded at full resolution.' +
      (Object.keys(pos).some(function (k) { return yawOf(+k) != null; }) ? ' The small arrow in the corner points north.' : '') + '</p>';
    (G.groups || []).forEach(function (g) {
      if (!g.items || !g.items.length) return;
      html += '<h3>' + esc(g.title) + ' <span>' + g.items.length + ' photos</span></h3><div class="mgrid">';
      g.items.forEach(function (it) {
        html += '<button type="button" class="mg pw-mg" data-n="' + it.n + '" data-v="' + it.ver + '"><img src="' + esc(it.thumb) + '" alt="' + esc(it.alt || g.title) + '" loading="lazy" decoding="async">' + arrow(it.n) + '</button>';
      });
      html += '</div>';
    });
    html += '</div>';

    // ---- the Videos card (Gregg, Dec 15: "videos should be here"): the five listing videos, with and without the parcel line
    var VIDS = [
      { n: 1, t: 'River Orbit', d: '0:30' },
      { n: 2, t: 'Deer Stand Approach', d: '0:21' },
      { n: 3, t: 'Deer Stand Orbit', d: '0:34' },
      { n: 4, t: 'Deer Stand and Treetops Orbit', d: '0:46' },
      { n: 5, t: 'Pond to the High Timber', d: '0:42' }
    ];
    var vcard = document.querySelector('.mcard[data-m="videos"]');
    if (vcard) {
      var vs = vcard.querySelector('.soon'); if (vs) { vs.className = 'pw-cnt'; vs.textContent = (VIDS.length + listed((PJ && PJ.tracks) || []).filter(function (t) { return t.src; }).length) + ' Videos'; }
    }
    var vlist = null;
    function vfiles() {
      return vlist || (vlist = fetch('/listings/UCHP/peaceful-waters/videos.json', { cache: 'no-store' })
        .then(function (r) { return r.ok ? r.json() : { videos: [] }; }).catch(function () { return { videos: [] }; }));
    }
    var vver = 'parceled';
    function videoPane() {
      if (!document.getElementById('pw-vcss')) {
        var c = document.createElement('style'); c.id = 'pw-vcss';
        c.textContent = '.pw-vids .vsw{display:inline-flex;border-radius:6px;overflow:hidden;border:1px solid rgba(0,0,0,.25);margin:4px 0 14px}' +
          '.pw-vids .vsw button{border:0;background:transparent;font:600 12px/1 \'Open Sans\',Arial,sans-serif;padding:7px 12px;cursor:pointer;color:inherit}' +
          '.pw-vids .vsw button[aria-pressed="true"]{background:#687d53;color:#fff}' +
          '.pw-vids .vl{display:grid;grid-template-columns:repeat(auto-fill,minmax(320px,1fr));gap:16px}' +
          '.pw-vids figure{margin:0}.pw-vids video{display:block;width:100%;aspect-ratio:16/9;background:#000;border-radius:8px}' +
          '.pw-vids .vh{margin:22px 0 10px}.pw-vids .vh span{font-weight:400;opacity:.7;margin-left:6px;font-size:.8em}' +
          '.pw-vids figcaption{font:700 13.5px/1.35 \'Open Sans\',Arial,sans-serif;margin-top:6px}.pw-vids figcaption span{font-weight:400;opacity:.7;margin-left:6px}';
        document.head.appendChild(c);
      }
      var h = '<div class="pw-vids"><p class="kick">Videos</p><h2>Aerial Videos</h2><p class="body">Drone video of the river, the oxbows, and the timber by Novak Geospatial Solutions\u2122, shot in 4K. Tap play to watch, or use the full-screen button.</p>' +
        '<div class="vsw"><button type="button" data-vv="parceled">With Parcel Line</button><button type="button" data-vv="clean">Clean</button></div><div class="vl">';
      VIDS.forEach(function (v) { h += '<figure><video controls playsinline preload="metadata" data-n="' + v.n + '"></video><figcaption>' + esc(v.t) + '<span>' + v.d + '</span></figcaption></figure>'; });
      h += '</div>';
      var DEC = listed((PJ && PJ.tracks) || []).filter(function (t) { return t.src; });
      if (DEC.length) {
        h += '<h3 class="vh">December 15 Flights <span>' + DEC.length + ' videos, without the parcel line</span></h3><div class="vl">';
        DEC.forEach(function (t) { h += '<figure><video controls playsinline preload="none" data-src="' + esc(t.src) + '#t=0.5"></video><figcaption>Video ' + t.vnum + '<span>' + dur(t.seconds) + '</span></figcaption></figure>'; });
        h += '</div>';
      }
      h += '</div>';
      ovi.innerHTML = h;
      var box = ovi.querySelector('.pw-vids');
      function setv(ver) {
        vver = ver;
        box.querySelectorAll('[data-vv]').forEach(function (x) { x.setAttribute('aria-pressed', x.getAttribute('data-vv') === ver ? 'true' : 'false'); });
        vfiles().then(function (J) {
          var g = ver === 'clean' ? 'videos' : 'videos-parcel';
          box.querySelectorAll('video[data-n]').forEach(function (el) {
            var re = new RegExp('_0*' + el.getAttribute('data-n') + '\\.mp4$', 'i');
            var hit = (J.videos || []).filter(function (x) { return x.g === g && re.test(x.name); })[0];
            if (!hit) return;
            var src = '/listings/UCHP/peaceful-waters/mls-video/' + g + '/' + encodeURIComponent(hit.name) + '#t=0.5';
            if (el.getAttribute('src') !== src) { var at = el.currentTime || 0, play = !el.paused; el.src = src; if (at > 0.6) el.addEventListener('loadedmetadata', function f() { el.removeEventListener('loadedmetadata', f); el.currentTime = at; if (play) el.play(); }); }
          });
        });
      }
      box.querySelectorAll('[data-vv]').forEach(function (x) { x.addEventListener('click', function () { setv(x.getAttribute('data-vv')); }); });
      // one video plays at a time
      box.addEventListener('play', function (e) { box.querySelectorAll('video').forEach(function (o) { if (o !== e.target) o.pause(); }); }, true);
      setv(vver);
      // the December 15 clips are large, so each one loads only once it scrolls into view
      var lazy = box.querySelectorAll('video[data-src]');
      function load(el) { if (!el.getAttribute('src')) { el.preload = 'metadata'; el.src = el.getAttribute('data-src'); } }
      if ('IntersectionObserver' in window) {
        var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { load(e.target); io.unobserve(e.target); } }); }, { root: om, rootMargin: '200px' });
        lazy.forEach(function (el) { io.observe(el); });
      } else lazy.forEach(load);
    }
    function dur(s) { s = Math.round(+s || 0); return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2); }
    // stop the videos when the media pane is closed
    new MutationObserver(function () { if (om.hidden || om.offsetParent === null) ovi.querySelectorAll('video').forEach(function (o) { o.pause(); }); })
      .observe(om, { attributes: true, attributeFilter: ['hidden', 'class', 'style'] });

    // the page opens the media pane for every media card: photos get the gallery, the others keep Coming Soon
    document.querySelectorAll('.mcard[data-m]').forEach(function (b) {
      b.addEventListener('click', function () {
        if (b.getAttribute('data-m') === 'photos') {
          ovi.innerHTML = html;
          ovi.querySelectorAll('.pw-mg').forEach(function (m) { m.addEventListener('click', function () { var i = nums.indexOf(+m.getAttribute('data-n')); if (i >= 0) show(i, m.getAttribute('data-v')); }); });
        } else if (b.getAttribute('data-m') === 'videos') {
          videoPane();
        } else {
          var t = b.querySelector('.mc-t'), name = t ? t.firstChild.nodeValue.trim() : 'Video';
          ovi.innerHTML = '<p class="kick">Coming Soon</p><h2>' + esc(name) + '</h2><p class="body">The ' + esc(name.toLowerCase()) + ' of Peaceful Waters will be here once it&rsquo;s edited. The aerial photographs are ready now.</p>';
        }
        om.scrollTop = 0;
      });
    });
    if (location.hash === '#photos') {
      var pane = card.closest('[id^="pane-"]'), want = pane ? pane.id.replace('pane-', '') : 'prop';
      Array.prototype.some.call(document.querySelectorAll('.st'), function (t) { for (var k in t.dataset) if (t.dataset[k] === want) { t.click(); return true; } return false; });
      card.click();
    }
  }).catch(function () { /* no gallery yet: the page stays as it is */ });
})();
