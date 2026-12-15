/* Peaceful Waters listing (Gregg, Dec 15): the Photographs card opens a photo gallery of the full-resolution
   aerial photos, in two groups: with the parcel boundary and without it. The photos and gallery.json sit
   next to the page in gallery/ (uploaded from Final Media on Gregg's PC). Nothing changes until gallery.json exists. */
(function () {
  'use strict';
  var q = new URLSearchParams(location.search);
  var MAN = q.get('galtest') === '1' ? '/listing-fixes/gallery-test.json' : 'gallery/gallery.json';
  var om = document.getElementById('ov-media'), card = document.querySelector('.mcard[data-m="photos"]');
  if (!om || !card) return;
  var ovi = om.querySelector('.ovi'); if (!ovi) return;
  var SOON = ovi.innerHTML;
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function mb(b) { return b ? (b / 1048576).toFixed(1) + ' MB' : ''; }

  fetch(MAN, { cache: 'no-store' }).then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (G) {
    var base = new URL(MAN, location.href).href, all = [];
    (G.groups || []).forEach(function (g) { (g.items || []).forEach(function (it) { it.full = new URL(it.f, base).href; it.thumb = new URL(it.t || it.f, base).href; it.group = g.title; all.push(it); }); });
    if (!all.length) return;

    var css = document.createElement('style');
    css.textContent =
      '.pw-cnt{font-style:normal;font-size:10px;font-weight:700;letter-spacing:.06em;color:#fff;background:#687d53;border-radius:3px;padding:2px 6px;white-space:nowrap}' +
      '.pw-gal h3{display:flex;align-items:baseline;gap:8px;margin:22px 0 10px;font-size:14px;font-weight:800;text-transform:uppercase;letter-spacing:.04em;color:#1a1a1a}' +
      '.pw-gal h3 span{font-size:12px;font-weight:600;color:#777;text-transform:none;letter-spacing:0}' +
      '.pw-gal .mgrid{grid-template-columns:repeat(auto-fill,minmax(240px,1fr))}' +
      '.pw-gal .mg{aspect-ratio:16/9}.pw-gal .mg img{width:100%;height:100%;object-fit:cover;display:block}' +
      '.pw-lb{position:fixed;inset:0;z-index:120;background:rgba(10,13,18,.94);display:flex;flex-direction:column;color:#fff;font-family:\'Open Sans\',Arial,sans-serif}' +
      '.pw-lb[hidden]{display:none}' +
      '.pw-lbt{display:flex;align-items:center;gap:12px;padding:10px 14px;font-size:13px}' +
      '.pw-lbt b{font-weight:700}.pw-lbt .sp{flex:1}' +
      '.pw-lbt a,.pw-lbt button{color:#fff;background:rgba(255,255,255,.12);border:1px solid rgba(255,255,255,.3);border-radius:4px;padding:7px 12px;font:600 12.5px \'Open Sans\',Arial,sans-serif;text-decoration:none;cursor:pointer}' +
      '.pw-lbt a:hover,.pw-lbt button:hover{background:rgba(255,255,255,.22)}' +
      '.pw-lbs{position:relative;flex:1;min-height:0;display:flex;align-items:center;justify-content:center;padding:0 56px 14px}' +
      '.pw-lbs img{max-width:100%;max-height:100%;object-fit:contain}' +
      '.pw-lbn{position:absolute;top:50%;transform:translateY(-50%);width:42px;height:64px;border:0;border-radius:4px;background:rgba(255,255,255,.12);color:#fff;font-size:28px;cursor:pointer}' +
      '.pw-lbn:hover{background:rgba(255,255,255,.25)}.pw-lbp{left:8px}.pw-lbx{right:8px}' +
      '.pw-lbl{position:absolute;left:50%;bottom:22px;transform:translateX(-50%);font-size:12px;background:rgba(0,0,0,.55);padding:4px 10px;border-radius:4px}' +
      '@media (max-width:640px){.pw-lbs{padding:0 6px 10px}.pw-lbn{width:34px;height:52px}.pw-lbt{flex-wrap:wrap}}';
    document.head.appendChild(css);

    // Photographs card: a photo count in place of Coming Soon
    var soon = card.querySelector('.soon'); if (soon) { soon.className = 'pw-cnt'; soon.textContent = all.length + ' Photos'; }
    var sub = card.querySelector('.mc-s'); if (sub) sub.textContent = 'Full-resolution aerial photos by Novak Geospatial Solutions™, with and without the parcel boundary.';

    var html = '<div class="pw-gal"><p class="kick">Photos</p><h2>Aerial Photographs</h2><p class="body">Tap a photo to see it full size. Each one can be downloaded at full resolution.</p>';
    var n = 0;
    (G.groups || []).forEach(function (g) {
      if (!g.items || !g.items.length) return;
      html += '<h3>' + esc(g.title) + ' <span>' + g.items.length + ' photos</span></h3><div class="mgrid">';
      g.items.forEach(function (it) {
        html += '<button type="button" class="mg pw-mg" data-i="' + n + '"><img src="' + esc(it.thumb) + '" alt="' + esc(it.alt || g.title) + '" loading="lazy" decoding="async"></button>';
        n++;
      });
      html += '</div>';
    });
    html += '</div>';

    var lb = document.createElement('div'); lb.className = 'pw-lb'; lb.hidden = true; lb.setAttribute('role', 'dialog'); lb.setAttribute('aria-label', 'Photo');
    lb.innerHTML = '<div class="pw-lbt"><b class="pw-lbg"></b><span class="pw-lbc"></span><span class="sp"></span><a class="pw-lbd" href="#" download>Download Full Resolution</a><button type="button" class="pw-lbc2">Close</button></div>' +
      '<div class="pw-lbs"><img alt=""><button type="button" class="pw-lbn pw-lbp" aria-label="Previous photo">&lsaquo;</button><button type="button" class="pw-lbn pw-lbx" aria-label="Next photo">&rsaquo;</button><span class="pw-lbl" hidden>Loading full resolution&hellip;</span></div>';
    document.body.appendChild(lb);
    var li = lb.querySelector('img'), ld = lb.querySelector('.pw-lbl'), cur = 0, tok = 0;
    function show(i) {
      cur = (i + all.length) % all.length; var it = all[cur], t = ++tok;
      lb.querySelector('.pw-lbg').textContent = it.group;
      lb.querySelector('.pw-lbc').textContent = (cur + 1) + ' of ' + all.length;
      var d = lb.querySelector('.pw-lbd'); d.href = it.full; d.setAttribute('download', it.f.split('/').pop()); d.textContent = 'Download Full Resolution' + (it.b ? ' (' + mb(it.b) + ')' : '');
      li.src = it.thumb; li.alt = it.alt || it.group; ld.hidden = false;
      var im = new Image(); im.onload = function () { if (t === tok) { li.src = it.full; ld.hidden = true; } }; im.onerror = function () { if (t === tok) ld.hidden = true; }; im.src = it.full;
      lb.hidden = false;
    }
    lb.querySelector('.pw-lbp').addEventListener('click', function () { show(cur - 1); });
    lb.querySelector('.pw-lbx').addEventListener('click', function () { show(cur + 1); });
    lb.querySelector('.pw-lbc2').addEventListener('click', function () { lb.hidden = true; });
    lb.querySelector('.pw-lbs').addEventListener('click', function (e) { if (e.target === this) lb.hidden = true; });
    document.addEventListener('keydown', function (e) { if (lb.hidden) return; if (e.key === 'Escape') lb.hidden = true; else if (e.key === 'ArrowLeft') show(cur - 1); else if (e.key === 'ArrowRight') show(cur + 1); });
    var sx = null; li.addEventListener('touchstart', function (e) { sx = e.touches[0].clientX; }, { passive: true });
    li.addEventListener('touchend', function (e) { if (sx === null) return; var dx = e.changedTouches[0].clientX - sx; sx = null; if (Math.abs(dx) > 40) show(dx < 0 ? cur + 1 : cur - 1); });

    // the page opens the media pane for every media card: photos get the gallery, the others keep Coming Soon
    document.querySelectorAll('.mcard[data-m]').forEach(function (b) {
      b.addEventListener('click', function () {
        if (b.getAttribute('data-m') === 'photos') {
          ovi.innerHTML = html;
          ovi.querySelectorAll('.pw-mg').forEach(function (m) { m.addEventListener('click', function () { show(+m.getAttribute('data-i')); }); });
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
