/* Novak|GS client page order hub: How It Works steps open in the right pane; Step 1 is the Requested Package/Service form. */
(function () {
  'use strict';
  var pilot = document.getElementById('pp-pilot');
  var stepsEl = pilot && pilot.querySelector('.hsteps');
  var CUR_PDF = '/land-intelligence/NovakGS_Land-Intelligence-Packages.pdf', CUR_THUMB = '/land-intelligence/comparison-thumb.webp';
  var HUB_BASE = (document.currentScript && document.currentScript.src) ? new URL('.', document.currentScript.src).href : '/client-order/';
  var main = document.querySelector('.pstage:not(.psample)');
  var sample = document.querySelector('.psample');
  if (!pilot || !stepsEl || !main) return;

  // UC Hunting Properties fonts and colors (Gregg, Dec 14): Open Sans, UCHP olive accent, brown in place of blue,
  // and UCHP's "New" green for status chips. Only colors and fonts change; map imagery and map-legend swatches stay as they are.
  (function () {
    if (!document.getElementById('uch')) return;
    var lk = document.createElement('link');
    lk.rel = 'stylesheet';
    lk.href = 'https://fonts.googleapis.com/css2?family=Open+Sans:wght@400;500;600;700;800&display=swap';
    document.head.appendChild(lk);
    var ORX = /#e8711a|#e8721c|#f4a261|#c25a0e|#b4520c/gi;
    function fixText(t) {
      t = t.replace(/var\(--or,\s*#e872?1[ac]\)/gi, 'var(--or)')
        .replace(/rgba\(\s*232\s*,\s*11[34]\s*,\s*2[68]\s*,\s*([\d.]+)\s*\)/g, 'rgba(var(--or-rgb),$1)')
        .replace(/rgba\(\s*244\s*,\s*162\s*,\s*97\s*,\s*([\d.]+)\s*\)/g, 'rgba(var(--or-rgb),$1)')
        .replace(/rgba\(\s*70\s*,\s*119\s*,\s*160\s*,\s*([\d.]+)\s*\)/g, 'rgba(var(--blue-rgb),$1)')
        .replace(/#4677a0/gi, 'var(--blue)')
        .replace(/#fdf1e9/gi, '#f1f4ec').replace(/#fff7f0/gi, '#f6f8f2')
        .replace(/'Roboto Mono',\s*Consolas,\s*monospace/g, "'Open Sans',Helvetica,Arial,sans-serif")
        .replace(/"Roboto Mono"|'Roboto Mono'|Roboto Mono/g, "'Open Sans'")
        .replace(/\bRoboto\b/g, "'Open Sans'");
      // text on an accent background follows the accent: white on the dark olive, near-black on the light olive
      t = t.replace(/\{([^{}]*)\}/g, function (m, d) {
        if (!/background(-color)?:\s*(#e8711a|#e8721c|var\(--or)/i.test(d)) return m;
        return '{' + d.replace(/(^|;)\s*color:\s*(#12161c|#fff|#ffffff)(\s*!important)?/gi, '$1color:var(--on-or)$3') + '}';
      });
      return t.replace(ORX, 'var(--or)');
    }
    [].forEach.call(document.querySelectorAll('style'), function (st) {
      if (st.id === 'oh-uc-theme') return;
      var t = st.textContent, n = fixText(t);
      if (n !== t) st.textContent = n;
    });
    [].forEach.call(document.querySelectorAll('[style]'), function (el) {
      if (el.closest('.viewer,.mkey,.stack,.leaflet-container')) return;
      var t = el.getAttribute('style'), n = fixText(t);
      if (n !== t) el.setAttribute('style', n);
    });
    [].forEach.call(document.querySelectorAll('svg [fill],svg [stroke]'), function (el) {
      if (el.closest('.viewer,.mkey,.stack,.leaflet-container')) return;
      ['fill', 'stroke'].forEach(function (a) { var v = el.getAttribute(a); if (v && ORX.test(v)) el.setAttribute(a, 'var(--or)'); ORX.lastIndex = 0; });
    });
    var st = document.createElement('style');
    st.id = 'oh-uc-theme';
    st.textContent =
      ':root{--or:#a3b98a;--or-rgb:163,185,138;--on-or:#12161c;--blue:#cb9865;--blue-rgb:203,152,101}' +
      'html[data-theme="light"]{--or:#556d3d;--or-rgb:85,109,61;--on-or:#fff;--blue:#734d26;--blue-rgb:115,77,38;--bg:#f4f4f4;--ink:#191919;--muted:#555555;--label:#4a4a4a;--faint:#6b6b6b;--panel:#ffffff;--panel-solid:#fafafa;--edge:rgba(25,25,25,.13);--hair:rgba(25,25,25,.08);--edge2:rgba(25,25,25,.22)}' +
      '[data-dark]{--or:#a3b98a;--or-rgb:163,185,138;--on-or:#12161c;--blue:#cb9865;--blue-rgb:203,152,101}' +
      '.hl-root,.hl-root button,.hl-root input,.hl-root select,.hl-root textarea{font-family:\'Open Sans\',Helvetica,Arial,sans-serif}' +
      '.uc-s{background:#319f59;color:#fff}' +
      // the page gives these cards fixed light backgrounds; in dark mode they need dark ones
      'html:not([data-theme="light"]) .smpi,html:not([data-theme="light"]) .smp-pdf a{background:var(--panel-solid);border-color:var(--edge)}' +
      'html:not([data-theme="light"]) .smpi{border-left-color:var(--or)}' +
      'html:not([data-theme="light"]) .smpi-ft{background:rgba(var(--or-rgb),.10);border-color:var(--or)}' +
      'html:not([data-theme="light"]) .smp-in .smp-pdf a{background:var(--panel-solid)}' +
      'html:not([data-theme="light"]) .soon{background:rgba(var(--or-rgb),.08)}' +
      'html:not([data-theme="light"]) .smpi span,html:not([data-theme="light"]) .smp-pdf span,html:not([data-theme="light"]) .soon,html:not([data-theme="light"]) .smpi-ft .ft-how{color:var(--muted)}' +
      'html:not([data-theme="light"]) .smpi-ft span,html:not([data-theme="light"]) .smpi-ft span strong,html:not([data-theme="light"]) .smpi-ft .ft-bold{color:var(--ink)}';
    document.head.appendChild(st);
    // the pricing note names the add-on column by its color, which is now green
    var tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), tn;
    while ((tn = tw.nextNode())) if (tn.nodeValue.indexOf('orange column') > -1) tn.nodeValue = tn.nodeValue.replace('orange column', 'green column');
  })();

  // Header: Travis's logos stay on the left, the Novak|GS logo moves to the right side,
  // and the pill reads as his company's private portal (Gregg, Dec 14)
  ['uch', 'uch-mini'].forEach(function (id) {
    var h = document.getElementById(id); if (!h) return;
    var x = h.querySelector('.uch-pair .uch-x'); if (x) x.remove();
    var nl = h.querySelector('.uch-pair .uch-nlogo'), act = h.querySelector('.uch-act');
    if (nl && act) { nl.classList.add('oh-nr'); act.insertBefore(nl, act.firstChild); }
    var pill = h.querySelector('.uch-t .for');
    if (pill) pill.innerHTML = '<i></i>Private Portal for UC Hunting Properties/United Country Midwest Lifestyle Properties';
  });

  // ---- prices: a base for each listing plus a rate for each acre ----
  var PK = [
    { key: 'see', name: 'See', full: 'Listing Media', base: 199, rate: 3.40 },
    { key: 'read', name: 'Read', full: 'Mapped & Measured', base: 499, rate: 5.00 },
    { key: 'know', name: 'Know', full: 'Acreage & Buildability', base: 649, rate: 5.50 },
    { key: 'exp', name: 'Experience', full: 'Recreation & Complete Land', base: 1049, rate: 10.00 }
  ];
  var P3D = { base: 149, rate: 4.50 };
  var NO_GROUND = 50;
  function priceOf(o, ac) { return Math.round(o.base + o.rate * ac); }
  function skipSee(ac) { return Math.round(priceOf(PK[0], ac) * 2 / 3); }
  function rateTxt(o) { return usd(o.base) + ' + $' + o.rate.toFixed(2) + '/acre'; }
  function acTxt(ac) { return (Math.round(ac * 100) / 100).toLocaleString('en-US') + ' acres'; }
  function usd(n) { return '$' + Math.round(n).toLocaleString('en-US'); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  // ---- features from the page's own package cards ----
  function features(name) {
    var card = null;
    document.querySelectorAll('.li-pk2 .pk').forEach(function (c) { var b = c.querySelector('.pkhead b'); if (b && b.textContent.trim().indexOf(name + ' ') === 0) card = c; });
    if (!card) return '';
    var base = card.querySelector('.pk-base'), lis = card.querySelectorAll('.pkf'), h = '';
    if (base) h += '<p class="oh-pb">' + esc(base.textContent.trim()) + '</p>';
    if (lis.length) {
      h += '<ul>';
      lis.forEach(function (f) { var c = f.querySelector('cite'); var t = f.cloneNode(true); t.querySelectorAll('cite,em').forEach(function (x) { x.remove(); });
        h += '<li><b>' + esc(t.textContent.trim()) + '</b>' + (c ? '<span>' + esc(c.textContent.trim()) + '</span>' : '') + '</li>'; });
      h += '</ul>';
    } else if (name === 'See') {
      h += '<ul>' + [
        ['Edited aerial photos', 'up to 25, MLS-compliant; 8 with the property lines marked'],
        ['Edited aerial video', '60\u201390 seconds, in MLS-compliant and branded versions'],
        ['Ground-level exterior photos', 'up to 10'],
        ['Raw aerial video clips', 'up to 5']
      ].map(function (r) { return '<li><b>' + esc(r[0]) + '</b><span>' + esc(r[1]) + '</span></li>'; }).join('') + '</ul>';
    } else {
      var sp = card.querySelector('.pk-t > span'); if (sp) h += '<p>' + esc(sp.textContent.trim()) + '</p>';
    }
    return h;
  }

  // ---- right-pane section ----
  var pord = document.createElement('section');
  pord.className = 'pstage pord';
  pord.setAttribute('aria-label', 'Order steps');
  pord.hidden = true;
  (sample || main).insertAdjacentElement('afterend', pord);

  var lis = [].slice.call(stepsEl.children).filter(function (x) { return x.tagName === 'LI'; });
  // Step 3 wording (Gregg, Dec 14)
  (function (li) {
    if (!li) return;
    var b = li.querySelector('b'), sp = li.querySelector('span');
    if (b) b.textContent = 'Flight(s)';
    if (sp) sp.innerHTML = 'I monitor weather to fly on the next best weather day possible.<br><br>&ldquo;Experience&rdquo; package includes a separate thermal flight, which will take place either same day or another day, about 2-3 hours after darkness.<br><br>You will be notified when the flights are complete.';
  })(lis[2]);
  // Step 4 wording (Gregg, Dec 14)
  (function (li) {
    if (!li) return;
    var b = li.querySelector('b'), sp = li.querySelector('span');
    if (b) b.textContent = 'Flights & Packages are Processed';
    if (sp) sp.innerHTML = 'Processing time increases with both size of property being flown and the level of resolution for the product. Higher-resolution products including 3D inspection-quality products may double processing time.<br><br>Generally, turnaround time for small to medium projects will be a week or less from flight to delivery. Larger parcels (75+ acres) will be about 2 weeks or less.';
  })(lis[3]);
  // Step 5 wording (Gregg, Dec 14)
  (function (li) {
    if (!li) return;
    var sp = li.querySelector('span');
    if (sp) sp.innerHTML = 'The package arrives via a link and password to your own page on novakgs.com. That page will have two components:<br><br>1) Your personal page with all data, quality checks, and files for your records. Both MLS-ready and full-resolution site media (aerial photographs, videos, etc.).<br><br>2) The link to the buyer/client-facing portion of the package. This is what your customers will use to explore the media and maps themselves, and will be hosted on Novak|GS servers-- saving you storage space and headache-- but accessible on your company\'s URL and under your website logos and branding.';
  })(lis[4]);
  var views = [];
  lis.forEach(function (li, i) {
    li.classList.add('oh-step');
    li.setAttribute('tabindex', '0');
    li.setAttribute('role', 'button');
    li.setAttribute('aria-controls', 'oh-v' + (i + 1));
    var v = document.createElement('div');
    v.className = 'oh-view'; v.id = 'oh-v' + (i + 1); v.hidden = true;
    if (i === 0) v.innerHTML = formHTML();
    else if (i === 1) v.innerHTML = accessHTML(li);
    else if (i === lis.length - 1 && document.getElementById('hosting')) {
      // last step: the hosting steps themselves, the same section the left pane's link opens
      var hb = li.querySelector('b'), hs = document.getElementById('hosting').cloneNode(true);
      hs.removeAttribute('id'); hs.querySelectorAll('[id]').forEach(function (x) { x.removeAttribute('id'); });
      hs.classList.add('oh-host');
      v.innerHTML = '<div class="phead"><div><p class="kick">Step ' + (i + 1) + ' of ' + lis.length + '</p><h1>' + esc(hb ? hb.textContent.trim() : '') + '</h1></div></div>';
      v.appendChild(hs);
    }
    else {
      var b = li.querySelector('b'), s = li.querySelector('span');
      v.innerHTML = '<div class="phead"><div><p class="kick">Step ' + (i + 1) + ' of ' + lis.length + '</p><h1>' + esc(b ? b.textContent.trim() : '') + '</h1></div></div>' +
        '<div class="oh-card"><p>' + (s ? s.innerHTML : '') + '</p></div>';
    }
    pord.appendChild(v); views.push(v);
    function open(e) { if (e && e.target.closest('a,button,input,select,textarea')) return; show(i, true); }
    li.addEventListener('click', open);
    li.addEventListener('keydown', function (e) { if ((e.key === 'Enter' || e.key === ' ') && e.target === li) { e.preventDefault(); show(i, true); } });
  });
  // Step 3: which flights each package includes, with Peaceful Waters thumbnails (Gregg, Dec 14)
  (function () {
    var card = views[2] && views[2].querySelector('.oh-card'); if (!card) return;
    var fig = function (src, alt, cap) { return '<figure class="oh-flf"><img src="' + src + '" alt="' + alt + '" width="1200" height="930" loading="lazy" decoding="async"><figcaption>' + cap + '</figcaption></figure>'; };
    var mapF = fig('img/pkg/map-t1.webp', 'Peaceful Waters daytime aerial map', 'Mapping Flight');
    var d = document.createElement('div');
    d.className = 'oh-fl';
    d.innerHTML =
      '<div class="oh-flr"><p class="oh-flh">See, Read, and Know Packages</p><div class="oh-flc">' + mapF + '</div></div>' +
      '<div class="oh-flr"><p class="oh-flh">Experience Package</p><div class="oh-flc">' + mapF +
      '<span class="oh-plus" aria-label="plus">+</span>' + fig('img/pkg/map-t3.webp', 'Peaceful Waters night thermal map', 'Thermal Flight') + '</div></div>';
    card.appendChild(d);
  })();
  // The hosting steps live in the last step's right pane, so the How It Works tab drops its own copy (Gregg, Dec 14)
  (function () {
    var hs = document.getElementById('hosting'), last = lis.length - 1;
    if (!hs || !views[last] || !views[last].querySelector('.oh-host')) return;
    hs.style.display = 'none';
    // capture on the window, so the page's own #hosting link handler (which leaves the steps) never runs
    window.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('a[href="#hosting"]');
      if (!a || !lis[last].contains(a)) return;
      e.preventDefault(); e.stopImmediatePropagation(); show(last, true);
    }, true);
  })();
  // What You Get: Gregg's wording, a picture of the customer page's Contact tab, and both media versions (Gregg, Dec 14)
  (function () {
    var sec = document.getElementById('delivered'); if (!sec) return;
    var p = sec.querySelector('p.body');
    if (p) {
      p.textContent = 'Your customer-facing package arrives branded using whichever branding/logos you choose, along with calls-to-action (CTA) buttons leading them directly to calling/texting or emailing you. Novak|GS information is completely absent from the customer-facing page except for some text-only information on the Contact tab as seen below.';
      var fig = document.createElement('figure');
      fig.className = 'oh-ctab';
      fig.innerHTML = '<img src="' + HUB_BASE + 'contact-tab.webp" width="392" height="687" loading="lazy" alt="The Contact tab of a customer page: the listing agent card with Call, Email, and Text buttons, and a text-only Property Mapping card for Novak Geospatial Solutions">' +
        '<figcaption>The Contact tab on a customer page</figcaption>';
      p.parentNode.insertBefore(fig, p.nextSibling);
    }
    sec.querySelectorAll('.card').forEach(function (c) {
      var t = c.querySelector('strong'), sp = c.querySelector('span');
      if (t && sp && /Aerial Photos and Video/i.test(t.textContent))
        sp.textContent = 'Edited aerial photos, ground-level exterior photos, and the aerial video play right in the browser, full size, with no app to install. Photos and videos are delivered in both MLS-compliant versions and full-resolution versions, for the listing gallery, social posts, and email.';
    });
  })();
  // No Intro tab: drop it and its pane, and open on the tab after it (Gregg, Dec 14)
  (function () {
    var t = document.querySelector('.ptab[data-pane="note"]'), pane = document.getElementById('pp-note');
    if (!t) return;
    var wasOn = t.classList.contains('on'), next = t.nextElementSibling;
    // hidden, not removed: the page's own tab script still looks the pane up by id
    t.hidden = true; t.style.display = 'none'; if (pane) pane.style.display = 'none';
    if (wasOn && next && next.click) next.click();
  })();
  // Founding Partner card: Novak|GS logo on top, "Prepared for", then Travis's two logos; no 40% line (Gregg, Dec 14)
  (function () {
    var card = document.querySelector('#founding-partners .fp'); if (!card) return;
    var pair = card.querySelector('.fp-pair');
    if (pair) {
      pair.querySelectorAll('.uch-x,.uch-nlogo').forEach(function (x) { x.remove(); });
      pair.setAttribute('aria-label', 'UC Hunting Properties and United Country Midwest Lifestyle Properties');
      var top = document.createElement('div');
      top.className = 'oh-prep';
      top.innerHTML = '<span class="oh-prep-n" role="img" aria-label="Novak Geospatial Solutions">' +
        '<picture class="ucb-w"><source srcset="/logo-dark-v2.webp" type="image/webp"><img src="/logo-dark-v2.png" alt="" width="1200" height="555"></picture>' +
        '<picture class="ucb-d"><source srcset="/logo-light-v2.webp" type="image/webp"><img src="/logo-light-v2.png" alt="" width="571" height="262"></picture></span>' +
        '<span class="oh-prep-t">Prepared For</span>';
      pair.parentNode.insertBefore(top, pair);
      pair.classList.add('oh-prep-pair');
    }
    card.querySelectorAll('p.fp-deal').forEach(function (d) { if (/40%/.test(d.textContent)) d.remove(); });
  })();
  // Peaceful Waters Listing tab: the customer-facing listing page is the large card on the left (Card 1),
  // the MLS-ready media (Card 2) and the 3D map (Card 3) stack on the right (Gregg, Dec 14)
  (function () {
    var g = sample && sample.querySelector('.dv-g'); if (!g || g.classList.contains('oh-flip')) return;
    var big = g.querySelector('a.dv-c[href*="/listings/"]'), mls = g.querySelector('.dv-off'), d3 = g.querySelector('.dv-ft'), sep = g.querySelector('.dv-sep');
    if (!big || !mls || !d3) return;
    g.classList.add('oh-flip'); big.classList.add('oh-big');
    [big, sep, mls, d3].forEach(function (n) { if (n) g.appendChild(n); });
    var bt = big.querySelector('.dv-t b'); if (bt) bt.textContent = 'Customer-Facing Listing Page';
    var hm = d3.querySelector('.dv-home'); if (hm) hm.textContent = hm.textContent.replace(/client-facing/i, 'customer-facing');
    var smp = document.querySelector('#pp-sample .smp'); if (!smp) return;
    var it = smp.querySelectorAll('.smpi'); if (it.length !== 3) return;
    var fix = function (el, from, to) { var t = el.querySelector(':scope > b'); if (t && t.firstChild) t.firstChild.nodeValue = t.firstChild.nodeValue.replace(from, to); };
    var txt = function (el, from, to) { var sp = el.querySelector(':scope > span'); if (sp) sp.innerHTML = sp.innerHTML.replace(from, to); };
    fix(it[1], /Card 2: Client-Facing/, 'Card 1: Customer-Facing'); txt(it[1], 'The second card opens', 'The large card on the left opens');
    fix(it[0], /Card 1:/, 'Card 2:'); txt(it[0], 'The first (top) card will take you', 'The top card on the right will take you');
    fix(it[2], /Card 3:/, 'Card 3:'); txt(it[2], 'The third card will open', 'The bottom card on the right will open');
    smp.insertBefore(it[1], it[0]);
    // The tab becomes "Sample"; each card shows its title only and opens on a click, closing any other (Gregg, Dec 14)
    var st = document.querySelector('.ptab[data-pane="sample"]'); if (st) st.textContent = 'Sample';
    var acc = smp.querySelectorAll('.smpi');
    var openOne = function (el) {
      acc.forEach(function (x) { var on = x === el && !x.classList.contains('oh-open'); x.classList.toggle('oh-open', on); var h = x.querySelector(':scope > b'); if (h) h.setAttribute('aria-expanded', on ? 'true' : 'false'); });
    };
    acc.forEach(function (x) {
      var h = x.querySelector(':scope > b'); if (!h) return;
      x.classList.add('oh-acc'); h.setAttribute('role', 'button'); h.setAttribute('tabindex', '0'); h.setAttribute('aria-expanded', 'false');
      h.addEventListener('click', function (e) { if (e.target.closest('a')) return; openOne(x); });
      h.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openOne(x); } });
    });
  })();
  // "Behind the Scenes & FAQ" becomes "UC Listing Pages": its content moves to the end of How It Works,
  // and its right pane lists every listing package delivered for the company, each linked (Gregg, Dec 14)
  (function () {
    var tab = document.querySelector('.ptab[data-pane="how"]'), how = document.getElementById('pp-how');
    if (!tab || !how || !document.querySelector('a[href="/listings/UCHP/peaceful-waters/"]')) return;
    while (how.firstChild) pilot.appendChild(how.firstChild);
    tab.textContent = 'UC Listing Pages';
    how.innerHTML = '<section class="sec"><p class="kick">UC Listing Pages</p><h2>Your Listing Pages</h2>' +
      '<p class="body">Every listing package delivered for UC Hunting Properties and United Country Midwest Lifestyle Properties is in the pane to the right, each with a link to its customer-facing listing page. New listings are added as they&rsquo;re finished.</p></section>';
    var L = [
      { name: 'Peaceful Waters', agent: 'Travis Hamele', where: 'Town of Caledonia, Columbia County', pkg: 'Complete Land Intelligence Package', ac: 'About 376 acres, 11 tax parcels',
        flown: 'Mapped December 3, 2026; thermal and deer count December 7, 2026', status: 'Live', note: 'Aerial photos and video added once they&rsquo;re shot',
        href: '/listings/UCHP/peaceful-waters/', img: 'img/deliv-client.webp' }
    ];
    var uc = document.createElement('section');
    uc.className = 'pstage puc'; uc.setAttribute('aria-label', 'UC listing pages'); uc.hidden = true;
    uc.innerHTML = '<div class="uc-w"><p class="kick">UC Hunting Properties &middot; United Country Midwest Lifestyle Properties</p><h1 class="uc-h">UC Listing Pages</h1>' +
      '<p class="uc-n">' + L.length + (L.length === 1 ? ' listing' : ' listings') + '</p><div class="uc-l">' +
      L.map(function (l) {
        return '<a class="uc-c" href="' + l.href + '" target="_blank" rel="noopener"><span class="uc-i"><img src="' + l.img + '" alt="The ' + l.name + ' listing page" loading="lazy" decoding="async"></span>' +
          '<span class="uc-t"><span class="uc-top"><b>' + l.name + '</b><em class="uc-s">' + l.status + '</em></span>' +
          (l.agent ? '<span class="uc-a"><i>Listing Agent:</i> ' + l.agent + '</span>' : '') +
          '<span class="uc-m">' + l.where + ' &middot; ' + l.ac + '</span><span class="uc-p">' + l.pkg + '</span>' +
          '<span class="uc-d">' + l.flown + '. ' + l.note + '.</span><span class="dv-b">Open the Listing Page &rarr;</span></span></a>';
      }).join('') +
      '<p class="uc-e">Your next listing will appear here once its package is delivered.</p></div></div>';
    (sample || main).insertAdjacentElement('afterend', uc);
    function syncUC() {
      var on = how.classList.contains('on');
      if (on) { main.hidden = true; if (sample) sample.hidden = true; uc.hidden = false; uc.scrollTop = 0; }
      else uc.hidden = true;
    }
    new MutationObserver(syncUC).observe(how, { attributes: true, attributeFilter: ['class'] });
    syncUC();
  })();
  var cur = 0;
  function show(i, user) {
    cur = i;
    lis.forEach(function (l, j) { l.classList.toggle('oh-on', j === i); l.setAttribute('aria-pressed', j === i); });
    views.forEach(function (v, j) { v.hidden = j !== i; });
    if (i === 0) initMap();
    if (i === 1) forProp();
    if (user) {
      var narrow = window.matchMedia('(max-width: 1000px)').matches;
      if (narrow) pord.scrollIntoView({ behavior: 'smooth', block: 'start' }); else pord.scrollTop = 0;
    }
  }
  function sync() {
    var on = pilot.classList.contains('on');
    if (on) { main.hidden = true; if (sample) sample.hidden = true; pord.hidden = false; show(cur, false); }
    else pord.hidden = true;
  }
  new MutationObserver(sync).observe(pilot, { attributes: true, attributeFilter: ['class'] });
  sync();

  // ---- link to the page's package comparison PDF, with a small picture of it ----
  // The current chart (See, Read, Know, Experience; Dec 13) lives with the Land Intelligence page on novakgs.com.
  // A client page published earlier can carry an older copy, so both the hub link and the page's own PDF bar point here.
  (function () {
    var r = document.querySelector('[aria-label="Package comparison (PDF)"]'); if (!r) return;
    r.querySelectorAll('a[href$=".pdf"]').forEach(function (a) { a.setAttribute('href', CUR_PDF); });
    r.querySelectorAll('img').forEach(function (i) { i.removeAttribute('srcset'); i.setAttribute('src', CUR_THUMB); });
  })();
  function pdfHTML() {
    var pic = '<img src="' + CUR_THUMB + '" alt="" loading="lazy">';
    return '<a class="oh-pdf" href="' + CUR_PDF + '" target="_blank" rel="noopener">' + pic +
      '<span><b>Package Comparison Chart</b><small>PDF &middot; Every feature in each package, side by side</small></span><em>Open the PDF</em></a>';
  }

  // ---- Step 1 form ----
  function formHTML() {
    var pk = PK.map(function (o) {
      return '<label class="oh-pk" data-k="' + o.key + '"><input type="radio" name="package" value="' + esc(o.name + ' (' + o.full + ')') + '" data-k="' + o.key + '" required>' +
        '<span class="oh-pkb"><span class="oh-pkn"><b class="oh-nm" tabindex="0" aria-describedby="oh-pop-' + o.key + '">' + o.name + '</b><i class="oh-i" aria-hidden="true">i</i></span>' +
        '<span class="oh-pkf">' + esc(o.full) + (o.key === 'exp' ? ' <em>3D included</em>' : '') + '</span>' +
        '<span class="oh-pkp" data-k="' + o.key + '">' + rateTxt(o) + '</span></span>' +
        '<span class="oh-pop" id="oh-pop-' + o.key + '" role="tooltip"><strong>' + o.name + ': ' + esc(o.full) + '</strong>' + features(o.name) +
        (o.key === 'exp' ? '<p class="oh-pb">The 3D Interactive Parcel Map is included.</p>' : '') + '</span></label>';
    }).join('');
    var chip = function (name, vals) { return vals.map(function (v) { return '<label class="oh-chip"><input type="radio" name="' + name + '" value="' + esc(v) + '"><span>' + esc(v) + '</span></label>'; }).join(''); };
    return '<div class="phead"><div><p class="kick">Step 1 of ' + lis.length + '</p><h1>Requested Package/Service</h1>' +
      '<p class="sub">Pick the package for this listing and fill in what you know about the property. Prices update as you go.</p></div></div>' +
      '<form class="oh-form" novalidate>' +
      '<fieldset class="oh-fs"><legend>Your Information</legend><div class="oh-g2">' +
        '<label class="oh-f"><span>Name <i>*</i></span><input name="name" autocomplete="name" required></label>' +
        '<label class="oh-f"><span>Company/Business Name</span><input name="company" autocomplete="organization"></label>' +
        '<label class="oh-f"><span>Phone</span><input name="phone" type="tel" autocomplete="tel"></label>' +
        '<label class="oh-f"><span>Email <i>*</i></span><input name="email" type="email" autocomplete="email" required></label>' +
      '</div></fieldset>' +
      '<fieldset class="oh-fs"><legend>Property</legend><p class="oh-help">Give at least one: the address or location, the parcel number, or a pin on the map.</p><div class="oh-g2">' +
        '<label class="oh-f"><span>Address or location</span><input name="address" placeholder="Street address, or road and town"></label>' +
        '<label class="oh-f"><span>Parcel number</span><input name="parcel"></label></div>' +
        '<div class="oh-mapw"><div class="oh-maph"><span>GPS mark: tap the map to drop a pin</span><button type="button" class="oh-lnk" id="oh-clr" hidden>Clear the pin</button></div><div id="oh-map" class="oh-map" aria-label="Map for dropping a pin on the property"></div><p class="oh-pin" id="oh-pin">No pin yet.</p>' +
        '<input type="hidden" name="lat"><input type="hidden" name="lng"></div>' +
        '<div class="oh-g3">' +
        '<label class="oh-f"><span>Total acres</span><input name="acres" inputmode="decimal" placeholder="e.g. 80"></label>' +
        '<label class="oh-f"><span>Approximate listing price</span><input name="listPrice" inputmode="numeric" placeholder="$"></label>' +
        '<label class="oh-f"><span>Target listing date</span><input name="listDate" type="date"></label></div>' +
        '<div class="oh-f"><span>Current listing status</span><div class="oh-chips">' + chip('listStatus', ['Coming Soon', 'Active', 'Prospective']) + '</div></div>' +
        '<div class="oh-f"><span>Property type</span><div class="oh-chips">' + chip('propertyType', ['Farm', 'Recreation/Hunting', 'Commercial', 'Lots/Development', 'Home/Structure on Acreage', 'Other']) + '</div>' +
        '<input name="propertyTypeOther" class="oh-other" placeholder="Describe the property type" hidden></div>' +
        '<label class="oh-f"><span>Anything else I should know?</span><textarea name="notes" rows="3"></textarea></label>' +
      '</fieldset>' +
      '<fieldset class="oh-fs"><legend>Package</legend>' + pdfHTML() + '<p class="oh-help">Hover over or tap a package name to see what it includes.</p><div class="oh-pks">' + pk + '</div></fieldset>' +
      '<fieldset class="oh-fs"><legend>Add or Leave Out</legend>' +
        '<label class="oh-opt" id="oh-o3d"><input type="checkbox" name="addOn3d" value="1" disabled><span><b>3D Interactive Parcel Map</b><small class="oh-o3dn">Pick See, Read, or Know to add it. Experience already includes it.</small></span><em class="oh-op" id="oh-p3d"></em></label>' +
        '<label class="oh-opt" id="oh-osee"><input type="checkbox" name="skipSee" value="1" disabled><span><b>Leave out See (Listing Media)</b><small>For a listing where someone else is already shooting the basic aerials. Works with Read, Know, or Experience.</small></span><em class="oh-op" id="oh-psee">&minus; 67% of &quot;See&quot; Package</em></label>' +
        '<label class="oh-opt" id="oh-ognd"><input type="checkbox" name="noGroundPhotos" value="1"><span><b>No ground-level photos</b><small>Can&rsquo;t be combined with leaving out See.</small></span><em class="oh-op">&minus;$50</em></label>' +
      '</fieldset>' +
      '<fieldset class="oh-fs"><legend>Land Access Consent</legend><p class="oh-help">These go on the Land Access Consent for this property.</p>' +
        '<label class="oh-f"><span>Landowner</span><input name="landowner" autocomplete="off"></label>' +
        '<label class="oh-opt"><input type="checkbox" name="notifyBeforeVisits" value="1"><span><b>Notify before any trips to the land</b><small>Check this if the realtor or the owner wants a heads-up before each visit.</small></span></label>' +
        '<div class="oh-f"><span>Access notes</span>' +
          '<p class="oh-help">Use this space for land access, codes, gates, things you want featured prominently, things you want left out of the pictures, hazards, and the name and phone of who to contact before visits.</p>' +
          '<textarea name="accessNotes" rows="6"></textarea>' +
          '<label class="oh-na"><input type="checkbox" name="notesNA" value="1"><span>N/A</span></label></div>' +
      '</fieldset>' +
      '<input type="hidden" name="estimate"><div class="oh-hp" aria-hidden="true"><label>Website <input name="website" tabindex="-1" autocomplete="off"></label></div>' +
      '<div class="oh-est" aria-live="polite"><div class="oh-estl" id="oh-estl"></div><div class="oh-estt"><span>Estimated Total, Before Discounts</span><b id="oh-tot">&mdash;</b></div>' +
        '<p class="oh-estn">This estimate is before any discount we&rsquo;ve already agreed on. Each package is a base price plus a rate for each acre. Your final price, with any agreed discount applied, comes on the Scope of Work and Quote in Step 2.</p></div>' +
      '<p class="oh-err" id="oh-err" role="alert" hidden></p>' +
      '<div class="oh-sub"><button type="submit" class="btn-or">Send My Request</button></div>' +
      '</form><div class="oh-done" hidden></div>';
  }

  var form = pord.querySelector('.oh-form');
  var done = pord.querySelector('.oh-done');
  var f = form.elements;
  function acres() { var a = parseFloat(String(f.acres.value).replace(/,/g, '')); return a > 0 ? a : 0; }
  function pick() { var r = form.querySelector('input[name=package]:checked'); return r ? PK.filter(function (o) { return o.key === r.dataset.k; })[0] : null; }
  function update() {
    var ac = acres(), p = pick(), lines = [], tot = 0;
    form.querySelectorAll('.oh-pk').forEach(function (l) { l.classList.toggle('on', !!(p && p.key === l.dataset.k)); });
    PK.forEach(function (o) { var el = form.querySelector('.oh-pkp[data-k=' + o.key + ']'); el.textContent = ac ? usd(priceOf(o, ac)) : rateTxt(o); });
    var is3dIncl = p && p.key === 'exp';
    f.addOn3d.disabled = !p || is3dIncl; if (is3dIncl) f.addOn3d.checked = true; else if (!p) f.addOn3d.checked = false;
    if (p && !is3dIncl && f.addOn3d.dataset.wasIncl) { f.addOn3d.checked = false; }
    f.addOn3d.dataset.wasIncl = is3dIncl ? '1' : '';
    pord.querySelector('#oh-o3d').classList.toggle('dis', f.addOn3d.disabled);
    pord.querySelector('.oh-o3dn').textContent = is3dIncl ? 'Included with Experience.' : p ? 'The whole property as a true-to-scale 3D model buyers can fly around and measure.' : 'Pick See, Read, or Know to add it. Experience already includes it.';
    pord.querySelector('#oh-psee').innerHTML = ac ? '&minus;' + usd(skipSee(ac)) : '&minus; 67% of &quot;See&quot; Package';
    pord.querySelector('#oh-p3d').textContent = is3dIncl ? 'Included' : ac ? '+' + usd(priceOf(P3D, ac)) : '+' + rateTxt(P3D);
    f.skipSee.disabled = !p || p.key === 'see'; if (f.skipSee.disabled) f.skipSee.checked = false;
    pord.querySelector('#oh-osee').classList.toggle('dis', f.skipSee.disabled);
    f.noGroundPhotos.disabled = f.skipSee.checked; if (f.skipSee.checked) f.noGroundPhotos.checked = false;
    pord.querySelector('#oh-ognd').classList.toggle('dis', f.noGroundPhotos.disabled);
    f.propertyTypeOther.hidden = !(form.querySelector('input[name=propertyType]:checked') || {}).value || form.querySelector('input[name=propertyType]:checked').value !== 'Other';
    if (p && ac) {
      var pp = priceOf(p, ac); tot += pp;
      lines.push([p.name + ': ' + p.full + ' <small>' + acTxt(ac) + ' at ' + rateTxt(p) + '</small>', usd(pp)]);
      if (is3dIncl) lines.push(['3D Interactive Parcel Map', 'Included']);
      else if (f.addOn3d.checked) { var a3 = priceOf(P3D, ac); tot += a3; lines.push(['3D Interactive Parcel Map', '+' + usd(a3)]); }
      if (f.skipSee.checked) { var ss = skipSee(ac); tot -= ss; lines.push(['Leave out See', '&minus;' + usd(ss)]); }
      if (f.noGroundPhotos.checked) { tot -= NO_GROUND; lines.push(['No ground-level photos', '&minus;' + usd(NO_GROUND)]); }
      pord.querySelector('#oh-tot').textContent = usd(tot);
      f.estimate.value = usd(tot);
    } else {
      pord.querySelector('#oh-tot').innerHTML = '&mdash;';
      f.estimate.value = '';
      lines.push([!p && !ac ? 'Pick a package and enter total acres to see the estimate.' : !p ? 'Pick a package to see the estimate.' : 'Enter total acres to see the estimate.', '']);
    }
    pord.querySelector('#oh-estl').innerHTML = lines.map(function (l) { return '<div><span>' + l[0] + '</span><em>' + l[1] + '</em></div>'; }).join('');
  }
  form.addEventListener('input', update); form.addEventListener('change', update); update();
  f.notesNA.addEventListener('change', function () { f.accessNotes.disabled = this.checked; if (this.checked) f.accessNotes.value = ''; });

  // pop-ups: hover on devices with a mouse, tap/click toggles anywhere
  form.querySelectorAll('.oh-nm, .oh-i').forEach(function (n) {
    n.addEventListener('click', function (e) {
      var pop = n.closest('.oh-pk').querySelector('.oh-pop'), was = pop.classList.contains('open');
      form.querySelectorAll('.oh-pop.open').forEach(function (x) { x.classList.remove('open'); });
      if (!was) pop.classList.add('open');
    });
  });
  document.addEventListener('click', function (e) { if (!e.target.closest('.oh-pk')) form.querySelectorAll('.oh-pop.open').forEach(function (x) { x.classList.remove('open'); }); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') form.querySelectorAll('.oh-pop.open').forEach(function (x) { x.classList.remove('open'); }); });

  // ---- map inlay (Leaflet, loaded the first time Step 1 shows) ----
  var map = null, pin = null, mapLoading = false;
  function initMap() {
    if (map) { setTimeout(function () { map.invalidateSize(); }, 50); return; }
    if (mapLoading) return; mapLoading = true;
    var css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css'; document.head.appendChild(css);
    var s = document.createElement('script'); s.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
    s.onload = function () {
      var L = window.L;
      map = L.map('oh-map', { scrollWheelZoom: true, dragging: !L.Browser.mobile }).setView([43.1, -89.4], 8);
      var img = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, attribution: 'Imagery &copy; Esri' });
      var road = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap contributors' });
      road.addTo(map);
      L.control.layers({ 'Streets': road, 'Aerial': img }, null, { position: 'topright' }).addTo(map);
      map.on('click', function (e) { setPin(e.latlng.lat, e.latlng.lng); });
      setTimeout(function () { map.invalidateSize(); }, 80);
    };
    s.onerror = function () { pord.querySelector('#oh-map').innerHTML = '<p class="oh-pin">The map couldn&rsquo;t load. Use the address or parcel number instead.</p>'; };
    document.head.appendChild(s);
  }
  function setPin(lat, lng) {
    var L = window.L;
    if (pin) pin.setLatLng([lat, lng]); else pin = L.circleMarker([lat, lng], { radius: 9, color: '#fff', weight: 3, fillColor: (getComputedStyle(document.documentElement).getPropertyValue('--or').trim() || '#e8711a'), fillOpacity: 1 }).addTo(map);
    f.lat.value = lat.toFixed(6); f.lng.value = lng.toFixed(6);
    pord.querySelector('#oh-pin').textContent = 'Pin at ' + lat.toFixed(5) + ', ' + lng.toFixed(5);
    pord.querySelector('#oh-clr').hidden = false;
  }
  pord.querySelector('#oh-clr').addEventListener('click', function () {
    if (pin) { map.removeLayer(pin); pin = null; }
    f.lat.value = ''; f.lng.value = ''; pord.querySelector('#oh-pin').textContent = 'No pin yet.'; this.hidden = true;
  });

  // ---- send ----
  var err = pord.querySelector('#oh-err');
  function fail(msg, el) { err.textContent = msg; err.hidden = false; if (el && el.focus) el.focus(); }
  form.addEventListener('submit', function (e) {
    e.preventDefault(); err.hidden = true;
    if (!pick()) return fail('Please pick a package.', form.querySelector('input[name=package]'));
    if (!f.name.value.trim()) return fail('Please add your name.', f.name);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.value.trim())) return fail('Please add a valid email.', f.email);
    if (!f.address.value.trim() && !f.parcel.value.trim() && !f.lat.value) return fail('Please add the property address, a parcel number, or drop a pin on the map.', f.address);
    if (f.acres.value.trim() && !acres()) return fail('Please enter total acres as a number.', f.acres);
    var btn = form.querySelector('button[type=submit]'); btn.disabled = true; btn.textContent = 'Sending...';
    var fd = new FormData(form);
    fetch('_order', { method: 'POST', body: fd, credentials: 'same-origin' }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { r: r, j: j }; }); })
      .then(function (x) {
        if (!x.r.ok || !x.j.ok) throw new Error(x.j.error || 'Something went wrong. Please try again, or call or text (608) 820-0224.');
        var p = pick();
        rememberReq(f.address.value || (f.parcel.value ? 'Parcel ' + f.parcel.value : 'Map pin ' + f.lat.value + ', ' + f.lng.value), p.name + ': ' + p.full, x.j.ref || '');
        done.innerHTML = '<div class="oh-card oh-thx"><h2>Thanks, your request is in.</h2><p>I&rsquo;ll be in touch soon.</p>' +
          '<p class="oh-sum"><b>' + esc(p.name + ': ' + p.full) + '</b>' + (f.estimate.value ? ' &middot; estimate ' + esc(f.estimate.value) : '') + '<br>' +
          esc(f.address.value || (f.parcel.value ? 'Parcel ' + f.parcel.value : 'Map pin ' + f.lat.value + ', ' + f.lng.value)) + '</p>' +
          (x.j.preview ? '<p class="oh-prev">Preview only: nothing was sent.</p>' + (x.j.lines ? '<div class="oh-sum" style="text-align:left;margin-top:10px"><b>What you would get (SharePoint row and alert email):</b><br>' + x.j.lines.map(function (l) { return esc(l[0]) + ': ' + esc(l[1]); }).join('<br>') + '</div>' : '') : '') +
          '<div class="oh-next"><button type="button" class="btn-or oh-go2">Next: Step 2</button><button type="button" class="btn-ol oh-again">Start Another Request</button></div></div>';
        form.hidden = true; done.hidden = false; pord.scrollTop = 0; done.scrollIntoView({ block: 'nearest' });
        done.querySelector('.oh-go2').addEventListener('click', function () { show(1, true); });
        done.querySelector('.oh-again').addEventListener('click', function () { form.reset(); if (pin) { map.removeLayer(pin); pin = null; } pord.querySelector('#oh-pin').textContent = 'No pin yet.'; pord.querySelector('#oh-clr').hidden = true; f.accessNotes.disabled = false; update(); done.hidden = true; form.hidden = false; });
      })
      .catch(function (ex) { fail(ex.message); })
      .then(function () { btn.disabled = false; btn.textContent = 'Send My Request'; });
  });
  // ---- Step 2: what happens after the request (Gregg's words, Dec 14) ----
  function accessHTML(li) {
    var b = li.querySelector('b');
    return '<div class="phead"><div><p class="kick">Step 2 of ' + lis.length + '</p><h1>' + esc(b ? b.textContent.trim() : '') + '</h1></div></div>' +
      '<div class="oh-card oh-s2"><p>Once reviewed, you will receive an email requesting your electronic signature:</p><ul>' +
        '<li>granting access to the land for the drone flights</li>' +
        '<li>reviewing the Scope of Work (SOW) and final quote</li>' +
        '<li>once signed, the flights will be scheduled (Step 3)</li>' +
      '</ul><h3 class="oh-pt">Payment Timeline</h3>' +
      '<p>Projects can be cancelled at no charge any time before the first flight. If a project is cancelled after flights have been flown, a partial refund is issued, less the cost of the flight time and travel already completed. Otherwise, payment is due at delivery and final review (Step 5), when an invoice will be sent.</p></div>';
  }
  var REQ_KEY = 'ohReq:' + location.pathname;
  function rememberReq(where, pkg, ref) { try { sessionStorage.setItem(REQ_KEY, JSON.stringify({ where: where, pkg: pkg, ref: ref })); } catch (e) {} }
  function forProp() {}
})();

