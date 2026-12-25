/* Novak|GS light/dark theme. Light is the default; the visitor's choice is remembered.
   A page with <html data-theme-default="dark"> (Novak360, Gregg Dec 24 2026) opens dark until the visitor picks a theme; nothing is saved.
   A page with <html data-theme-lock="dark"> (the Pilot Network pages, Gregg Dec 18 2026) always shows that theme and gets no switch. */
(function () {
  var root = document.documentElement, saved = null;
  try { saved = new URLSearchParams(location.search).get('theme') || localStorage.getItem('ngs-theme'); } catch (e) {}
  var lock = root.getAttribute('data-theme-lock');
  root.setAttribute('data-theme', lock || (saved === 'dark' || saved === 'light' ? saved : root.getAttribute('data-theme-default') || 'light'));

  var ICONS =
    '<svg class="i-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.2M12 19.3v2.2M4.6 4.6l1.6 1.6M17.8 17.8l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.6 19.4l1.6-1.6M17.8 6.2l1.6-1.6"/></svg>' +
    '<svg class="i-moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.5 14.2A8.5 8.5 0 1 1 9.8 3.5a6.8 6.8 0 0 0 10.7 10.7z"/></svg>';

  function isLight() { return root.getAttribute('data-theme') !== 'dark'; }

  function swapLogos() {
    var light = isLight();
    var imgs = document.querySelectorAll('img[src*="/logo-dark-v2."], img[src*="/logo-light-v2."]');
    for (var i = 0; i < imgs.length; i++) {
      var im = imgs[i];
      if (im.classList.contains('logo-dark') || im.classList.contains('logo-light') || im.hasAttribute('data-keep-logo')) continue;
      im.src = light ? '/logo-light-v2.png?v=20261203' : '/logo-dark-v2.png';
    }
    var srcs = document.querySelectorAll('source[srcset*="/logo-dark-v2."], source[srcset*="/logo-light-v2."]');
    for (var j = 0; j < srcs.length; j++) {
      if (srcs[j].hasAttribute('data-keep-logo')) continue;
      srcs[j].srcset = light ? '/logo-light-v2.webp?v=20261203' : '/logo-dark-v2.webp';
    }
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', light ? '#f3f4f6' : '#0a0d12');
  }

  function init() {
    if (lock) { var t = document.querySelector('.theme-toggle'); if (t) t.remove(); swapLogos(); return; }
    var b = document.querySelector('.theme-toggle');
    if (!b) {
      b = document.createElement('button');
      b.type = 'button';
      b.className = 'theme-toggle';
      b.innerHTML = ICONS;
      var slot = document.querySelector('[data-theme-slot]');
      if (slot) slot.appendChild(b);
      else { b.classList.add('floating'); document.body.classList.add('has-floating-toggle'); document.body.appendChild(b); }
    }
    function sync() {
      var light = isLight();
      b.setAttribute('aria-label', light ? 'Light mode on. Switch to dark mode' : 'Dark mode on. Switch to light mode');
      b.setAttribute('title', light ? 'Switch to dark mode' : 'Switch to light mode');
      swapLogos();
    }
    sync();
    b.addEventListener('click', function () {
      root.setAttribute('data-theme', isLight() ? 'dark' : 'light');
      try { localStorage.setItem('ngs-theme', root.getAttribute('data-theme')); } catch (e) {}
      sync();
    });
  }
  function bandHeight() {
    var band = document.querySelector('.band');
    if (!band) return;
    var setH = function () { root.style.setProperty('--band-h', Math.round(band.getBoundingClientRect().height) + 'px'); };
    setH();
    if (window.ResizeObserver) new ResizeObserver(setH).observe(band); else window.addEventListener('resize', setH);
  }
  /* Clicking into a page (menu, logo, any link) always lands at the top.
     Links with a #section still jump to that section, and Back/Forward/Reload
     keep the browser's normal scroll memory. */
  function topOnArrival() {
    if (location.hash) return;
    var nav = window.performance && performance.getEntriesByType ? performance.getEntriesByType('navigation')[0] : null;
    if (nav && nav.type !== 'navigate') return;
    var userMoved = false;
    var mark = function () { userMoved = true; };
    ['wheel', 'touchstart', 'keydown', 'mousedown'].forEach(function (ev) {
      window.addEventListener(ev, mark, { once: true, passive: true });
    });
    var toTop = function () { if (!userMoved && !location.hash) window.scrollTo(0, 0); };
    toTop();
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', toTop);
    window.addEventListener('load', toTop);
  }
  topOnArrival();

  /* Pinned Text / Quote / Call bar. Hidden on client portals and full-screen tools,
     and while a form field is focused so it does not cover what someone is typing.
     If a cookie banner (or anything else) is already fixed to the bottom, the bar
     sits above it instead of covering those controls. */
  function skipSticky() {
    var p = location.pathname || '/';
    return p === '/clients' || p.indexOf('/clients/') === 0
      || p === '/view' || p.indexOf('/view/') === 0
      || p.indexOf('/viewer3d') === 0
      || p.indexOf('/samples/volumetrics') === 0;
  }

  function ensureContactQR() {
    if (document.querySelector('script[src*="/contact-qr.js"]')) return;
    var s = document.createElement('script');
    s.src = '/contact-qr.js?v=1';
    s.defer = true;
    document.head.appendChild(s);
  }

  function fitViewport() {
    var vp = document.querySelector('meta[name="viewport"]');
    if (!vp) return;
    if ((vp.getAttribute('content') || '').indexOf('viewport-fit') === -1) {
      vp.setAttribute('content', vp.getAttribute('content') + ', viewport-fit=cover');
    }
  }

  function stickyBar() {
    // The sticky header already carries a Request a Quote button, so pages with it get no bottom bar.
    if (skipSticky() || document.querySelector('.sticky-cta') || document.querySelector('.nav-quote')) return;
    fitViewport();
    ensureContactQR();
    var bar = document.createElement('nav');
    bar.className = 'sticky-cta';
    bar.setAttribute('aria-label', 'Contact');
    bar.innerHTML =
      '<a data-cta="sticky" href="sms:+16088200224">Text us</a>' +
      '<a class="sticky-quote" data-cta="sticky" href="/quote/">Request a Quote</a>' +
      '<a data-cta="sticky" href="tel:+16088200224">Call</a>';
    document.body.appendChild(bar);
    root.classList.add('has-sticky-cta');

    function bannerLift() {
      var extra = 0;
      var nodes = document.body.children;
      var viewH = window.innerHeight || 0;
      for (var i = 0; i < nodes.length; i++) {
        var n = nodes[i];
        if (n === bar || n.hidden) continue;
        var cs;
        try { cs = getComputedStyle(n); } catch (e) { continue; }
        if (cs.position !== 'fixed' && cs.position !== 'sticky') continue;
        if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) continue;
        var r = n.getBoundingClientRect();
        if (r.height < 24 || r.height > 240 || r.width < 80) continue;
        if (r.bottom >= viewH - 6 && r.top > viewH * 0.45) extra = Math.max(extra, Math.round(r.height));
      }
      return extra;
    }

    function place() {
      if (bar.hidden) return;
      var lift = bannerLift();
      bar.style.bottom = lift ? lift + 'px' : '';
      var h = Math.round(bar.getBoundingClientRect().height + lift);
      root.style.setProperty('--sticky-h', h + 'px');
    }

    function typing(el) {
      if (!el || !el.tagName) return false;
      var tag = el.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
    }

    document.addEventListener('focusin', function (e) {
      if (!typing(e.target)) return;
      bar.hidden = true;
      root.classList.remove('has-sticky-cta');
    });
    document.addEventListener('focusout', function () {
      setTimeout(function () {
        if (typing(document.activeElement)) return;
        bar.hidden = false;
        root.classList.add('has-sticky-cta');
        place();
      }, 120);
    });

    place();
    window.addEventListener('resize', place);
    window.addEventListener('load', place);
    if (window.ResizeObserver) new ResizeObserver(place).observe(bar);
    // Cookie banners are often injected just after load. Watch briefly, then stop.
    var obs = new MutationObserver(function () { place(); });
    obs.observe(document.body, { childList: true });
    setTimeout(place, 600);
    setTimeout(place, 2500);
    setTimeout(function () { obs.disconnect(); }, 8000);
  }

  function start() { init(); bandHeight(); stickyBar(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
