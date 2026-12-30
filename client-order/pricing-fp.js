/* show Travis's Pricing tab with the 15% Founding Partner discount applied. */
(function () {
  var D = 0.85;
  window.NV_FP_D = D;   // the Novak360 price (novak360-pricing.js) takes the same discount
  var R = [[199, 3.40], [449, 4.75], [649, 6.75], [799, 8.50], [149, 4.50]];
  function money(n, cents) {
    return '$' + (cents ? n.toFixed(n % 1 ? (Math.round(n * 100) % 1 ? 3 : 2) : 0) : Math.round(n).toLocaleString('en-US'));
  }
  function exact(n) { var s = (Math.round(n * 1000) / 1000).toString(); var p = s.split('.'); if (p[1] && p[1].length === 1) s += '0'; return '$' + Number(p[0]).toLocaleString('en-US') + (p[1] ? '.' + (p[1].length === 1 ? p[1] + '0' : p[1]) : ''); }
  // Founding Partner prices round down to whole cents (Gregg, Dec 15): $5.50 becomes $4.67, $4.50 becomes $3.82
  function fp(v) { return Math.floor(v * D * 100 + 1e-6) / 100; }
  function cents(n) { return '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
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
          tds[c + 1].innerHTML = cell(pre + cents(fp(v)), pre + (rate ? '$' + v.toFixed(2) : exact(v)));
        }
        rate++;
        continue;
      }
      var ac = parseFloat((tds[0].textContent || '').replace(/[^0-9.]/g, ''));
      if (!ac) continue;
      for (var k = 0; k < 5; k++) {
        var s = R[k][0] + R[k][1] * ac;
        tds[k + 1].innerHTML = cell('$' + Math.round(fp(R[k][0]) + fp(R[k][1]) * ac).toLocaleString('en-US'), '$' + Math.round(s).toLocaleString('en-US'));
      }
    }
    var cap = document.querySelector('.licap');
    if (cap) cap.innerHTML = '<b>Value Listing Cap:</b> No Land Intelligence Package ever costs more than 0.6% of the listing price.';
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

/* Gregg's style (Dec 14): package names in single quotes. Dec 16: followed by Land Package or Land Packages, site-wide:
   'Read,' 'Know,' or 'Experience' Land Packages; 'See' Land Package.
   Dec 21: "the Land" after the name, outside the quotes: 'See' the Land Package; 'Read,' 'Know,' or 'Experience' the Land Packages. */
(function () {
  var N = '(See|Read|Know|Experience)';
  var LQ = '\u2018', RQ = '\u2019';
  function pkg(pre, word) { return 'the Land ' + word.charAt(0).toUpperCase() + word.slice(1).toLowerCase(); }
  var LIST = new RegExp('([Tt]he )?' + N + ', ' + N + ',? (or|and) (?:the )?' + N + ' ([Pp]ackages?)\\b', 'g');
  var ONE = new RegExp('([Tt]he )?' + N + ' (Packages?)\\b', 'g');
  var PRICE = new RegExp('\\bthe ' + N + ' price\\b', 'g');
  // already in quotes, but without "Land": 'See' package, 'Know' Packages, 'Read,' package
  var QUOTED = new RegExp('[\u2018\'](See|Read|Know|Experience)(,?)[\u2019\']\\s+(?!Land\\b)[Pp]ackage(s?)\\b', 'g');
  // written the earlier way in the stored page: 'See' Land Package
  var OLD = new RegExp('(?:\\bthe )?[\u2018\'](See|Read|Know|Experience)(,?)[\u2019\']\\s+Land (Packages?)\\b', 'g');
  function fix(t) {
    var o = t;
    t = t.replace(LIST, function (m, the, a, b, c, d, w, i, all) { return LQ + a + ',' + RQ + ' ' + LQ + b + ',' + RQ + ' ' + c + ' ' + LQ + d + RQ + ' ' + pkg(all.slice(0, i), 'Packages'); });
    t = t.replace(ONE, function (m, the, a, w, i, all) { return LQ + a + RQ + ' ' + pkg(all.slice(0, i), w); });
    t = t.replace(PRICE, LQ + '$1' + RQ + ' the Land Package price');
    t = t.replace(/\btake 2\/3 of (?=\u2018See\u2019 the Land Package price)/, 'take 75% of ');
    t = t.replace(QUOTED, function (m, a, c, s) { return LQ + a + c + RQ + ' the Land Package' + s; });
    t = t.replace(OLD, LQ + '$1$2' + RQ + ' the Land $3');
    t = t.replace(/\bRequested Package\/Service\b/g, 'Requested Land Intelligence Package/Service');
    // Dec 21: the packages as an idea are Land Intelligence Packages; one by name is 'Read' the Land Package
    t = t.replace(/\bLand (Packages?)\b/g, function (m, w, i, all) { return /[\u2019'] the $/.test(all.slice(0, i)) ? m : 'Land Intelligence ' + w; });
    return t === o ? null : t;
  }
  function walk(root) {
    var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null), n, todo = [];
    while ((n = w.nextNode())) {
      var p = n.parentNode;
      if (!p || /^(SCRIPT|STYLE|TEXTAREA)$/.test(p.nodeName) || (p.closest && p.closest('form'))) continue;
      var f = fix(n.nodeValue); if (f !== null) todo.push([n, f]);
    }
    todo.forEach(function (x) { x[0].nodeValue = x[1]; });
  }
  function go() {
    walk(document.body);
    var busy = false;
    new MutationObserver(function () { if (busy) return; busy = true; setTimeout(function () { walk(document.body); busy = false; }, 50); })
      .observe(document.body, { childList: true, subtree: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
})();
