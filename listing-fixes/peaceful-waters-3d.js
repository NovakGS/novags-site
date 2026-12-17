/* Peaceful Waters listing (Gregg, Dec 15): the 3D Interactive Map shows the Drone Model only, in the sharper
   viewer; the Draped Aerial switch and text are gone; #3d opens the Maps tab on the 3D map. */
(function () {
  'use strict';
  // finer detail while zoomed out (Gregg, Dec 15: "not loading higher resolution ... only does when you zoom in farther");
  // phones get a lighter setting so the model fits in their memory
  var SSE = (window.matchMedia && matchMedia('(pointer:coarse)').matches) ? '1' : '0.6';
  var MESH = '/viewer3d/hd/?sse=' + SSE + '&data=https://maps.novakgs.com/pw-uchp-3d-8isw68evzxvz/';
  var ABS = new URL(MESH, location.href).href;
  var note3 = document.getElementById('m3d-note');
  if (note3) note3.innerHTML = '<b>Drone Model:</b> the 3D model built from 9,427 drone photos on December 3, 2026. Bare winter trees show as thin trunks. Drag to orbit, scroll or pinch to zoom, and measure distance and area on the model. <a id="m3d-full" href="' + MESH + '" target="_blank" rel="noopener">Open full screen &rarr;</a>';
  var o3 = document.getElementById('ov-3d');
  function only3d() {
    if (!o3) return;
    var sw = o3.querySelector('.m3sw');
    if (sw) {
      var mb = sw.querySelector('button[data-k="mesh"]');
      if (mb && mb.getAttribute('aria-checked') !== 'true') mb.click();
      sw.remove();
    }
    var f = o3.querySelector('iframe');
    if (f && !/geolocation/.test(f.getAttribute('allow') || '')) f.setAttribute('allow', ((f.getAttribute('allow') || '') + '; geolocation').replace(/^; /, '')); // 3D live location button
    if (f && f.src !== ABS) f.src = MESH;
    var a = document.getElementById('m3d-full'); if (a) a.href = MESH;
  }
  if (o3) { new MutationObserver(only3d).observe(o3, { childList: true }); only3d(); }
  function go3d() {
    if (location.hash !== '#3d') return;
    var t = document.querySelector('.st[data-pane="layers"]'); if (t) t.click();
    var h = document.querySelector('.mch[data-for="3d"]'); if (h) h.click();
  }
  go3d(); window.addEventListener('hashchange', go3d);
})();
