// Package samples (/samples/land-intelligence/<package>/, Gregg, Dec 21, 2026): the Sample Property page with one package's contents.
// The page's own scripts add map layers as they load, so layers above this package are grayed out here, the way a real package page
// shows them: "^ Not available in the selected Land Intelligence Package".
(function () {
  'use strict';
  var H = document.documentElement, P = H.getAttribute('data-pkg'), ORDER = ['see', 'read', 'know', 'experience'], at = ORDER.indexOf(P);
  if (at < 0) return;
  var TIER = { aerial: 1, leafon: 1, lidar: 1, relief: 1, elevation: 1, contours: 1, streams: 1, drainage: 1, south: 1, parcels: 1, soils: 1, wetlands: 1, hydric: 1, boundary: 1,
    fema: 1, wet: 1, pond: 1, dims: 1, roads: 1, tp: 1, zone: 1, rock: 1, wells: 1, pland: 1, build: 2, drive: 2, psite: 2, thermal: 3, deer: 3, springs: 3 };
  var NF = [[/travel hubs|bedding|pinch/i, 2]];      // rows the page lists as "not on this property"
  var WHY = 'Not available in the selected Land Intelligence Package';
  function tier(r) {
    var i = r.querySelector('input'), k = (i && i.getAttribute('data-k')) || r.getAttribute('data-ly');
    if (k) return TIER[k] || 2;
    if (i && i.hasAttribute('data-pw')) return 0;
    var t = r.textContent; for (var n = 0; n < NF.length; n++) if (NF[n][0].test(t)) return NF[n][1];
    return 1;
  }
  var grps = document.querySelector('.panel .grps'), busy = false;
  function layers() {
    if (!grps || busy || P === 'experience') return;
    busy = true;
    Array.prototype.forEach.call(grps.querySelectorAll('.row'), function (r) {
      if (r.getAttribute('data-nf') === 'pkg' || tier(r) <= at) return;
      var i = r.querySelector('input[type=checkbox]');
      if (i) { if (i.checked) { i.checked = false; i.dispatchEvent(new Event('change', { bubbles: true })); } i.disabled = true; }
      var o = r.querySelector('.op'); if (o) o.hidden = true;
      r.classList.add('pw-nf'); r.setAttribute('data-nf', 'pkg'); r.setAttribute('aria-disabled', 'true'); r.title = WHY;
      var s = r.querySelector('span'); if (!s) return;
      var u = s.querySelector('sup') || s.appendChild(document.createElement('sup')); u.textContent = '^';
    });
    var l = grps.querySelectorAll('.pw-nf-note .pw-nf-l'); if (l[1] && l[1].lastChild && l[1].lastChild.textContent.indexOf(WHY) < 0) l[1].innerHTML = '<b>^</b> &ndash; ' + WHY;
    // notes that belong to a layer this package doesn't have
    Array.prototype.forEach.call(grps.querySelectorAll('.dleg'), function (d) { if (at < 3 && /thermal/i.test(d.textContent)) d.style.display = 'none'; });
    busy = false;
  }
  // words the page's gallery script writes for every package
  function words() {
    var s = document.querySelector('.mcard[data-m="photos"] .mc-s'), v;
    if (s && at < 3 && /night thermal/.test(s.textContent)) { v = s.textContent.replace('aerial and night thermal photos', 'aerial photos'); if (v !== s.textContent) s.textContent = v; }
  }
  // the tour's stops: skip or reword the ones this package doesn't have
  var STEP = { 'Welcome to Sample Property, 22.7 Acres': 'This sample shows what comes with \u2018' + P.charAt(0).toUpperCase() + P.slice(1) + '\u2019 the Land Package. This tour takes about a minute. Use Next and Back, or Skip to leave.' };
  if (P === 'see') STEP['Four Tabs'] = 'Media, Downloads, and Contact. Click a tab to switch what shows in this panel.';
  if (P === 'see') STEP['Property Summary'] = '';
  if (P === 'read') STEP['Quick Views'] = 'One click sets up a view, such as Terrain, Leaf-On & Parcels, or Soils.';
  if (P === 'know') STEP['Quick Views'] = 'One click sets up a view, such as Hunting Strategy, Cover & Edges, or Terrain.';
  if (at < 3) STEP['Downloads'] = 'What comes with this package. Hover over or tap a card to see what it does.';
  function tour() {
    var c = document.querySelector('#tour .card'); if (!c) return;
    var h = c.querySelector('.tt'), x = c.querySelector('.tx'), k = h && h.textContent.trim();
    if (k === 'Four Tabs' && P === 'see') { h.textContent = 'Three Tabs'; x.textContent = STEP['Four Tabs']; return; }
    if (k === 'Property Summary' && P === 'see') { h.textContent = 'What\u2019s Included'; x.textContent = 'Everything that comes with this package.'; return; }
    if (STEP[k] && x.textContent !== STEP[k]) x.textContent = STEP[k];
  }
  var tm = 0; function soon() { clearTimeout(tm); tm = setTimeout(run, 60); }
  function run() { layers(); words(); }
  if (grps) new MutationObserver(soon).observe(grps, { childList: true, subtree: true });
  var card = document.querySelector('.mcards'); if (card) new MutationObserver(soon).observe(card, { childList: true, subtree: true, characterData: true });
  new MutationObserver(function () { tour(); }).observe(document.body, { childList: true, subtree: true, characterData: true });
  run(); [300, 1200, 3000].forEach(function (ms) { setTimeout(run, ms); });
})();
