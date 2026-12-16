/* Peaceful Waters portal, Card 2 "MLS-Ready Media Package" (Gregg, Dec 15): once the MLS-ready photos and videos
   are uploaded (hamele-26-244/mls/mls.json + downloads/mls/...), the card opens a panel to download them, one at a time
   or all at once. Until mls.json exists the card stays Coming Soon.
   Gregg, Dec 16: the card sits in the Sample tab's left pane, under the card descriptions (order-hub.js moves it there),
   and its wording is generic: it is the sample of what every listing gets. */
(function () {
  'use strict';
  var card = document.querySelector('#pp-sample .dv-off') || document.querySelector('.psample .dv-off'); if (!card) return;
  var JB = location.pathname.replace(/[^/]*$/, '');
  var test = new URLSearchParams(location.search).get('mlstest') === '1';
  var MAN = test ? '/client-order/mls-test.json' : JB + 'mls/mls.json';
  function u(p) { return /^\//.test(p) ? p : JB + p.split('/').map(encodeURIComponent).join('/'); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function sz(b) { return !b ? '' : b >= 1073741824 ? (b / 1073741824).toFixed(2) + ' GB' : b >= 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB'; }

  fetch(MAN, { cache: 'no-store', credentials: 'same-origin' }).then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (M) {
    var groups = (M.groups || []).filter(function (g) { return g.items && g.items.length; }); if (!groups.length) return;
    // Gregg, Dec 16: one set of photos and one of videos, not a separate folder per flight date. Groups of the same kind
    // are merged (a file listed twice shows once), and only the "All" ZIPs are offered when there are any.
    var byKind = {}, merged = [];
    groups.forEach(function (g) {
      var k = g.kind === 'video' ? 'video' : 'photo';
      if (!byKind[k]) { byKind[k] = { title: k === 'video' ? 'Videos' : 'Photos', kind: k, items: [], seen: {} }; merged.push(byKind[k]); }
      g.items.forEach(function (it) { var key = it.f.split('/').pop() + '|' + (it.b || ''); if (!byKind[k].seen[key]) { byKind[k].seen[key] = 1; byKind[k].items.push(it); } });
    });
    merged.sort(function (x, y) { return x.kind === y.kind ? 0 : x.kind === 'photo' ? -1 : 1; });
    groups = merged;
    if (M.zips && M.zips.length) { var all = M.zips.filter(function (z) { return /\ball\b/i.test(z.label || ''); }); if (all.length) M.zips = all; }
    var nPh = 0, nV = 0, first = null;
    groups.forEach(function (g) { if (g.kind === 'video') nV += g.items.length; else { nPh += g.items.length; if (!first && g.items[0].t) first = g.items[0]; } });

    var css = document.createElement('style');
    css.textContent =
      '.mlp-card{cursor:pointer!important;opacity:1!important}.mlp-card:hover{transform:translateY(-2px)!important}' +
      '.mlp-card .dv-i img{width:100%!important;height:100%!important;object-fit:cover!important;filter:none!important;opacity:1!important}' +
      '.mlp{position:fixed;inset:0;z-index:200;background:rgba(5,7,10,.72);display:flex;align-items:flex-start;justify-content:center;overflow:auto;padding:4vh 16px}' +
      '.mlp[hidden]{display:none}' +
      '.mlp-p{position:relative;width:100%;max-width:1080px;background:var(--panel,#12161c);color:var(--ink,#e9edf2);border:1px solid var(--edge,rgba(255,255,255,.14));border-radius:14px;padding:26px 28px 30px;box-shadow:0 20px 60px rgba(0,0,0,.35);font-family:\'Open Sans\',Helvetica,Arial,sans-serif}' +
      '.mlp-p h2,.mlp-p h3,.mlp-p button,.mlp-p a{font-family:inherit}' +
      '.mlp-x{position:absolute;top:14px;right:14px;background:var(--panel-solid,rgba(255,255,255,.08));color:var(--ink,#fff);border:1px solid var(--edge2,rgba(255,255,255,.25));border-radius:8px;padding:7px 12px;font-family:inherit;font-weight:600;font-size:13px;cursor:pointer}.mlp-x:hover{border-color:var(--or,#e8711a)}' +
      '.mlp h2{margin:2px 0 6px;font-size:24px}.mlp .mlp-k{margin:0;color:var(--or,#e8711a);font-weight:700;font-size:11px;letter-spacing:.14em;text-transform:uppercase}' +
      '.mlp .mlp-s{margin:0 0 16px;color:var(--muted,#aab3bf);font-size:15px;line-height:1.5}' +
      '.mlp-all{display:flex;flex-wrap:wrap;gap:10px;margin:0 0 8px}' +
      '.mlp-all a{display:inline-flex;flex-direction:column;gap:2px;padding:10px 16px;border-radius:10px;background:var(--or,#e8711a);color:var(--on-or,#12161c);text-decoration:none;font-weight:700;font-size:14px}' +
      '.mlp-all a span{font-weight:500;font-size:12px}.mlp-all a:hover{filter:brightness(1.08)}' +
      '.mlp h3{display:flex;align-items:baseline;gap:8px;margin:24px 0 10px;font-size:13px;letter-spacing:.08em;text-transform:uppercase}' +
      '.mlp h3 span{font-weight:500;letter-spacing:0;text-transform:none;color:var(--muted,#aab3bf)}' +
      '.mlp-g{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:10px}' +
      '.mlp-i{display:flex;flex-direction:column;border:1px solid var(--edge,rgba(255,255,255,.14));border-radius:10px;overflow:hidden;background:var(--panel-solid,#0d1015);color:inherit;text-decoration:none}' +
      '.mlp-i:hover{border-color:var(--or,#e8711a)}' +
      '.mlp-i .th{aspect-ratio:4/3;background:var(--hair,#1a1f26) center/cover no-repeat;display:grid;place-items:center}' +
      '.mlp-i .th svg{width:38px;height:38px;fill:var(--or,#e8711a)}' +
      '.mlp-i .nm{padding:7px 9px 0;font-size:12.5px;font-weight:600;word-break:break-all}' +
      '.mlp-i .dl{padding:2px 9px 8px;font-size:12px;color:var(--muted,#aab3bf)}' +
      '.mlp-n{margin:20px 0 0;color:var(--faint,#8a94a1);font-size:13px;line-height:1.5}.mlp-n a{color:var(--or,#e8711a)}' +
      '@media(max-width:600px){.mlp-p{padding:20px 16px 22px}.mlp-g{grid-template-columns:repeat(2,1fr)}}';
    document.head.appendChild(css);

    // the card: live, opens the panel
    card.classList.remove('dv-off'); card.classList.add('mlp-card'); card.removeAttribute('aria-disabled');
    card.setAttribute('role', 'button'); card.tabIndex = 0;
    var di = card.querySelector('.dv-i');
    if (di) { di.classList.remove('dv-w', 'dv-soon'); di.innerHTML = first ? '<img src="' + esc(u(first.t)) + '" alt="Sample MLS-ready aerial photo" loading="lazy" decoding="async">' : ''; }
    var parts = []; function pl(n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); } if (nPh) parts.push(pl(nPh, 'photo')); if (nV) parts.push(pl(nV, 'video'));
    var t = card.querySelector('.dv-t');
    if (t) {
      var sp = t.querySelector('span:not(.dv-b)'); if (sp) sp.textContent = 'Every photo sized and numbered to the MLS rules, with no logos or contact info, ready to upload. This sample: ' + parts.join(' and ') + '.';
      var dropSoon = function () { document.querySelectorAll('button,[role=button],li,a').forEach(function (bt) { if (!bt.closest('.psample') && bt !== card && /MLS-Ready Media Package/.test(bt.textContent) && bt.textContent.length < 120) { bt.querySelectorAll('em').forEach(function (e) { if (/Coming Soon/i.test(e.textContent)) e.remove(); }); } }); };
      dropSoon(); new MutationObserver(dropSoon).observe(document.body, { childList: true, subtree: true });
      var b = t.querySelector('.dv-b'); if (b) { b.classList.remove('dv-b-off'); b.innerHTML = 'Open the MLS Package &rarr;'; }
      // Gregg, Dec 16: the card's title reads "Sample MLS-Ready Media Package"
      var tb = t.querySelector('b,strong,h3'); if (tb && /^MLS-Ready/.test(tb.textContent.trim())) tb.textContent = 'Sample ' + tb.textContent.trim();
    }

    var h = '<div class="mlp-p" role="dialog" aria-modal="true" aria-label="MLS-Ready Media Package"><button type="button" class="mlp-x">Close</button>' +
      '<p class="mlp-k">Sample Listing</p><h2>MLS-Ready Media Package</h2>' +
      '<p class="mlp-s">Sized and numbered to the South Central Wisconsin MLS rules, with no logos or contact info. Download everything at once, or one file at a time.</p>';
    if (M.zips && M.zips.length) {
      h += '<div class="mlp-all">';
      M.zips.forEach(function (z) { h += '<a href="' + esc(u(z.f)) + '" download>' + esc(z.label) + '<span>ZIP, ' + sz(z.b) + '</span></a>'; });
      h += '</div>';
    }
    var VID = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>';
    groups.forEach(function (g) {
      h += '<h3>' + esc(g.title) + ' <span>' + g.items.length + (g.kind === 'video' ? ' video' : ' photo') + (g.items.length === 1 ? '' : 's') + '</span></h3><div class="mlp-g">';
      g.items.forEach(function (it) {
        var nm = it.f.split('/').pop();
        h += '<a class="mlp-i" href="' + esc(u(it.f)) + '" download="' + esc(nm) + '">' +
          '<span class="th"' + (it.t ? ' style="background-image:url(\'' + esc(u(it.t)) + '\')"' : '') + '>' + (it.t ? '' : VID) + '</span>' +
          '<span class="nm">' + esc(nm) + '</span><span class="dl">Download, ' + sz(it.b) + '</span></a>';
      });
      h += '</div>';
    });
    h += '<p class="mlp-n">Upload the photos in their numbered order. The rules these follow: <a href="/docs/mls-photo-video-rules.pdf" target="_blank" rel="noopener">SCWMLS Photo and Video Rules (PDF)</a>.</p></div>';
    var ov = document.createElement('div'); ov.className = 'mlp'; ov.hidden = true; ov.innerHTML = h;
    document.body.appendChild(ov);
    function open() { ov.hidden = false; document.documentElement.style.overflow = 'hidden'; ov.querySelector('.mlp-x').focus(); }
    function close() { ov.hidden = true; document.documentElement.style.overflow = ''; }
    card.addEventListener('click', function (e) { e.preventDefault(); open(); });
    card.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
    ov.querySelector('.mlp-x').addEventListener('click', close);
    ov.addEventListener('click', function (e) { if (e.target === ov) close(); });
    document.addEventListener('keydown', function (e) { if (!ov.hidden && e.key === 'Escape') close(); });
  }).catch(function () { /* not uploaded yet: the card stays Coming Soon */ });
})();
