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
