/* Novak360 on a company portal's Pricing tab (Gregg, Dec 30 2026: part of 'Experience' at its normal price, an add-on to the
   other packages): a line under the 3D map's, a row under the price table's rates, and a feature on the 'Experience' card.
   Every portal loads this from order-hub.js, so the pages stored in R2 need no new upload. The price and limits come from
   client-order/novak360-price.json only; pricing-fp.js says whether the portal shows a Founding Partner discount (NV_FP_D). */
(function () {
  var LQ = '\u2018', RQ = '\u2019', tries = 0, P = null;
  function usd(n) { return '$' + n.toLocaleString('en-US', n % 1 ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : {}); }
  function off(v, d) { return Math.floor(v * d * 100 + 1e-6) / 100; }   // rounded down to the cent, as on the rest of the table
  function run() {
    var t = document.querySelector('table.prt2'), d = window.NV_FP_D || 1;
    if (!t || (window.NV_FP_D === undefined && tries < 40) || (d < 1 && !t.getAttribute('data-fp'))) { if (tries++ < 60) setTimeout(run, 250); return; }
    if (t.getAttribute('data-n360')) return;
    t.setAttribute('data-n360', '1');
    var std = usd(P.base) + (P.rate ? ' + $' + P.rate.toFixed(2) + '/acre' : ''), now = usd(off(P.base, d)) + (P.rate ? ' + ' + usd(off(P.rate, d)) + '/acre' : '');
    var price = d < 1 ? '<b class="fp-now">' + now + '</b> <s class="fp-std" style="display:inline">' + std + '</s>' : '<b>' + std + '</b>';
    // the line under the 3D Interactive Parcel Map's
    var li = document.querySelector('.li3d');
    if (li) {
      var n = document.createElement('div');
      n.className = 'li3d n360-line';
      n.innerHTML = '<b>Novak360\u2122:</b> included with ' + LQ + 'Experience' + RQ + ' the Land Package at no extra charge. Add it to ' + LQ + 'See,' + RQ + ' ' + LQ + 'Read,' + RQ + ' or ' + LQ + 'Know' + RQ + ' the Land Packages for ' + price + (P.rate ? '' : ', at any acreage') +
        ': up to ' + P.viewpoints + ' linked aerial 360 viewpoints, with the property lines and up to ' + P.labels + ' labels. A package plus its add-ons never costs more than ' + LQ + 'Experience' + RQ + ' the Land Package.' +
        '<br><a href="https://novakgs.com/samples/novak360/" target="_blank" rel="noopener" style="display:inline-block;margin-top:4px;color:var(--or,#E8711A);font-weight:700">Open the Sample Tour \u2192</a>';
      li.parentNode.insertBefore(n, li.nextSibling);
    }
    // the row under Base price and Plus, per acre
    var rates = t.querySelectorAll('tbody tr.prt-rate'), last = rates[rates.length - 1], base = rates[0] ? [].slice.call(rates[0].querySelectorAll('td')) : [];
    if (last && base.length === 5) {
      var amt = base.map(function (td) { var s = td.querySelector('s') || td; return parseFloat(s.textContent.replace(/[^0-9.]/g, '')); });
      var tr = document.createElement('tr'); tr.className = 'prt-rate n360-row';
      var cell = function (k) {
        var up = amt[3] - amt[k] < P.base ? '<small>up to</small> ' : '';   // on small acreage it stops at the Experience price
        return '<td>' + (d < 1 ? '<b class="fp-now">' + up + '+' + now + '</b><s class="fp-std">+' + std + '</s>' : up + '+' + std) + '</td>';
      };
      tr.innerHTML = '<th>Add Novak360\u2122</th>' + cell(0) + cell(1) + cell(2) + '<td class="p3i">Included</td><td class="p3d">\u2013</td>';
      last.parentNode.insertBefore(tr, last.nextSibling);
    }
    var ex = t.querySelector('thead th.p3i small'); if (ex) ex.innerHTML = '3D map and<br>Novak360\u2122 included';
    var key = document.querySelector('.prc-k');
    if (key) key.innerHTML = key.innerHTML.replace('with the 3D Interactive Parcel Map included', 'with the 3D Interactive Parcel Map and Novak360\u2122 included');
    // the feature on the 'Experience' card
    var f3 = document.querySelector('.li-pk2 .pk li.pk3d');
    if (f3) {
      var f = document.createElement('li'); f.className = f3.className;
      f.innerHTML = '<span class="pkf">Novak360\u2122 <cite class="pkn">up to ' + P.viewpoints + ' linked aerial 360 viewpoints, with the property lines and up to ' + P.labels + ' labels</cite></span><mark class="ch ch-ia">Interactive</mark>';
      f3.parentNode.insertBefore(f, f3.nextSibling);
    }
  }
  fetch('/client-order/novak360-price.json', { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (j) { if (j.base > 0) { P = j; run(); } }).catch(function () {});
})();
