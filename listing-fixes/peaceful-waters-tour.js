/* Peaceful Waters listing (Gregg, Dec 16): a click-through tour of every feature, the same as on the 3D Inspection
   client pages. It shows once by itself on a wide screen (about 1.2 s after load), can be skipped, and comes back
   from the Tour button in the header, just before the phone number. Each step names a few selectors; the first one
   that is visible wins. A step whose target is in another side tab clicks that tab first. Steps with nothing
   visible are dropped when the tour starts. */
(function () {
  'use strict';
  if (window.__pwTour) return;
  window.__pwTour = 1;
  var KEY = 'novakgs-pw-listing-tour-v1', AC = '#56683f', INK = 'var(--ink,#1f2a1c)';

  var css = document.createElement('style');
  css.textContent =
    '#tour{position:fixed;inset:0;z-index:2147483100;display:none;font-family:"Open Sans",Arial,sans-serif}#tour.on{display:block}' +
    '#tour .spot{position:fixed;border-radius:8px;box-shadow:0 0 0 9999px rgba(10,20,30,.55);outline:2px solid ' + AC + ';transition:all .25s;pointer-events:none}' +
    '#tour .spot.none{left:50%!important;top:50%!important;width:0!important;height:0!important;outline:0}' +
    '#tour .card{position:fixed;box-sizing:border-box;background:#fff;color:' + INK + ';border-radius:8px;box-shadow:0 8px 30px rgba(0,0,0,.35);padding:14px 16px 12px;border-top:4px solid ' + AC + ';transition:top .25s,left .25s}' +
    '#tour .tn{font:700 10px/1.2 "Open Sans",Arial,sans-serif;letter-spacing:.08em;text-transform:uppercase;color:' + AC + '}' +
    '#tour .tt{display:block;font-size:15px;font-weight:700;margin:3px 0 6px}' +
    '#tour .tx{font-size:12.5px;line-height:1.5}' +
    '#tour .tb2{display:flex;align-items:center;gap:6px;margin-top:12px}#tour .tb2 span{flex:1}' +
    '#tour .tb2 button{border:1px solid #c9cfc0;background:#fff;color:' + INK + ';font:700 12px "Open Sans",Arial,sans-serif;padding:7px 12px;border-radius:4px;cursor:pointer}' +
    '#tour .tb2 .next{background:' + AC + ';border-color:' + AC + ';color:#fff}' +
    '#tour .tb2 .skip{border:0;padding:7px 0;color:#6b7280;text-decoration:underline;font-weight:400}' +
    '#tour .tb2 button[disabled]{opacity:.4;cursor:default}' +
    // the header button: a quiet outlined pill, so it does not compete with Call Travis
    '#pw-tour-btn{display:inline-flex;align-items:center;gap:6px;height:30px;padding:0 12px 0 5px;border:1px solid #c9cfc0;border-radius:999px;background:#fff;color:' + INK + ';font:600 13px/1 "Open Sans",Arial,sans-serif;cursor:pointer;white-space:nowrap}' +
    '#pw-tour-btn:hover{border-color:' + AC + '}' +
    '#pw-tour-btn i{display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;border-radius:999px;background:' + AC + ';color:#fff;font:700 12px/1 "Open Sans",Arial,sans-serif;font-style:normal}' +
    '@media (max-width:640px){#pw-tour-btn{padding:0 5px}#pw-tour-btn b{display:none}}';
  document.head.appendChild(css);

  function $(s) { try { return document.querySelector(s); } catch (e) { return null; } }
  function vis(el) {
    if (!el || !el.getClientRects().length) return false;
    var r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden';
  }
  function paneOf(el) { var p = el && el.closest && el.closest('[id^="pane-"]'); return p ? p.id.slice(5) : ''; }
  function tabFor(k) { return $('.st[data-pane="' + k + '"]'); }
  function openPane(k) {
    if (!k) return;
    var p = document.getElementById('pane-' + k), t = tabFor(k);
    if (t && !vis(p)) t.click();
  }
  function curPane() {
    var ps = document.querySelectorAll('[id^="pane-"]');
    for (var i = 0; i < ps.length; i++) if (vis(ps[i])) return ps[i].id.slice(5);
    return '';
  }
  // each target is a selector or a function returning an element
  function cands(st) {
    return (st.t || []).map(function (s) { try { return typeof s === 'function' ? s() : $(s); } catch (e) { return null; } }).filter(Boolean);
  }
  function find(st) { var c = cands(st); for (var i = 0; i < c.length; i++) if (vis(c[i])) return c[i]; return null; }
  function tabBar() { var t = $('.st[data-pane]'); return t && t.parentElement; }
  function card3d() { var b = $('.mch[data-for="3d"]'); return b && (b.closest('.mapcard') || b); }

  var STEPS = [
    { h: 'Welcome to Peaceful Waters', x: 'This page has everything about Peaceful Waters, 375 acres in the Town of Caledonia, Columbia County, Wisconsin: photos, videos, maps, and reports. This tour takes about a minute. Use Next and Back, or Skip tour to explore on your own.' },
    { h: 'Four Tabs', t: [tabBar, '.st[data-pane="prop"]'], x: 'Property, Maps, Downloads, and Contact. Click a tab to switch what shows in this panel.' },
    { h: 'Property Facts', pane: 'prop', t: ['#overview', '#pane-prop [data-show]', '#pane-prop dl'], x: 'The key numbers and The Property at a Glance. Each &ldquo;show on the map&rdquo; button opens the map with those layers turned on.' },
    { h: 'Photographs', pane: 'prop', t: ['.mcard[data-m="photos"]'], x: 'Full-resolution aerial photos. In the viewer, switch between With Parcel Boundary and Clean.' },
    { h: 'Videos', pane: 'prop', t: ['.mcard[data-m="videos"]'], x: 'Aerial flight clips over the property.' },
    { h: 'Quick Views', pane: 'layers', t: ['.qv', '.qv .pre'], x: 'One click sets up a view, such as Hunting Strategy, Wet Ground, or Soils.' },
    { h: 'Map Layers', pane: 'layers', t: ['.panel .grps', '.pw-nf-note'], x: 'Turn layers on and off. The sliders set how see-through each one is. Grayed-out layers are explained in the note at the top of the list.' },
    { h: 'The Map', t: ['#mapwrap', '.mapwrap', '#map', '#stack'], x: 'Zoom and drag to look around. Photo pins show where each aerial was taken and which way it looked; flight paths show the video routes.' },
    { h: 'Measure and GPS', t: ['.qv-tools', function () { var b = $('#msrLine'); return b && b.parentElement; }], x: 'Measure a distance or an area right on the map. The GPS point tool gives the coordinates of any spot.' },
    { h: '3D Model', pane: 'layers', t: [card3d, '.mapcard[data-view="3d"]'], x: 'A 3D model of the land built from thousands of drone photos. Drag to orbit, and zoom in close.' },
    { h: 'Thermal Map & Deer Count', pane: 'layers', t: ['.mapcard[data-view="thermal"]', '.mch[data-for="thermal"]', '#deercount'], x: 'A night thermal flight that shows the deer on the property, with the count.' },
    { h: 'Downloads', pane: 'files', t: ['#pane-files .card-grid', '.card-grid', '#downloads', '#pane-files'], x: 'Reports, the map book, and GIS and hunting-app files to take with you.' },
    { h: 'Questions? Ask Travis', pane: 'contact', t: ['#pane-contact .contact', '#contact', '#pane-contact', 'header.ah .ah-b'], x: 'Questions about the property go to Travis Hamele with United Country. Call Travis from the button at the top, or use the Contact tab.' },
    { h: 'That&rsquo;s the Tour', t: ['#pw-tour-btn'], x: 'Click Tour at the top any time to see this again.' }
  ];

  var ov, spot, card, list = [], i = 0, home = '';
  function build() {
    if (ov) return;
    ov = document.createElement('div'); ov.id = 'tour'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', 'Page tour');
    ov.innerHTML = '<div class="spot"></div><div class="card"><div class="tn"></div><b class="tt"></b><div class="tx"></div>' +
      '<div class="tb2"><button type="button" class="skip">Skip tour</button><span></span><button type="button" class="back">Back</button><button type="button" class="next">Next</button></div></div>';
    document.body.appendChild(ov);
    spot = ov.querySelector('.spot'); card = ov.querySelector('.card');
    ov.querySelector('.skip').addEventListener('click', end);
    ov.querySelector('.back').addEventListener('click', function () { go(i - 1); });
    ov.querySelector('.next').addEventListener('click', function () { if (i >= list.length - 1) end(); else go(i + 1); });
  }
  function place() {
    if (!ov || !ov.classList.contains('on')) return;
    var st = list[i], el = st.t ? find(st) : null, W = innerWidth, H = innerHeight, M = 12;
    var cw = Math.min(340, W - 24);
    card.style.width = cw + 'px';
    var ch = card.offsetHeight, x, y;
    if (!el) {
      spot.classList.add('none');
      x = (W - cw) / 2; y = (H - ch) / 2;
    } else {
      var r = el.getBoundingClientRect(), P = 4;
      var L = Math.max(r.left - P, 2), T = Math.max(r.top - P, 2), R = Math.min(r.right + P, W - 2), B = Math.min(r.bottom + P, H - 2);
      spot.classList.remove('none');
      spot.style.left = L + 'px'; spot.style.top = T + 'px'; spot.style.width = Math.max(R - L, 0) + 'px'; spot.style.height = Math.max(B - T, 0) + 'px';
      var G = 14, cy = Math.min(Math.max((T + B) / 2 - ch / 2, M), H - ch - M), cx = Math.min(Math.max((L + R) / 2 - cw / 2, M), W - cw - M);
      if (R + G + cw <= W - M) { x = R + G; y = cy; }
      else if (L - G - cw >= M) { x = L - G - cw; y = cy; }
      else if (B + G + ch <= H - M) { x = cx; y = B + G; }
      else if (T - G - ch >= M) { x = cx; y = T - G - ch; }
      else { x = (W - cw) / 2; y = (H - ch) / 2; }
    }
    card.style.left = Math.max(M, Math.min(x, W - cw - M)) + 'px';
    card.style.top = Math.max(M, Math.min(y, H - ch - M)) + 'px';
  }
  function go(n, d) {
    if (n < 0 || n >= list.length) return;
    var dir = d || (n >= i ? 1 : -1);
    i = n;
    var st = list[i];
    openPane(st.pane || (st.t ? paneOf(cands(st)[0]) : ''));
    card.querySelector('.tn').textContent = (i + 1) + ' of ' + list.length;
    card.querySelector('.tt').innerHTML = st.h;
    card.querySelector('.tx').innerHTML = st.x;
    ov.querySelector('.back').disabled = i === 0;
    ov.querySelector('.next').textContent = i === list.length - 1 ? 'Done' : 'Next';
    // let the tab switch lay out, bring the target into view, then place the card
    setTimeout(function () {
      if (list[i] !== st) return;
      var el = st.t ? find(st) : null;
      // its target went away since the start: drop the step and move on in the same direction
      if (st.t && !el && list.length > 1) { list.splice(i, 1); go(Math.max(0, Math.min(dir > 0 ? i : i - 1, list.length - 1)), dir); return; }
      if (el) {
        var r = el.getBoundingClientRect();
        if (r.top < 0 || r.bottom > innerHeight) try { el.scrollIntoView({ block: r.height > innerHeight ? 'start' : 'center' }); } catch (e) {}
      }
      place();
    }, 60);
  }
  function start() {
    build();
    home = curPane();
    // keep a step only if its target shows (checked with its tab open); the tab switch is undone before anything paints
    list = STEPS.filter(function (st) {
      if (!st.t) return true;
      openPane(st.pane || paneOf(cands(st)[0]));
      return !!find(st);
    });
    openPane(home);
    i = 0;
    ov.classList.add('on');
    go(0);
    var nb = ov.querySelector('.next'); if (nb) try { nb.focus({ preventScroll: true }); } catch (e) {}
  }
  function end() {
    if (!ov || !ov.classList.contains('on')) return;
    ov.classList.remove('on');
    try { localStorage.setItem(KEY, '1'); } catch (e) {}
    openPane(home);
  }
  window.addEventListener('resize', place);
  document.addEventListener('keydown', function (e) {
    if (!ov || !ov.classList.contains('on')) return;
    if (e.key === 'Escape') end();
    else if (e.key === 'ArrowRight') { if (i >= list.length - 1) end(); else go(i + 1); }
    else if (e.key === 'ArrowLeft') go(i - 1);
    else return;
    e.preventDefault(); e.stopPropagation();
  }, true);

  function addButton() {
    if (document.getElementById('pw-tour-btn')) return;
    var r = $('header.ah .ah-r'); if (!r) return;
    var b = document.createElement('button');
    b.type = 'button'; b.id = 'pw-tour-btn'; b.title = 'Take the tour'; b.setAttribute('aria-label', 'Take the tour of this page');
    b.innerHTML = '<i aria-hidden="true">?</i><b>Tour</b>';
    b.addEventListener('click', start);
    var ph = r.querySelector('a.ah-ph');
    r.insertBefore(b, ph || r.firstChild);
  }
  function init() {
    addButton();
    var seen = false; try { seen = localStorage.getItem(KEY) === '1'; } catch (e) {}
    if (!seen && !(window.matchMedia && matchMedia('(max-width:860px)').matches)) setTimeout(function () { if (!ov || !ov.classList.contains('on')) start(); }, 1200);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
