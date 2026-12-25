/* The main picture on /novak360/: the published Madison tour in its embed view (?embed=1), on the same site, so this page can
   press the tour's own Start and Rotate buttons. Nothing in the tour is changed. If anything here fails, the still picture
   stays and links to the tour. */
(function () {
  var root = document.getElementById('n360'), BASE = '/clients/novak360demo/', TOUR = /^\/(clients\/novak360demo|samples\/novak360)(\/|$)/; if (!root) return;
  var c = navigator.connection; if (c && c.saveData) return;
  var calm = matchMedia('(prefers-reduced-motion: reduce)').matches, seen = true, f, w, d;

  function button(name) {
    return [].filter.call(d.querySelectorAll('button'), function (b) { return (b.getAttribute('aria-label') || b.textContent).trim() === name; })[0];
  }

  function load() {
    if (f) return;
    f = document.createElement('iframe'); f.className = 'n3-live'; f.title = 'Novak360 Tour of Downtown Madison';
    f.allow = 'fullscreen'; f.allowFullscreen = true; f.inert = true;      // inert: the tour's Start button must not pull the page's focus
    f.src = BASE + '?embed=1'; f.onload = ready; root.querySelector('.n3-pic').appendChild(f);
  }

  function ready() {
    try { w = f.contentWindow; d = w.document; var p = w.location; if (!TOUR.test(p.pathname)) { if (p.protocol !== 'about:') location.href = p.href; return; } } catch (e) { return drop(); }
    if (!d.querySelector('main')) return drop();                            // an error page, so keep the still
    var css = d.createElement('style');
    css.textContent = '.pnlm-container,.pnlm-container *{touch-action:pan-y!important}@media(max-width:640px){[role=toolbar]{display:none!important}}';
    d.head.appendChild(css); page(); pause();
    var tries = 0, t = setInterval(function () {
      var s = button('Start'), on = d.querySelector('canvas');
      if (!(s && on) && ++tries < 60) return;
      clearInterval(t); if (!on) return drop();
      if (s) s.click();
      setTimeout(function () { var r = button('Rotate'); if (r && !calm) r.click(); f.inert = false; root.classList.add('is-live'); if (document.activeElement === f) f.blur(); }, 500);
    }, 250);
  }
  function drop() { if (f) f.remove(); }

  /* The page keeps scrolling past the picture: the wheel zooms only after a click in it, and a finger moving up or down
     scrolls while a finger moving sideways looks around. */
  function page() {
    var held = false, x = 0, y = 0, way = '';
    w.addEventListener('pointerdown', function (e) { root.classList.add('is-used'); if (e.pointerType === 'mouse') held = true; }, true);
    root.addEventListener('mouseleave', function () { held = false; });
    w.addEventListener('wheel', function (e) { if (!held && !e.ctrlKey) e.stopImmediatePropagation(); }, { capture: true, passive: true });
    w.addEventListener('touchstart', function (e) { var t = e.touches[0]; x = t.clientX; y = t.clientY; way = e.touches.length > 1 ? 'look' : ''; }, { capture: true, passive: true });
    w.addEventListener('touchmove', function (e) {
      if (!way) { var t = e.touches[0]; way = e.touches.length > 1 || Math.abs(t.clientX - x) >= Math.abs(t.clientY - y) ? 'look' : 'scroll'; }
      if (way === 'scroll') e.stopImmediatePropagation();
    }, { capture: true, passive: true });
  }

  /* No drawing while the picture is off the screen. */
  function pause() {
    var raf = w.requestAnimationFrame.bind(w), wait = [];
    w.requestAnimationFrame = function (cb) { if (seen) return raf(cb); wait.push(cb); return 0; };
    new IntersectionObserver(function (e) { seen = e[e.length - 1].isIntersecting; if (seen) wait.splice(0).forEach(function (cb) { raf(cb); }); }).observe(root);
  }

  function soon() {
    new IntersectionObserver(function (e, o) { if (e[e.length - 1].isIntersecting) { o.disconnect(); (window.requestIdleCallback || setTimeout)(load, { timeout: 1500 }); } }, { rootMargin: '200px' }).observe(root);
  }
  if (document.readyState === 'complete') soon(); else window.addEventListener('load', soon);
})();
