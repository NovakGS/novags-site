/* York 26-246 (Town of York, EXIT): adds the Thermals & Hunting Conditions section to the live listing page.
   Served only on York by functions/listings/[[path]].js (EXTRA). Live wind comes from /api/conditions (NWS). */
(function () {
  var V = '1';
  function css(h) { var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = h; document.head.appendChild(l); }
  function js(s) { return new Promise(function (ok, no) { var e = document.createElement('script'); e.src = s; e.onload = ok; e.onerror = no; document.body.appendChild(e); }); }
  function place(sec) {
    // York's Hunting Strategy is a quick view over the map, not a section, so this sits at the end of the Maps tab panel.
    var pane = document.getElementById('pane-layers');
    if (pane) pane.appendChild(sec);
    return !!pane;
  }
  function go() {
    var sec = document.createElement('section'); sec.id = 'thermals'; sec.style.cssText = 'padding:16px';
    if (!place(sec)) return;
    css('/listing-fixes/thermals.css?v=' + V);
    js('/listing-fixes/vendor/suncalc-1.9.0.js').then(function () { return js('/listing-fixes/thermals.js?v=' + V); }).then(function () {
      window.NovakThermals.mount(sec, { data: '/listing-fixes/data/york-26-246-thermals.json?v=' + V, conditionsUrl: '/api/conditions' });
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
})();
