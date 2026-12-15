/* Peaceful Waters listing (Gregg, Dec 15): the page's own text said "28 layers" in three places. This counts the
   layer rows that actually work (shown, and not grayed out with * or "Soon") and puts that number in all three.
   It also adds GSD chips: each image layer's row, and a chip in the map's corner, show the ground size of one
   pixel of that image as this page shows it (frame width 3,435 ft divided by the image's pixel width). */
(function () {
  'use strict';
  var grps = document.querySelector('.panel .grps'), wrap = document.getElementById('mapwrap');
  if (!grps || window.__pwCounts) return;
  window.__pwCounts = 1;

  // Ground size of one pixel as served on this page. Frame: 3,435.5 ft across (same frame as the well plot).
  // Leaf-off aerial 9,216 px wide, night thermal 7,200 px, NAIP and the 2020 LiDAR rasters 1,800 px.
  var GSD = {
    aerial: ['4.5 in/pixel', 'Leaf-Off Aerial', 1],
    thermal: ['5.7 in/pixel', 'Night Thermal', 1],
    leafon: ['1.9 ft/pixel', 'Leaf-On Aerial (NAIP)'],
    lidar: ['1.9 ft/pixel', 'Raw LiDAR Points'],
    relief: ['1.9 ft/pixel', 'Shaded Relief'],
    canopy: ['1.9 ft/pixel', 'Canopy Height'],
    elevation: ['1.9 ft/pixel', 'Elevation']
  };
  var TIP = 'GSD (ground sample distance): the ground width of one pixel of this image as shown on this page.';

  var css = document.createElement('style');
  css.textContent =
    '.panel .grps .row>span[data-gsd]::after{content:attr(data-gsd);display:inline-block;margin-left:6px;' +
    'padding:0 5px;border-radius:4px;background:#eef2f0;color:#3c4a42;font-size:10px;font-weight:600;line-height:16px;' +
    'letter-spacing:.02em;vertical-align:1px;white-space:nowrap}' +
    // Gregg, Dec 15: his own drone data stands out from the public data (NAIP, LiDAR)
    '.panel .grps .row>span[data-gsd].pw-gsd-own::after{background:#e8711a;color:#fff;font-size:11px;font-weight:800;line-height:18px;padding:0 7px}' +
    '.pw-gsd-map b.pw-gsd-own{color:#c2560c;font-size:1.1em}' +
    '.pw-gsd-map{position:absolute;left:12px;bottom:12px;z-index:5;background:rgba(255,255,255,.94);color:#374151;' +
    'font-size:12px;font-weight:500;line-height:1.35;white-space:pre-wrap;padding:5px 9px;border-radius:6px;box-shadow:0 1px 3px rgba(0,0,0,.18);pointer-events:auto;' +
    'max-width:calc(100% - 24px)}' +
    '.pw-gsd-map b{font-weight:700;color:#111827}' +
    '@media (max-width:640px){.pw-gsd-map{font-size:11px;padding:4px 7px;left:8px;bottom:8px}}';
  document.head.appendChild(css);

  var chip = null;
  if (wrap) {
    chip = document.createElement('div');
    chip.className = 'pw-gsd-map';
    chip.title = TIP;
    chip.hidden = true;
    wrap.appendChild(chip);
  }

  function rows() {
    return Array.prototype.filter.call(grps.querySelectorAll('.row'), function (r) {
      return getComputedStyle(r).display !== 'none';
    });
  }
  function working() {
    return rows().filter(function (r) { return !r.classList.contains('pw-nf'); }).length;
  }
  function setCount(n) {
    if (!n) return;
    var b = document.querySelector('.mbadge');
    if (b && /\d+\s+Layers/.test(b.textContent)) b.textContent = b.textContent.replace(/\d+(\s+Layers)/, n + '$1');
    Array.prototype.forEach.call(document.querySelectorAll('b,strong'), function (e) {
      if (/^\d+ layers, one frame\.$/.test(e.textContent.trim())) e.textContent = n + ' layers, one frame.';
    });
    Array.prototype.forEach.call(document.querySelectorAll('.mc-s'), function (e) {
      if (/with \d+ layers/.test(e.textContent)) e.textContent = e.textContent.replace(/with \d+ layers/, 'with ' + n + ' layers');
    });
  }
  function setChips() {
    var on = [];
    Array.prototype.forEach.call(grps.querySelectorAll('.row'), function (r) {
      var i = r.querySelector('input[type=checkbox]'), k = i && i.dataset.k;
      if (!k || !GSD[k]) return;
      var s = r.querySelector('span');
      if (s && s.getAttribute('data-gsd') !== 'GSD ' + GSD[k][0]) { s.setAttribute('data-gsd', 'GSD ' + GSD[k][0]); r.title = TIP; }
      if (s && GSD[k][2] && !s.classList.contains('pw-gsd-own')) s.classList.add('pw-gsd-own');
      if (i.checked && !r.classList.contains('pw-nf')) on.push(k);
    });
    if (!chip) return;
    if (!on.length) { chip.hidden = true; return; }
    chip.innerHTML = '';
    on.forEach(function (k, j) {
      if (j) chip.appendChild(document.createTextNode('  |  '));
      chip.appendChild(document.createTextNode(GSD[k][1] + ' GSD '));
      var b = document.createElement('b');
      b.textContent = GSD[k][0];
      if (GSD[k][2]) b.className = 'pw-gsd-own';
      chip.appendChild(b);
    });
    chip.hidden = false;
  }
  var busy = false;
  function run() {
    if (busy) return;
    busy = true;
    try { setCount(working()); setChips(); } finally { busy = false; }
  }
  var t = null;
  function later() { clearTimeout(t); t = setTimeout(run, 120); }
  grps.addEventListener('change', later);
  new MutationObserver(later).observe(grps, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style', 'hidden'] });
  [0, 400, 1500, 4000].forEach(function (ms) { setTimeout(run, ms); });
})();
