/* York 26-246 (Town of York, EXIT): adds the Thermals & Hunting Conditions section to the live listing page.
   Served only on York by functions/listings/[[path]].js (EXTRA). Live wind comes from /api/conditions (NWS).
   PLACE: the PC session sets where the section goes after looking at York's page (see PC prompt, step 4). */
(function () {
  var V = '1';
  function css(h) { var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = h; document.head.appendChild(l); }
  function js(s) { return new Promise(function (ok, no) { var e = document.createElement('script'); e.src = s; e.onload = ok; e.onerror = no; document.body.appendChild(e); }); }
  function place(sec) {
    // STEP 4 of the PC prompt: put the section in York's Hunting Strategy area. Replace the selector below with the real one.
    var anchor = document.querySelector('[data-novak-thermals-anchor]');
    if (anchor) { anchor.insertAdjacentElement('afterend', sec); return; }
    var main = document.querySelector('main') || document.body; main.appendChild(sec);
  }
  function go() {
    var sec = document.createElement('section'); sec.id = 'thermals'; sec.style.cssText = 'max-width:1240px;margin:32px auto;padding:0 16px';
    place(sec);
    css('/listing-fixes/thermals.css?v=' + V);
    js('/listing-fixes/vendor/suncalc-1.9.0.js').then(function () { return js('/listing-fixes/thermals.js?v=' + V); }).then(function () {
      window.NovakThermals.mount(sec, { data: '/listing-fixes/data/york-26-246-thermals.json?v=' + V, conditionsUrl: '/api/conditions' });
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
})();
