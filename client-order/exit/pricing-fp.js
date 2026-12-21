/* Gregg's style (Dec 14): package names in single quotes. Dec 16: followed by Land Package or Land Packages, site-wide:
   'Read,' 'Know,' or 'Experience' Land Packages; 'See' Land Package. */
(function () {
  var N = '(See|Read|Know|Experience)';
  var LQ = '\u2018', RQ = '\u2019';
  function pkg(pre, word) { return 'Land ' + word.charAt(0).toUpperCase() + word.slice(1).toLowerCase(); }
  var LIST = new RegExp('([Tt]he )?' + N + ', ' + N + ',? (or|and) (?:the )?' + N + ' ([Pp]ackages?)\\b', 'g');
  var ONE = new RegExp('([Tt]he )?' + N + ' (Packages?)\\b', 'g');
  var PRICE = new RegExp('\\bthe ' + N + ' price\\b', 'g');
  // already in quotes, but without "Land": 'See' package, 'Know' Packages, 'Read,' package
  var QUOTED = new RegExp('[\u2018\'](See|Read|Know|Experience)(,?)[\u2019\']\\s+(?!Land\\b)[Pp]ackage(s?)\\b', 'g');
  function fix(t) {
    var o = t;
    t = t.replace(LIST, function (m, the, a, b, c, d, w, i, all) { return (the || '') + LQ + a + ',' + RQ + ' ' + LQ + b + ',' + RQ + ' ' + c + ' ' + LQ + d + RQ + ' ' + pkg(all.slice(0, i), 'Packages'); });
    t = t.replace(ONE, function (m, the, a, w, i, all) { return (the || '') + LQ + a + RQ + ' ' + pkg(all.slice(0, i), w); });
    t = t.replace(PRICE, 'the ' + LQ + '$1' + RQ + ' Land Package price');
    t = t.replace(/\btake 2\/3 of (?=the \u2018See\u2019 Land Package price)/, 'take 75% of ');
    t = t.replace(QUOTED, function (m, a, c, s) { return LQ + a + c + RQ + ' Land Package' + s; });
    t = t.replace(/\bRequested Package\/Service\b/g, 'Requested Land Package/Service');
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
