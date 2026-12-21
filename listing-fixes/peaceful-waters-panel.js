/* Peaceful Waters listing (Gregg, Dec 15): every feature in the package comparison PDF has a row in the Maps
   layer panel. A feature this property does not have is grayed out with *, a feature outside the listing's
   package is grayed out with ^, and a note at the top of the layer list says what the marks mean.
   Rows marked "soon" are features this property has that are in the reports but are not map layers yet. */
(function () {
  'use strict';
  var grps = document.querySelector('.panel .grps');
  if (!grps || grps.querySelector('.pw-nf-note')) return;
  // The listing's package: Complete Land Intelligence (the 'Experience' Package) includes every feature.
  var ORDER = ['see', 'read', 'know', 'experience'], PKG = 'experience';
  // [group heading, name, package that includes it, state]  state: 'na' = not present on this property, 'soon' = not a map layer yet
  var ROWS = [
    ['Imagery', 'USGS Topo Maps (1907 to Today)', 'read', 'soon'],
    ['Imagery', 'Land Use by Year', 'read', 'soon'],
    ['Elevation', 'Drone Surface Model (Top of Trees)', 'read', 'soon'],
    ['Elevation', 'Slope Classes', 'read', 'soon'],
    ['Elevation', 'Cross-Sections', 'read', 'soon'],
    ['Water', 'FEMA Flood Zones', 'read', 'soon'],
    ['Water', 'Mapped Wetlands (WI DNR)', 'read', 'soon'],
    ['Water', 'Ponds', 'read', 'soon'],
    ['Terrain', 'Draws', 'know', 'soon'],
    ['Building & Access', 'Candidate Build Sites', 'know', 'na'],
    ['Building & Access', 'Driveway Routes and Grade', 'know', 'na'],
    ['Building & Access', 'Pond Screening', 'know', 'soon'],
    ['Building & Access', 'Buildings', 'know', 'soon'],
    ['Public Records', 'Boundary Dimensions', 'read', 'soon'],
    ['Public Records', 'Roads', 'read', 'soon'],
    ['Public Records', 'Assessment Records', 'read', 'soon'],
    ['Public Records', 'County Zoning', 'read', 'soon'],
    ['Public Records', 'Shoreland and Wetland Zoning', 'read', 'soon'],
    ['Public Records', 'Resource Corridors', 'read', 'soon'],
    ['Public Records', 'Permits', 'read', 'soon'],
    ['Public Records', 'Depth to Bedrock', 'read', 'soon'],
    ['Public Records', 'Well Records (Nearby)', 'read', 'soon'],
    ['Public Records', 'Public Land and DNR Records Nearby', 'read', 'soon'],
    ['Baselines', 'Erosion Watch Lines', 'experience', 'soon'],
    ['Baselines', 'Repeat Photo Points', 'experience', 'soon']
  ];
  var TIP = { na: 'Not present on this property', pkg: 'Not available in the selected Land Package', soon: 'On this property and in the reports; not on the map yet' };
  var css = document.createElement('style');
  css.textContent =
    '.pw-nf-note{margin:0 0 10px;padding:8px 10px;border-radius:6px;background:#f3f1ec;border:1px solid #e2ddd2;font:12.5px/1.45 "Open Sans",Arial,sans-serif;color:#3c3a35}' +
    '.pw-nf-note b{font-weight:700}' +
    '.panel .grps .pw-nf-note{padding:10px 12px;border:1px solid #e2c9a8;border-left:4px solid #e8711a;background:#fdf6ee;font-size:13.5px;line-height:1.5;color:#2f2b26}' +
    '.pw-nf-note .pw-nf-h{display:block;margin-bottom:4px;font-weight:700;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#b4540f}' +
    '.pw-nf-note .pw-nf-l{display:block}.pw-nf-note .pw-nf-l b{display:inline-block;min-width:14px;font-size:15px;font-weight:800;color:#111}' +
    '.pw-nf-note .pw-nf-n{display:block;margin-top:6px;font-size:12.5px;line-height:1.45}.pw-nf-note .pw-nf-n b{font-weight:700}' +
    '.row.pw-nf{opacity:.45;cursor:not-allowed}.row.pw-nf input{cursor:not-allowed}' +
    '.row.pw-nf .key{background:repeating-linear-gradient(135deg,#9a9a9a 0 3px,#d6d6d6 3px 6px)!important;border:0!important}' +
    '.row.pw-nf sup{margin-left:2px;font-weight:700;font-size:.85em}' +
    '.row.pw-nf em{margin-left:6px;padding:0 5px;border-radius:4px;border:1px solid #9a9a9a;font:600 10px/16px "Open Sans",Arial,sans-serif;font-style:normal;letter-spacing:.04em;text-transform:uppercase;white-space:nowrap}';
  document.head.appendChild(css);

  function groupFor(name) {
    var gs = grps.querySelectorAll('.grp');
    for (var i = 0; i < gs.length; i++) { var h = gs[i].querySelector('h4'); if (h && h.textContent.trim().toLowerCase() === name.toLowerCase()) return gs[i]; }
    var g = document.createElement('div'); g.className = 'grp'; g.innerHTML = '<h4></h4>'; g.querySelector('h4').textContent = name;
    // new groups go before Public Records (Building & Access) or at the end, before Reference
    var before = null;
    for (var k = 0; k < gs.length; k++) { var t = (gs[k].querySelector('h4') || {}).textContent || '';
      if ((name === 'Building & Access' && /public records/i.test(t)) || (name === 'Baselines' && /reference/i.test(t))) { before = gs[k]; break; } }
    grps.insertBefore(g, before);
    return g;
  }
  // Gregg, Dec 15: "combine these groups": Terrain and Hunting Strategy become one group, Terrain & Hunting
  (function () {
    var t = null, h = null;
    Array.prototype.forEach.call(grps.querySelectorAll('.grp'), function (g) { var x = (g.querySelector('h4') || {}).textContent || '';
      if (/^\s*terrain\s*$/i.test(x)) t = g; else if (/^\s*hunting strategy\s*$/i.test(x)) h = g; });
    if (!t || !h) return;
    Array.prototype.forEach.call(h.querySelectorAll('.row'), function (r) { t.appendChild(r); });
    t.querySelector('h4').textContent = 'Terrain & Hunting';
    h.parentNode.removeChild(h);
  })();
  ROWS.forEach(function (r) { if (r[0] === 'Terrain') r[0] = 'Terrain & Hunting'; });
  var shown = { na: 0, pkg: 0 };
  ROWS.forEach(function (r) {
    var st = ORDER.indexOf(r[2]) > ORDER.indexOf(PKG) ? 'pkg' : r[3];
    if (st === 'soon') return; // Gregg, Dec 15: Soon rows come off until each one is built as a real map layer
    var g = groupFor(r[0]), lb = document.createElement('label');
    lb.className = 'row pw-nf'; lb.setAttribute('data-nf', st); lb.title = TIP[st]; lb.setAttribute('aria-disabled', 'true');
    lb.innerHTML = '<input type="checkbox" disabled><i class="key"></i><span></span>';
    var sp = lb.querySelector('span'); sp.textContent = r[1];
    if (st === 'na' || st === 'pkg') { var s = document.createElement('sup'); s.textContent = st === 'na' ? '*' : '^'; sp.appendChild(s); shown[st]++; }
    else { var e = document.createElement('em'); e.textContent = 'Soon'; sp.appendChild(e); }
    var rows = g.querySelectorAll('.row'), last = rows[rows.length - 1];
    if (last && last.nextSibling) g.insertBefore(lb, last.nextSibling); else if (last) g.appendChild(lb); else g.appendChild(lb);
  });
  var note = document.createElement('p'); note.className = 'pw-nf-note';
  // Gregg, Dec 15: more prominent; each symbol in bold on its own line, then a dash and the definition
  note.innerHTML = '<span class="pw-nf-h">Grayed-Out Layers</span><span class="pw-nf-l"><b>*</b> &ndash; Not present on this property</span><span class="pw-nf-l"><b>^</b> &ndash; Not available in the selected Land Package</span><span class="pw-nf-n"><b>Note:</b> This entire tract has only about 9 ft of relief and lies within the floodplain, so it lacks most of the terrain features shown on other properties&rsquo; maps.</span>';
  grps.insertBefore(note, grps.firstChild);
  // the map facts list the tools at the top of the map, now with the GPS point (the page rewrites them per map card)
  function tools() { Array.prototype.forEach.call(document.querySelectorAll('dd'), function (e) {
    if (!e.children.length && /^Distance and area\b/.test(e.textContent)) e.textContent = e.textContent.replace(/^Distance and area\b/, 'Distance, area, and GPS point');
  }); }
  tools(); setInterval(tools, 700);
})();

