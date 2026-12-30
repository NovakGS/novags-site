/* Company Portal tour (Gregg, Dec 16): a click-through tour that teaches a realtor how to use their portal, built the
   same way as the Peaceful Waters listing tour (listing-fixes/peaceful-waters-tour.js). It shows once by itself on a
   wide screen (about 1.2 s after load), can be skipped, and comes back from the Tour button beside Menu in the header.
   Each step names a few targets; the first one that is visible wins. A target can be a selector, a function that
   returns an element, or a function that returns a list of elements (the spotlight then covers all of them). A step
   whose target is in another left-side tab opens that tab first, and the tour goes back to the starting tab when it
   ends. Steps with nothing visible are dropped when the tour starts. Nothing here names a job: the company name, tab
   names, and Land Intelligence Package names are read from the page, so any portal on the same template and order hub gets the tour.
   Loaded by order-hub.js. */
(function () {
  'use strict';
  if (window.__portalTour) return;
  if (!document.getElementById('pp-pilot') || !document.querySelector('.ptab[data-pane]')) return;   // portal pages only
  window.__portalTour = 1;
  var KEY = 'novakgs-portal-tour-v1';

  // the portal's own variables (order-hub.js sets the light ones; the page sets the dark defaults)
  var css = document.createElement('style');
  css.id = 'portal-tour-css';
  css.textContent =
    '#ptour{position:fixed;inset:0;z-index:2147483100;display:none;font-family:var(--pt-font,"Open Sans",Roboto,Arial,sans-serif);' +
      '--pt-ac:var(--or,#a3b98a);--pt-on:var(--on-or,#12161c);--pt-bg:var(--panel-solid,#12161c);--pt-ink:var(--ink,#eef1f3);--pt-mut:var(--muted,#a4adb6);--pt-edge:var(--edge2,rgba(255,255,255,.22))}' +
    'html[data-theme="light"] #ptour{--pt-ac:var(--or,#556d3d);--pt-on:var(--on-or,#fff);--pt-bg:var(--panel-solid,#fff);--pt-ink:var(--ink,#191919);--pt-mut:var(--muted,#555);--pt-edge:var(--edge2,rgba(25,25,25,.22))}' +
    '#ptour.on{display:block}' +
    '#ptour .spot{position:fixed;border-radius:10px;box-shadow:0 0 0 9999px rgba(5,8,12,.6);outline:2px solid var(--pt-ac);transition:all .25s;pointer-events:none}' +
    '#ptour .spot.none{left:50%!important;top:50%!important;width:0!important;height:0!important;outline:0}' +
    '#ptour .card{position:fixed;box-sizing:border-box;background:var(--pt-bg);color:var(--pt-ink);border:1px solid var(--pt-edge);border-top:4px solid var(--pt-ac);border-radius:10px;' +
      'box-shadow:0 10px 34px rgba(0,0,0,.4);padding:14px 16px 12px;transition:top .25s,left .25s;text-align:left}' +
    '#ptour .tn{font-size:10.5px;font-weight:700;line-height:1.2;letter-spacing:.1em;text-transform:uppercase;color:var(--pt-ac)}' +
    '#ptour .tt{display:block;font-size:16px;font-weight:700;line-height:1.3;margin:3px 0 6px}' +
    '#ptour .tx{font-size:13px;line-height:1.55;color:var(--pt-ink)}#ptour .tx a{color:var(--pt-ac);font-weight:600}' +
    '#ptour .tb2{display:flex;align-items:center;gap:6px;margin-top:12px}#ptour .tb2 span{flex:1}' +
    '#ptour .tb2 button{border:1px solid var(--pt-edge);background:transparent;color:var(--pt-ink);font-family:inherit;font-size:12.5px;font-weight:700;line-height:1;padding:8px 13px;border-radius:999px;cursor:pointer}' +
    '#ptour .tb2 .next{background:var(--pt-ac);border-color:var(--pt-ac);color:var(--pt-on)}' +
    '#ptour .tb2 .skip{border:0;padding:8px 0;color:var(--pt-mut);text-decoration:underline;font-weight:400}' +
    '#ptour .tb2 button[disabled]{opacity:.4;cursor:default}' +
    '#ptour button:focus-visible{outline:2px solid var(--pt-ac);outline-offset:2px}' +
    // the header button: Menu's pill (its colors, border, font and height are copied from Menu by syncBtn)
    '.portal-tour-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;box-sizing:border-box;flex:none;margin:0;padding:0 13px 0 5px;' +
      'border:1px solid var(--edge2,rgba(127,127,127,.35));border-radius:999px;background:transparent;color:var(--ink,inherit);font-family:inherit;font-size:13px;font-weight:600;line-height:1;cursor:pointer;white-space:nowrap}' +
    '.portal-tour-btn:hover{border-color:var(--or,#a3b98a)!important}' +
    '.portal-tour-btn:focus-visible{outline:2px solid var(--or,#a3b98a);outline-offset:2px}' +
    '.portal-tour-btn i{display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;border-radius:999px;background:var(--or,#a3b98a);color:var(--on-or,#12161c);font-size:12px;font-weight:700;font-style:normal;line-height:1}' +
    '.portal-tour-btn b{font-weight:inherit}' +
    '@media (max-width:700px){.portal-tour-btn{padding:0 5px!important}.portal-tour-btn b{display:none}}';
  document.head.appendChild(css);

  function $(s, r) { try { return (r || document).querySelector(s); } catch (e) { return null; } }
  function $$(s, r) { try { return [].slice.call((r || document).querySelectorAll(s)); } catch (e) { return []; } }
  function txt(el) { return el ? el.textContent.replace(/\s+/g, ' ').trim() : ''; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function vis(el) {
    if (!el || !el.getClientRects || !el.getClientRects().length) return false;
    var r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden';
  }
  function list(items, and) { return items.length < 2 ? items.join('') : items.slice(0, -1).join(', ') + (items.length > 2 ? ',' : '') + ' ' + (and || 'and') + ' ' + items[items.length - 1]; }

  // ---- the page's parts ----
  function tabFor(k) { return $('.ptab[data-pane="' + k + '"]'); }
  function tabs() { return $$('.ptab[data-pane]').filter(function (t) { return !t.hidden && vis(t); }); }
  function tabBar() { var t = tabs()[0]; return t && t.parentElement; }
  function isOpen(k) { var t = tabFor(k), p = document.getElementById('pp-' + k); return !!((t && t.classList.contains('on')) || (p && p.classList.contains('on'))); }
  function openPane(k) { var t = tabFor(k); if (k && t && !isOpen(k)) t.click(); }
  function curPane() {
    var ts = $$('.ptab[data-pane]');
    for (var i = 0; i < ts.length; i++) if (isOpen(ts[i].getAttribute('data-pane'))) return ts[i].getAttribute('data-pane');
    return '';
  }
  // the right-side stages belong to a left tab: the order steps to How It Works, the listings to UC Listing Pages
  function paneOf(el) {
    if (Array.isArray(el)) el = el[0];
    if (!el || !el.closest) return '';
    if (el.closest('.pord')) return 'pilot';
    if (el.closest('.puc')) return 'how';
    if (el.closest('.psample')) return 'sample';
    var p = el.closest('[id^="pp-"]');
    return p ? p.id.slice(3) : '';
  }
  // an element whose own text matches, inside a scope (the smallest one wins)
  function byText(scope, sel, re) {
    var best = null;
    $$(sel, scope || document).forEach(function (el) { if (re.test(txt(el)) && (!best || best.contains(el))) best = el; });
    return best;
  }
  function brand() {
    var h = byText(document, 'h1,h2,h3,h4,.kick,b,strong', /Under Your Brand/i);
    return h && (h.closest('section,.sec,.card,li') || h);
  }
  function view1() { return $('.pord #oh-v1'); }
  function fset(name) {
    var re = new RegExp('^' + name + '$', 'i');
    return $$('.pord #oh-v1 fieldset').filter(function (f) { return re.test(txt(f.querySelector('legend'))); })[0] || null;
  }
  function pkgCards() { var p = $('.pord .oh-pks'); return p ? p : null; }
  function mlsCard() {
    var c = $('#pp-sample .mlp-card') || $('.psample .mlp-card'); if (c) return c;
    var off = $$('#pp-sample .dv-off, .psample .dv-off').filter(function (x) { return /MLS/i.test(txt(x)); })[0]; if (off) return off;
    var t = byText($('.psample'), 'b,strong,h3,span', /MLS-Ready Media Package/i);
    return t && (t.closest('a,[role="button"],.dv-c,.dv') || t);
  }
  function headerOf() { return $('#uch') || $('header'); }
  function menuBtn(scope) {
    scope = scope || headerOf();
    if (!scope) return null;
    return $$('button,a,[role="button"]', scope).filter(function (b) {
      return b.id !== 'portal-tour-btn' && (/^(☰\s*)?menu$/i.test(txt(b)) || /^menu$/i.test(b.getAttribute('aria-label') || ''));
    })[0] || null;
  }
  function both(a, b) { return function () { return [a(), b()].filter(Boolean); }; }
  // Step 1 of the order form must be the one showing for the form steps
  function form1() {
    var v = view1(); if (!v || !v.hidden) return;
    var li = $('.hsteps li.oh-step'); if (li) li.click();
  }

  // ---- names from the page ----
  function company() {
    var s = txt($('#uch .oh-sttl'));
    if (!s) { var m = /^(.*?)\s+Portal\b/i.exec(document.title); if (m) s = m[1]; }
    return s;
  }
  function portalName() { return txt($('#uch .oh-ttl')) || 'Company Portal'; }
  function tabNames() { return tabs().map(function (t) { return '<b>' + esc(txt(t)) + '</b>'; }); }
  function tabName(k, dflt) { return esc(txt(tabFor(k)) || dflt); }
  function pkgNames() { return $$('.pord .oh-pk .oh-nm').map(function (b) { return esc(txt(b)); }); }
  // Gregg's style (Dec 16): each name in single quotes, commas inside: 'See,' 'Read,' 'Know,' or 'Experience' the Land Package
  function quoted(names, conj) {
    return names.map(function (n, k) { return '&lsquo;' + n + (k < names.length - 1 && names.length > 2 ? ',' : '') + '&rsquo;'; })
      .reduce(function (s, q, k) { return k === 0 ? q : s + (k === names.length - 1 ? ' ' + conj + ' ' : ' ') + q; }, '');
  }
  function nSteps() { return $$('.hsteps li.oh-step').length || 6; }

  var STEPS = [
    { h: function () { var f = window.NV_AGENT && window.NV_AGENT.first; return 'Welcome to Your ' + esc(portalName()) + (f ? ', ' + esc(f) : ''); },
      x: function () {
        var c = company();
        return (c ? 'This is the private portal for <b>' + esc(c) + '</b>. ' : '') +
          'Order Land Intelligence Packages for a listing here, and your finished listing media and pages are delivered back here. ' +
          'This tour takes about a minute. Use Next and Back, or Skip tour to look around on your own.';
      } },
    { h: 'The Tabs', t: [tabBar, '.ptab[data-pane="pilot"]'],
      x: function () { var n = tabNames(); return (n.length ? list(n) + '. ' : '') + 'Click a tab to switch what shows on the page.'; } },
    { h: function () { return esc(txt($('#the-test h2')) || 'Six Steps to Your Listing'); }, pane: 'pilot', t: ['#the-test', '#pp-pilot .hsteps'],
      x: 'How a listing goes from the order form to live on your site. Click any step to open its details.' },
    { h: 'Delivered Under Your Brand', pane: 'pilot', t: [brand],
      x: 'Buyers see your brand. Novak|GS is credited only on the Contact tab and in the footer.' },
    { h: 'The Order Form', pane: 'pilot', prep: form1, t: ['.pord #oh-v1 .phead', '.pord #oh-v1', '.pord'],
      x: function () { return 'Order a Land Intelligence Package for a listing here, starting with Step 1 of ' + nSteps() + '. Prices update as you go.'; } },
    { h: 'Land Intelligence Package Comparison Chart', pane: 'pilot', prep: form1, t: ['.pord .oh-pdf', '[aria-label="Package comparison (PDF)"]'],
      x: 'A PDF with every feature in each Land Intelligence Package, side by side. Click it to open the PDF.' },
    { h: 'Pick a Land Intelligence Package', pane: 'pilot', prep: form1, t: [pkgCards, '.pord .oh-pk'],
      x: function () {
        var n = pkgNames();
        return (n.length ? 'Choose ' + quoted(n, 'or') + ' the Land Package. ' : '') + 'Hover over or tap the <b>&#9432;</b> beside a name to see what each Land Intelligence Package includes. Each shows its base price plus a rate for each acre.';
      } },
    { h: 'Add or Leave Out', pane: 'pilot', prep: form1, t: [function () { return fset('Add or Leave Out'); }, function () { var o = $('.pord #oh-o3d'); return o && o.closest('fieldset'); }],
      x: 'Add the 3D Interactive Parcel Map or Novak360&trade;, or take money off by leaving out &lsquo;See&rsquo; the Land Package or the ground-level photos.' },
    { h: 'Your Information and Property', pane: 'pilot', prep: form1,
      t: [function () { var a = fset('Your Information'), m = $('.pord #oh-v1 .oh-mapw'); return a && m ? [a, m] : null; }, function () { return fset('Property'); }, function () { return fset('Your Information'); }],
      x: 'Tell us who you are, then where the property is: the address, the parcel number, or a pin you drop on the map. Any one of them is enough.' },
    { h: function () { return 'Send, Then Steps 2&ndash;' + nSteps(); }, pane: 'pilot', prep: form1,
      t: [both(function () { return $('.pord #oh-v1 .oh-est'); }, function () { return $('.pord #oh-v1 .oh-sub'); }), '.pord .oh-sub', '#pp-pilot .hsteps'],
      x: function () {
        return 'Your estimated total shows here. Click <b>Send My Request</b> when you&rsquo;re done. Steps 2&ndash;' + nSteps() +
          ' then take you through the documents to sign, the flights, and delivery and review. Open any step from the list on the left.';
      } },
    { h: 'MLS-Ready Media Package', pane: 'sample', t: [mlsCard],
      x: function () { return 'In the <b>' + tabName('sample', 'Sample') + '</b> tab: every listing gets MLS-ready photos and videos, to download one at a time or all at once.'; } },
    { h: 'The Interactive Map', pane: 'sample', t: ['.psample .oh-show-h', '.psample .oh-show'],
      x: 'What buyers explore on your listing page, feature by feature: map layers, flight routes, photos and videos on the map, measuring tools, and more.' },
    { h: 'Your Listings', pane: 'how', t: ['.puc .uc-l', '.puc', '.ptab[data-pane="how"]'],
      x: function () { return 'Finished listings show up in the <b>' + tabName('how', 'UC Listing Pages') + '</b> tab, each with a link to its buyer-facing listing page.'; } },
    // agency admins only (the button is in the agent bar, functions/_lib/agents.js); skipped for everyone else
    { h: 'Your Team &amp; Listings', t: ['.nv-agent .nv-team'],
      x: 'As your agency&rsquo;s admin, click <b>Manage Team &amp; Listings</b> to see who has signed up, pick which listings each of your agents sees, or turn an agent off.' },
    { h: 'Menu', t: [menuBtn],
      x: 'Use <b>Menu</b> to get around the portal.' },
    { h: 'That&rsquo;s the Tour', soft: 1, t: ['#portal-tour-btn'],
      x: 'Click <b>Tour</b> at the top any time to see this again. Questions? Email <a href="mailto:info@novakgs.com">info@novakgs.com</a>.' }
  ];
  function val(v) { return typeof v === 'function' ? v() : v; }

  // each target is a selector or a function returning an element or a list of elements
  function cands(st) {
    return (st.t || []).map(function (s) { try { return typeof s === 'function' ? s() : $(s); } catch (e) { return null; } }).filter(Boolean);
  }
  function shown(c) {
    if (Array.isArray(c)) { var v = c.filter(vis); return v.length ? v : null; }
    return vis(c) ? c : null;
  }
  function find(st) { var c = cands(st); for (var i = 0; i < c.length; i++) { var s = shown(c[i]); if (s) return s; } return null; }
  function rectOf(t) {
    var a = Array.isArray(t) ? t : [t], L = 1e9, T = 1e9, R = -1e9, B = -1e9;
    a.forEach(function (el) { var r = el.getBoundingClientRect(); L = Math.min(L, r.left); T = Math.min(T, r.top); R = Math.max(R, r.right); B = Math.max(B, r.bottom); });
    return { left: L, top: T, right: R, bottom: B, width: R - L, height: B - T };
  }
  function paneFor(st) { return st.pane || (st.t ? paneOf(cands(st)[0]) : ''); }
  // open a step's tab, let the page's tab scripts lay it out (some run as observers, after the click), then go on
  function enter(st, cb) {
    openPane(paneFor(st));
    setTimeout(function () { if (st.prep) st.prep(); setTimeout(cb, 40); }, 40);
  }

  var ov, spot, card, steps = [], i = 0, home = '', homeStep = -1, busy = false;
  function build() {
    if (ov) return;
    var hd = headerOf();
    ov = document.createElement('div'); ov.id = 'ptour'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', 'Portal tour');
    ov.style.setProperty('--pt-font', getComputedStyle(hd || document.body).fontFamily);
    ov.innerHTML = '<div class="spot none"></div><div class="card"><div class="tn"></div><b class="tt"></b><div class="tx" aria-live="polite"></div>' +
      '<div class="tb2"><button type="button" class="skip">Skip tour</button><span></span><button type="button" class="back">Back</button><button type="button" class="next">Next</button></div></div>';
    document.body.appendChild(ov);
    spot = ov.querySelector('.spot'); card = ov.querySelector('.card');
    ov.querySelector('.skip').addEventListener('click', end);
    ov.querySelector('.back').addEventListener('click', function () { go(i - 1); });
    ov.querySelector('.next').addEventListener('click', next);
  }
  function on() { return !!(ov && ov.classList.contains('on')); }
  function next() { if (i >= steps.length - 1) end(); else go(i + 1); }
  function place() {
    if (!on() || !steps.length) return;
    var st = steps[i], el = st.t ? find(st) : null, W = innerWidth, H = innerHeight, M = 12;
    var cw = Math.min(350, W - 24);
    card.style.width = cw + 'px';
    var ch = card.offsetHeight, x, y;
    if (!el) {
      spot.classList.add('none');
      x = (W - cw) / 2; y = (H - ch) / 2;
    } else {
      var r = rectOf(el), P = 5;
      var L = Math.max(r.left - P, 2), T = Math.max(r.top - P, 2), R = Math.min(r.right + P, W - 2), B = Math.min(r.bottom + P, H - 2);
      spot.classList.remove('none');
      spot.style.left = L + 'px'; spot.style.top = T + 'px'; spot.style.width = Math.max(R - L, 0) + 'px'; spot.style.height = Math.max(B - T, 0) + 'px';
      // right, then left, then below, then above, then centred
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
    if (n < 0 || n >= steps.length) return;
    var dir = d || (n >= i ? 1 : -1);
    i = n;
    var st = steps[i];
    card.querySelector('.tn').textContent = (i + 1) + ' of ' + steps.length;
    card.querySelector('.tt').innerHTML = val(st.h);
    card.querySelector('.tx').innerHTML = val(st.x);
    ov.querySelector('.back').disabled = i === 0;
    ov.querySelector('.next').textContent = i === steps.length - 1 ? 'Done' : 'Next';
    enter(st, function () {
      if (steps[i] !== st || !on()) return;
      var el = st.t ? find(st) : null;
      // its target went away since the start: drop the step and move on in the same direction
      if (st.t && !el && !st.soft && steps.length > 1) { steps.splice(i, 1); go(Math.max(0, Math.min(dir > 0 ? i : i - 1, steps.length - 1)), dir); return; }
      if (el) {
        var first = Array.isArray(el) ? el[0] : el, r = rectOf(el);
        if (r.top < 0 || r.bottom > innerHeight) try { first.scrollIntoView({ block: r.height > innerHeight * 0.9 ? 'start' : 'center' }); } catch (e) {}
      }
      place();
    });
  }
  function start() {
    if (busy || on()) return;
    build();
    busy = true;
    home = curPane();
    var li = $('.hsteps li.oh-step.oh-on'); homeStep = li ? $$('.hsteps li.oh-step').indexOf(li) : -1;
    // dim the page while each tab is checked, so the tab switching is not seen
    card.style.visibility = 'hidden'; spot.classList.add('none'); ov.classList.add('on');
    var keep = [], k = 0;
    (function check() {
      if (k >= STEPS.length) {
        steps = keep;
        openPane(home);
        setTimeout(function () {
          busy = false; i = 0; card.style.visibility = '';
          go(0);
          var nb = ov.querySelector('.next'); if (nb) try { nb.focus({ preventScroll: true }); } catch (e) {}
        }, 40);
        return;
      }
      var st = STEPS[k++];
      if (!st.t || st.soft) { keep.push(st); check(); return; }
      enter(st, function () { if (find(st)) keep.push(st); check(); });
    })();
  }
  function end() {
    if (!on() || busy) return;
    ov.classList.remove('on');
    try { localStorage.setItem(KEY, '1'); } catch (e) {}
    openPane(home);
    var lis = $$('.hsteps li.oh-step');
    if (homeStep >= 0 && lis[homeStep] && !lis[homeStep].classList.contains('oh-on')) setTimeout(function () { lis[homeStep].click(); }, 40);
    var b = document.getElementById('portal-tour-btn'); if (b && vis(b)) try { b.focus({ preventScroll: true }); } catch (e) {}
  }
  window.addEventListener('resize', place);
  window.addEventListener('scroll', place, true);
  document.addEventListener('keydown', function (e) {
    if (!on()) return;
    if (busy) { if (e.key === 'Escape' || e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); } return; }
    if (e.key === 'Escape') end();
    else if (e.key === 'ArrowRight') next();
    else if (e.key === 'ArrowLeft') go(i - 1);
    else return;
    e.preventDefault(); e.stopPropagation();
  }, true);

  // ---- the Tour button, just before Menu (main header and the compact one) ----
  var COPY = ['height', 'font-family', 'font-size', 'font-weight', 'letter-spacing', 'text-transform', 'border-top-width', 'border-top-style', 'border-radius', 'color', 'background-color', 'border-top-color', 'box-shadow'];
  function syncBtn(b, menu) {
    if (!menu || !vis(menu)) return;
    var cs = getComputedStyle(menu);
    COPY.forEach(function (p) {
      var v = cs.getPropertyValue(p); if (!v) return;
      if (p === 'height') { if (parseFloat(v) > 0) b.style.height = v; return; }
      if (p.indexOf('border-top-') === 0) { var q = 'border-' + p.slice(11); if (p === 'border-top-style' && v === 'none') v = 'solid'; b.style.setProperty(q, v); return; }
      b.style.setProperty(p, v);
    });
    // Menu without a border of its own: keep a faint one so Tour still reads as a pill
    if (cs.borderTopStyle === 'none' || parseFloat(cs.borderTopWidth) === 0) { b.style.borderWidth = '1px'; b.style.borderColor = 'var(--edge2,rgba(127,127,127,.35))'; }
  }
  var btns = [];
  function addButton(scope, id) {
    if (!scope || document.getElementById(id)) return;
    var menu = menuBtn(scope);
    var where = menu ? menu.parentNode : ($('.oh-actr', scope) || $('.uch-act', scope));
    if (!where) return;
    var b = document.createElement('button');
    b.type = 'button'; b.id = id; b.className = 'portal-tour-btn';
    b.title = 'Take the tour'; b.setAttribute('aria-label', 'Take the tour of this portal');
    b.innerHTML = '<i aria-hidden="true">?</i><b>Tour</b>';
    b.addEventListener('click', start);
    where.insertBefore(b, menu || where.lastChild || null);
    btns.push([b, menu]);
    syncBtn(b, menu);
  }
  function syncAll() { btns.forEach(function (x) { syncBtn(x[0], x[1]); }); }
  function init() {
    addButton(headerOf(), 'portal-tour-btn');
    addButton($('#uch-mini'), 'portal-tour-btn-mini');
    // if the page's theme ever changes, Menu's colors change: copy them again once its transition is over
    if (window.MutationObserver) new MutationObserver(function () { setTimeout(syncAll, 30); setTimeout(syncAll, 450); })
      .observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class'] });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(syncAll);
    var seen = false; try { seen = localStorage.getItem(KEY) === '1'; } catch (e) {}
    if (!seen && !(window.matchMedia && matchMedia('(max-width:860px)').matches)) setTimeout(start, 1200);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
