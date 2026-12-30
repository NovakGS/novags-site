window.NV_FP_D = 1;   // no Founding Partner prices on the sample portal; read by novak360-pricing.js
(function () {
  var N = '(See|Read|Know|Experience)';
  var LQ = '\u2018', RQ = '\u2019';
  function pkg(pre, word) { return 'the Land ' + word.charAt(0).toUpperCase() + word.slice(1).toLowerCase(); }
  var LIST = new RegExp('([Tt]he )?' + N + ', ' + N + ',? (or|and) (?:the )?' + N + ' ([Pp]ackages?)\\b', 'g');
  var ONE = new RegExp('([Tt]he )?' + N + ' (Packages?)\\b', 'g');
  var PRICE = new RegExp('\\bthe ' + N + ' price\\b', 'g');

  var QUOTED = new RegExp('[\u2018\'](See|Read|Know|Experience)(,?)[\u2019\']\\s+(?!Land\\b)[Pp]ackage(s?)\\b', 'g');
  // Dec 21: "the Land" goes after the name, outside the quotes. Written the earlier way in the stored page: 'See' Land Package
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