/* Property Facts (Gregg, Dec 15): the property map is long and tall, so "The Property at a Glance" puts the facts
   table on the left and the map on the right (phones keep one column). */
(function () {
  var st = document.createElement('style');
  st.textContent = '@media (min-width:861px){#overview>.li-two{grid-template-columns:1fr 1.15fr}#overview>.li-two>div{order:-1}}';
  document.head.appendChild(st);
})();

/* Property tab (Gregg, Dec 15): "Explore the Maps" goes to the top of the Property Media list, above Photographs. */
(function () {
  var p = document.getElementById('pane-prop'), ex = p && p.querySelector('.mcard.mc-go'), l = p && p.querySelector('.mcards');
  if (!ex || !l || ex.nextElementSibling === l) return;
  p.insertBefore(ex, l); ex.style.marginBottom = '10px'; ex.style.boxSizing = 'border-box';
})();

/* Gregg, Dec 15: "Take them off" — Stand & Camera Sites and Access Routes come off Travis's map,
   including from the Hunting Strategy quick view, which turns them on. */
(function () {
  var KEYS = ['stands', 'routes'];
  function off() {
    KEYS.forEach(function (k) {
      var i = document.querySelector('.panel input[data-k="' + k + '"]'); if (!i) return;
      var r = i.closest('label'); if (r && r.style.display !== 'none') r.style.display = 'none';
      if (i.checked) { i.checked = false; i.dispatchEvent(new Event('change', { bubbles: true })); }
    });
  }
  // Gregg, Dec 15: "disable that with *" (Warm Water), "same with south facing slopes and ridgelines", "and benches";
  // "put 'soon' next to travel hubs and disable it, along with pinch points"
  var GRAY = [['springs', 'na'], ['south', 'na'], ['ridges', 'na'], ['benches', 'na'], ['hubs', 'soon'], ['pinch', 'soon']];
  var TIPS = { na: 'Not present on this property', soon: 'Not on the map yet' };
  function gray() {
    GRAY.forEach(function (g) {
      var i = document.querySelector('.panel input[data-k="' + g[0] + '"]'); if (!i) return;
      if (i.checked) { i.checked = false; i.dispatchEvent(new Event('change', { bubbles: true })); }
      var r = i.closest('label'); if (!r || r.classList.contains('pw-nf')) return;
      i.disabled = true; r.classList.add('pw-nf'); r.setAttribute('data-nf', g[1]); r.setAttribute('aria-disabled', 'true'); r.title = TIPS[g[1]];
      var sp = r.querySelector('span'); if (!sp) return;
      var m = document.createElement(g[1] === 'na' ? 'sup' : 'em'); m.textContent = g[1] === 'na' ? '*' : 'Soon'; sp.appendChild(m);
    });
  }
  var off0 = off; off = function () { off0(); gray(); };
  off();
  document.addEventListener('click', function () { setTimeout(off, 0); setTimeout(off, 250); });
  setInterval(off, 1000);
})();

