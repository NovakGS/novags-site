/* Peaceful Waters listing (Gregg, Dec 15): "allow the entire map to zoom out more to a radius of 5 miles".
   The page's zoom floor and pan limit are widened on the server (functions/listings/[[path]].js); this adds the
   satellite imagery out there, as two wider rings of Esri World Imagery tiles under the page's own close-in ring:
   zoom 14 to about 6 miles from the property and zoom 11 beyond it, so a wide screen never shows blank edges.
   Tiles load only once they come into view. Same lon/lat fit as the page's own ring (#ctx). */
(function () {
  'use strict';
  var stack = document.getElementById('stack'), ctx = document.getElementById('ctx');
  if (!stack || !ctx || document.getElementById('ctx14')) return;
  var U = [77.09324146597072, 0.0882868744442078, 6895.897890351774], V = [0.03416727393800113, -56.33310716293911, 2454.9507913543257];
  var det = U[0] * V[1] - U[1] * V[0], bu = 0.5 - U[2], bv = 0.5 - V[2];
  var lon0 = (bu * V[1] - U[1] * bv) / det, lat0 = (U[0] * bv - V[0] * bu) / det, R = Math.PI / 180;
  var wDeg = 1 / U[0], hDeg = 1 / Math.abs(V[1]);
  var css = document.createElement('style');
  css.textContent = '.pw-ring{position:absolute;left:0;top:0;width:0;height:0;transform-origin:0 0;pointer-events:none}' +
    '.stack .pw-ring img{position:absolute;inset:auto;width:257px;height:257px;max-width:none;display:block}';
  document.head.appendChild(css);
  function ring(id, Z, sx, sy) {
    var N = 256 * Math.pow(2, Z);
    function tx(lon) { return (lon + 180) / 360 * N; }
    function ty(lat) { var p = lat * R; return (1 - Math.log(Math.tan(p) + 1 / Math.cos(p)) / Math.PI) / 2 * N; }
    var X0 = tx(lon0), Y0 = ty(lat0), kx = N / 360, ky = N / 360 / Math.cos(lat0 * R);
    var i0 = Math.floor(tx(lon0 - wDeg * sx) / 256), i1 = Math.floor(tx(lon0 + wDeg * sx) / 256);
    var j0 = Math.floor(ty(lat0 + hDeg * sy) / 256), j1 = Math.floor(ty(lat0 - hDeg * sy) / 256);
    var Xo = i0 * 256, Yo = j0 * 256;
    function uv(X, Y) { var lon = lon0 + (X - X0) / kx, lat = lat0 - (Y - Y0) / ky;
      return [U[0] * lon + U[1] * lat + U[2] + 4.4 / 422.5, V[0] * lon + V[1] * lat + V[2] - 1.6 / 348.5]; }
    var o = uv(Xo, Yo), el = document.createElement('div'), built = false;
    el.id = id; el.className = 'pw-ring'; el.setAttribute('aria-hidden', 'true');
    stack.insertBefore(el, ctx);
    return {
      size: function (SW, SH) { el.style.transform = 'matrix(' + [SW * U[0] / kx, SH * V[0] / kx, -SW * U[1] / ky, -SH * V[1] / ky, SW * o[0], SH * o[1]].join(',') + ')'; },
      show: function () { if (built) return; built = true; var h = '';
        for (var j = j0; j <= j1; j++) for (var i = i0; i <= i1; i++)
          h += '<img src="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/' + Z + '/' + j + '/' + i + '" alt="" style="left:' + ((i - i0) * 256) + 'px;top:' + ((j - j0) * 256) + 'px" loading="lazy" decoding="async">';
        el.innerHTML = h; }
    };
  }
  // property is ~0.65 mi across and ~1.23 mi tall; spans are in property widths / heights from its center
  var rings = [ring('ctx11', 11, 40, 21), ring('ctx14', 14, 9.5, 5)];
  var size0 = window.__ctxSize, show0 = window.__ctxShow;
  window.__ctxSize = function (SW, SH) { if (size0) size0(SW, SH); rings.forEach(function (r) { r.size(SW, SH); }); };
  window.__ctxShow = function () { if (show0) show0(); rings.forEach(function (r) { r.show(); }); };
  var sw = parseFloat(stack.style.width) || stack.offsetWidth;
  rings.forEach(function (r) { r.size(sw, sw * 6770 / 3600); });
  if (ctx.children.length) rings.forEach(function (r) { r.show(); });
})();