/* show Travis's Pricing tab with the 15% Founding Partner discount applied. */
(function () {
  var D = 0.85;
  var R = [[199, 3.40], [499, 5.00], [649, 5.50], [1049, 10.00], [149, 4.50]];
  function money(n, cents) {
    return '$' + (cents ? n.toFixed(n % 1 ? (Math.round(n * 100) % 1 ? 3 : 2) : 0) : Math.round(n).toLocaleString('en-US'));
  }
  function exact(n) { var s = (Math.round(n * 1000) / 1000).toString(); var p = s.split('.'); if (p[1] && p[1].length === 1) s += '0'; return '$' + Number(p[0]).toLocaleString('en-US') + (p[1] ? '.' + (p[1].length === 1 ? p[1] + '0' : p[1]) : ''); }
  function cell(now, was) { return '<b class="fp-now">' + now + '</b><s class="fp-std">' + was + '</s>'; }
  function run() {
    var t = document.querySelector('table.prt2');
    if (!t || t.getAttribute('data-fp')) return;
    t.setAttribute('data-fp', '1');
    var st = document.createElement('style');
    st.textContent = 'table.prt2 .fp-now{font-weight:700}table.prt2 .fp-std{display:block;font-size:.72em;font-weight:400;color:#8a8f98;margin-top:1px}' +
      '.fp-note{display:inline-block;background:rgba(var(--or-rgb,232,113,26),.12);border-left:3px solid var(--or,#e8711a);padding:6px 10px;border-radius:4px}';
    document.head.appendChild(st);
    var th = t.querySelector('thead th small') || t.querySelector('th small');
    if (th) th.textContent = '(Founding Partner price, exact acreage)';
    var rows = t.querySelectorAll('tbody tr');
    var rate = 0;
    for (var i = 0; i < rows.length; i++) {
      var tds = [].slice.call(rows[i].querySelectorAll('td'));
      var lab = rows[i].querySelector('th');
      if (lab && tds.length === 5) tds.unshift(lab);
      if (tds.length < 6) continue;
      if (rows[i].classList.contains('prt-rate')) {
        for (var c = 0; c < 5; c++) {
          var v = R[c][rate];
          var pre = rate ? '+' : '';
          tds[c + 1].innerHTML = cell(pre + exact(v * D), pre + (rate ? '$' + v.toFixed(2) : exact(v)));
        }
        rate++;
        continue;
      }
      var ac = parseFloat((tds[0].textContent || '').replace(/[^0-9.]/g, ''));
      if (!ac) continue;
      for (var k = 0; k < 5; k++) {
        var s = R[k][0] + R[k][1] * ac;
        tds[k + 1].innerHTML = cell('$' + Math.round(s * D).toLocaleString('en-US'), '$' + Math.round(s).toLocaleString('en-US'));
      }
    }
    var cap = document.querySelector('.licap');
    if (cap) cap.innerHTML = '<b>Value Listing Cap:</b> with your discount, no package costs more than 0.51% of the listing price (0.6% at standard prices).';
    var sec = t.closest('section') || document;
    var notes = sec.querySelectorAll('p.body span');
    for (var j = 0; j < notes.length; j++) {
      if (/standard prices, before your Founding Partner discount/.test(notes[j].textContent)) {
        notes[j].innerHTML = '<b>Prices shown include your 15% Founding Partner discount.</b> The discount applies company-wide, to every UC Hunting Properties and United Country Midwest Lifestyle Properties listing, through the end of 2027. Standard prices are shown struck through below each price.';
      }
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run();
})();