// Gregg, Dec 15: "essentials and due dligience reports are obsolete now": their download cards come off (the files stay).
// "replace first line with "Experience the Land" with experience in italics": the kicker above the property name.
(function () {
  var GONE = ['Essentials Report', 'Buyer Due Diligence Report'];
  function run() {
    document.querySelectorAll('.card-grid > .card.dl').forEach(function (c) {
      var t = c.querySelector('strong'); if (t && GONE.indexOf(t.textContent.trim()) >= 0) c.remove();
    });
    var k = document.querySelector('.ah-t .ah-k');
    if (k && !k.querySelector('em')) k.innerHTML = '<em>Experience</em> the Land';
  }
  run();
  document.addEventListener('DOMContentLoaded', run);
})();

// Gregg, Dec 16: "on the listing page, change this chip to "'Experience' Complete Land Intelligence Package"".
// Only the chip in the Property Facts chip row (beside "Mapped Dec 3, 2026") changes.
(function () {
  var OLD = 'Complete Land Intelligence Package', NEW = "'Experience' the Land: Complete Land Intelligence Package";
  function run() {
    var all = document.querySelectorAll('span,div,li,p,em,b');
    for (var i = 0; i < all.length; i++) {
      var el = all[i];
      if (el.children.length || el.textContent.trim() !== OLD) continue;
      var row = el.parentNode, sib = row && row.children, near = false;
      for (var j = 0; sib && j < sib.length; j++) if (/^Mapped /.test(sib[j].textContent.trim())) near = true;
      if (near) el.textContent = NEW;
    }
  }
  run();
  document.addEventListener('DOMContentLoaded', run);
})();
