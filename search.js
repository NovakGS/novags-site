/* Novak|GS site search (Gregg, Dec 22 2026: a search field in the header that works, e.g. 'land intelligence',
   and 'samples' takes the visitor to /samples/). Static site, so the index is /search-index.json, made by
   tools/search-index/build.py from the public pages only. Desktop: a field in the header with results under it.
   Phones (header at 960px and under): a Search button in the menu row that opens a full-width search sheet.
   Enter opens the top result when the search is that page's name; otherwise the /search/ page. */
(function () {
  var IDX = '/search-index.json?v=20261222b', data = null, loading = null;
  function load() {
    if (data) return Promise.resolve(data);
    if (!loading) loading = fetch(IDX).then(function (r) { return r.json(); }).then(function (j) {
      data = j.pages.map(function (p) {
        p._t = norm(p.t); p._k = norm(p.k); p._d = norm(p.d); p._h = norm(p.h); p._x = norm(p.x);
        return p;
      });
      return data;
    }).catch(function (e) { loading = null; throw e; });
    return loading;
  }
  function norm(s) { return ' ' + String(s || '').toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, ' ').trim() + ' '; }
  function stem(w) { return w.length > 4 && /s$/.test(w) && !/ss$/.test(w) ? w.replace(/(ies)$/, 'y').replace(/s$/, '') : w; }
  var STOP = { the: 1, a: 1, an: 1, and: 1, or: 1, of: 1, for: 1, to: 1, in: 1, on: 1, my: 1, i: 1, is: 1, with: 1 };
  function terms(q) { return norm(q).trim().split(' ').filter(function (w) { return w && !STOP[w]; }).map(stem); }
  function slug(u) { var a = u.split('/').filter(Boolean); return a.length ? a[a.length - 1].split('-').map(stem).join('-') : ''; }
  function count(hay, w) { var n = 0, i = hay.indexOf(' ' + w); while (i !== -1 && n < 8) { n++; i = hay.indexOf(' ' + w, i + 1); } return n; }

  function query(q) {
    var ts = terms(q), phrase = norm(q).trim();
    if (!ts.length || !data) return [];
    var res = [];
    data.forEach(function (p) {
      var s = 0, hit = 0;
      ts.forEach(function (w) {
        var t = count(p._t, w), k = count(p._k, w), h = count(p._h, w), d = count(p._d, w), x = count(p._x, w);
        if (t + k + h + d + x) hit++;
        s += t * 12 + k * 7 + Math.min(h, 3) * 4 + Math.min(d, 2) * 3 + Math.min(x, 8);
      });
      if (!hit) return;
      if (ts.length > 1 && phrase) {
        if (p._t.indexOf(' ' + phrase) !== -1) s += 30;
        else if (p._k.indexOf(' ' + phrase) !== -1) s += 18;
        if (p._h.indexOf(' ' + phrase) !== -1 || p._d.indexOf(' ' + phrase) !== -1) s += 8;
        if (p._x.indexOf(' ' + phrase) !== -1) s += 4;
      }
      s *= hit / ts.length; if (hit < ts.length) s *= .5;
      else {
        var tw = p._t.trim().split(' ').map(stem).filter(function (w) { return !STOP[w]; });
        if (tw.join(' ') === ts.join(' ')) s += 60;                       /* the page's title is the search */
        else s += 20 * ts.filter(function (w) { return tw.indexOf(w) !== -1; }).length / Math.max(tw.length, 1);
        if (slug(p.u) === ts.join('-')) s += p.u.split('/').filter(Boolean).length === 1 ? 60 : 20;                          /* /thermal/, /land-intelligence/, /samples/ */
      }
      res.push({ p: p, s: s, all: hit === ts.length });
    });
    res.sort(function (a, b) { return b.s - a.s || a.p.u.length - b.p.u.length; });
    return res.slice(0, 20);
  }
  /* Enter goes straight to the top result when the search is that page's name: its address (/thermal/,
     /land-intelligence/, /samples/) or its whole title. Anything else opens the results page. */
  function sure(q, r) {
    if (!r) return false; var ts = terms(q); if (!ts.length) return false;
    var tw = r.p._t.trim().split(' ').map(stem).filter(function (w) { return !STOP[w]; });
    return slug(r.p.u) === ts.join('-') || tw.join(' ') === ts.join(' ');
  }

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function snippet(p, q) {
    var ts = terms(q), src = p.d || '', low, at = -1;
    function find(t) { low = t.toLowerCase(); for (var i = 0; i < ts.length; i++) { var j = low.search(new RegExp('\\b' + ts[i].replace(/[^a-z0-9]/g, ''))); if (j !== -1) return j; } return -1; }
    at = find(src);
    /* the page's own description when it or the title matches; otherwise the sentence in the page that matches */
    if (at === -1 && p.x && !(src && ts.some(function (w) { return p._t.indexOf(' ' + w) !== -1; }))) {
      var j = find(p.x);
      if (j !== -1) { src = p.x; at = j; var dot = Math.max(p.x.lastIndexOf('. ', j), p.x.lastIndexOf('? ', j)); if (dot !== -1 && j - dot < 140) at = dot + 2 + 60; }
    }
    var out;
    if (src === p.d) out = src.length > 170 ? src.slice(0, 167).replace(/\s+\S*$/, '') + '…' : src;
    else { var st = Math.max(0, at - 60); st = st ? (p.x.charAt(st - 1) === ' ' ? st : p.x.indexOf(' ', st) + 1) : 0; out = (st ? '…' : '') + p.x.slice(st, st + 170).replace(/\s+\S*$/, '') + '…'; }
    out = esc(out);
    ts.forEach(function (w) { if (w.length > 1) out = out.replace(new RegExp('\\b(' + w.replace(/[^a-z0-9]/g, '') + '[a-z]*)', 'gi'), '<mark>$1</mark>'); });
    return out;
  }
  window.NGSearch = { load: load, query: query, sure: sure, snippet: snippet, esc: esc };

  var ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/></svg>';
  var CLOSE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';

  function init() {
    var f = document.querySelector('form.nav-search');
    if (!f || f.__ng) return; f.__ng = true;
    var inp = f.querySelector('input'), btn = f.querySelector('.ns-btn');
    var box = document.createElement('div'); box.className = 'ns-results'; box.id = 'ns-results'; box.hidden = true; box.setAttribute('role', 'listbox'); box.setAttribute('aria-label', 'Search results');
    var x = document.createElement('button'); x.type = 'button'; x.className = 'ns-close'; x.setAttribute('aria-label', 'Close search'); x.innerHTML = CLOSE;
    f.appendChild(x); f.appendChild(box);
    var phone = window.matchMedia('(max-width: 960px)'), cur = -1, last = [], q0 = '';

    function open() { f.classList.add('open'); document.documentElement.classList.add('ns-lock'); setTimeout(function () { inp.focus(); }, 30); load().catch(function () {}); }
    function close() { f.classList.remove('open'); document.documentElement.classList.remove('ns-lock'); box.hidden = true; inp.setAttribute('aria-expanded', 'false'); if (phone.matches) btn.focus(); }
    /* results sit under the field; fixed, because the header band clips anything that hangs below it */
    function place() {
      if (phone.matches) { box.style.top = box.style.right = ''; return; }
      var r = inp.getBoundingClientRect();
      box.style.top = Math.round(r.bottom + 12) + 'px';
      box.style.right = Math.max(16, Math.round(window.innerWidth - r.right)) + 'px';
    }
    window.addEventListener('resize', function () { if (!box.hidden) place(); });
    window.addEventListener('scroll', function () { if (!box.hidden && !phone.matches) place(); }, { passive: true });
    function items() { return box.querySelectorAll('a.ns-item'); }
    function mark(i) { var a = items(); cur = i; for (var k = 0; k < a.length; k++) a[k].setAttribute('aria-selected', k === i ? 'true' : 'false'); if (a[i]) a[i].scrollIntoView({ block: 'nearest' }); }
    function render() {
      var q = inp.value.trim(); q0 = q; cur = -1;
      if (!q) { box.hidden = true; inp.setAttribute('aria-expanded', 'false'); return; }
      load().then(function () {
        if (q !== inp.value.trim()) return;
        last = query(q);
        var h = '';
        if (!last.length) h = '<p class="ns-none">No pages match &ldquo;' + esc(q) + '&rdquo;. Try &lsquo;land intelligence&rsquo;, &lsquo;thermal&rsquo; or &lsquo;samples&rsquo;.</p>';
        last.slice(0, 6).forEach(function (r, i) {
          h += '<a class="ns-item" role="option" aria-selected="false" href="' + esc(r.p.u) + '"><b>' + esc(r.p.t) + '</b><span>' + snippet(r.p, q) + '</span></a>';
        });
        if (last.length) h += '<a class="ns-all" href="/search/?q=' + encodeURIComponent(q) + '">See All Results (' + last.length + ') ' + '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg></a>';
        box.innerHTML = h; box.hidden = false; place(); inp.setAttribute('aria-expanded', 'true');
      }).catch(function () { box.innerHTML = '<p class="ns-none">Search isn&rsquo;t available right now. Press Enter to try the search page.</p>'; box.hidden = false; place(); });
    }
    var tm; inp.addEventListener('input', function () { clearTimeout(tm); tm = setTimeout(render, 90); });
    inp.addEventListener('focus', function () { load().catch(function () {}); if (inp.value.trim()) render(); });
    inp.addEventListener('keydown', function (e) {
      var a = items();
      if (e.key === 'ArrowDown' && a.length) { e.preventDefault(); mark(Math.min(cur + 1, a.length - 1)); }
      else if (e.key === 'ArrowUp' && a.length) { e.preventDefault(); mark(Math.max(cur - 1, -1)); }
      else if (e.key === 'Escape') { if (phone.matches && f.classList.contains('open')) close(); else { box.hidden = true; inp.setAttribute('aria-expanded', 'false'); } }
    });
    f.addEventListener('submit', function (e) {
      if (phone.matches && !f.classList.contains('open')) { e.preventDefault(); open(); return; }
      var q = inp.value.trim();
      if (!q) { e.preventDefault(); inp.focus(); return; }
      var a = items();
      if (cur >= 0 && a[cur]) { e.preventDefault(); location.href = a[cur].href; return; }
      if (data) {
        var r = query(q);
        if (sure(q, r[0])) { e.preventDefault(); location.href = r[0].p.u; }
      }
    });
    x.addEventListener('click', close);
    document.addEventListener('click', function (e) { if (!f.contains(e.target) && !phone.matches) { box.hidden = true; inp.setAttribute('aria-expanded', 'false'); } });
    phone.addEventListener && phone.addEventListener('change', function () { if (!phone.matches) close(); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
