/* Peaceful Waters listing (Gregg, Dec 15): the aerial photos as numbered pins and the video flight paths on the 3D Interactive Map,
   the same pins as the 2D map's Photo Locations layer. Each pin sits on the model where the photo was taken,
   with an orange arrow for the way the camera faced. A tap opens the photo viewer (window.__pwPhotos, from
   peaceful-waters-gallery.js) with its Parcel / Clean switch. The 3D map is /viewer3d/hd/ in a same-site
   frame, which keeps its Cesium viewer as window.__nvViewer. While a video plays in the corner player, an orange dot
   follows the drone along its flight path at the drone's height (Gregg, Dec 16, like the silo example). */
(function () {
  'use strict';
  var o3 = document.getElementById('ov-3d');
  if (!o3) return;
  var SHOW = true, SHOWT = true, cur = null;
  var COLORS = ['#e8711a', '#1f6fd1', '#9b5fd7', '#2ca25f', '#d62728', '#0fa3b1', '#c99a00', '#e754a6', '#8c564b', '#17becf', '#7f7f00', '#393b79'];
  function tracksOf(P) { return (P.tracks || []).filter(function (t) { return t.path && t.path.length > 1; }); }

  function pinImage(n) {
    var c = document.createElement('canvas'), s = 2, d = 26 * s; c.width = c.height = d + 4 * s;
    var g = c.getContext('2d'), m = c.width / 2;
    g.beginPath(); g.arc(m, m, d / 2, 0, Math.PI * 2); g.fillStyle = '#1d2a33'; g.fill();
    g.lineWidth = 2 * s; g.strokeStyle = '#fff'; g.stroke();
    g.beginPath(); g.arc(m, m, d / 2 + 1.5 * s, 0, Math.PI * 2); g.lineWidth = 1 * s; g.strokeStyle = 'rgba(0,0,0,.55)'; g.stroke();
    g.fillStyle = '#fff'; g.font = '800 ' + (12 * s) + 'px "Open Sans",Arial,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(String(n), m, m + 0.5 * s);
    return c;
  }
  function arrowImage() {
    var c = document.createElement('canvas'), s = 2, w = 52 * s; c.width = c.height = w;
    var g = c.getContext('2d'), m = w / 2;
    g.beginPath(); g.moveTo(m, 1 * s); g.lineTo(m + 7 * s, 13 * s); g.lineTo(m - 7 * s, 13 * s); g.closePath();
    g.fillStyle = '#e8711a'; g.fill(); g.lineWidth = 1.5 * s; g.strokeStyle = '#fff'; g.stroke();
    return c;
  }

  function build(w, v, P) {
    var C = w.Cesium, scene = v.scene;
    if (!C || !scene || v.__pwPins) return;
    v.__pwPins = true;
    var nums = P.nums.filter(function (n) { return P.positions[n] && P.positions[n].lat != null; });
    if (!nums.length) return;
    var ds = new C.CustomDataSource('pw-photo-pins'); ds.show = SHOW;
    var dsT = new C.CustomDataSource('pw-flight-paths'); dsT.show = SHOWT;
    var dsD = new C.CustomDataSource('pw-video-dot');
    v.dataSources.add(dsT); v.dataSources.add(ds); v.dataSources.add(dsD);
    cur = { ds: ds, dsT: dsT, v: v };
    // the drone's spot while its video plays (sent by peaceful-waters-inlay.js), at the same height as the paths
    var G0 = 0, dotE = null;
    window.addEventListener('pw-vpos', function (e) {
      if (!cur || cur.v !== v) return;
      var d = e.detail;
      try {
        if (!d || d.lon == null || d.lat == null) { if (dotE) dotE.show = false; scene.requestRender(); return; }
        var pos = C.Cartesian3.fromDegrees(d.lon, d.lat, G0 + (d.alt != null && isFinite(d.alt) ? d.alt : 2));
        if (!dotE) dotE = dsD.entities.add({ position: pos, name: 'Drone',
          point: { pixelSize: 15, color: C.Color.fromCssColorString('#f28c28'), outlineColor: C.Color.WHITE, outlineWidth: 3, disableDepthTestDistance: Number.POSITIVE_INFINITY } });
        else dotE.position = pos;
        dotE.show = true; scene.requestRender();
      } catch (x) {}
    });
    var tracks = tracksOf(P);
    var arrow = arrowImage();
    var carts = nums.map(function (n) { var p = P.positions[n]; return C.Cartographic.fromDegrees(p.lon, p.lat); });

    function place(heights) {
      nums.forEach(function (n, i) {
        var p = P.positions[n], h = heights && heights[i];
        // no model under the point: the drone's takeoff ground (its height minus its height above takeoff)
        if (h == null || !isFinite(h)) h = (p.altAbs != null && p.altRel != null) ? p.altAbs - p.altRel : 0;
        // the pin sits where the drone was: the ground under it plus the drone's height above takeoff (Gregg, Dec 15:
        // "located at the altitude from which they were taken", like the silo site), with a line down to the ground
        var lift = (p.altRel != null && isFinite(p.altRel) && p.altRel > 2) ? p.altRel : 1.5;
        var pos = C.Cartesian3.fromDegrees(p.lon, p.lat, h + lift);
        if (lift > 2) ds.entities.add({
          polyline: { positions: C.Cartesian3.fromDegreesArrayHeights([p.lon, p.lat, h, p.lon, p.lat, h + lift]), width: 1.5,
            material: C.Color.WHITE.withAlpha(0.9), depthFailMaterial: C.Color.WHITE.withAlpha(0.45), arcType: C.ArcType.NONE }
        });
        var y = P.yaw(n);
        if (y != null) {
          var enu = C.Transforms.eastNorthUpToFixedFrame(pos), col = C.Matrix4.getColumn(enu, 1, new C.Cartesian4());
          ds.entities.add({
            position: pos,
            billboard: { image: arrow, width: 52, height: 52, alignedAxis: new C.Cartesian3(col.x, col.y, col.z),
              rotation: -C.Math.toRadians(y), disableDepthTestDistance: Number.POSITIVE_INFINITY, eyeOffset: new C.Cartesian3(0, 0, -1) }
          });
        }
        var e = ds.entities.add({
          position: pos, name: 'Photo ' + n,
          billboard: { image: pinImage(n), width: 30, height: 30, disableDepthTestDistance: Number.POSITIVE_INFINITY, eyeOffset: new C.Cartesian3(0, 0, -2) }
        });
        e.__pwN = n;
      });
      // the video flight paths (Gregg, Dec 15: "those paths and photos should be on the 3D map"), at the drone's height:
      // the takeoff ground (the middle of the ground heights under the photos) plus its height above takeoff
      var gs = (heights || []).filter(function (x) { return x != null && isFinite(x); }).sort(function (a, b) { return a - b; });
      var g0 = gs.length ? gs[Math.floor(gs.length / 2)] : 0; G0 = g0;
      function ft(m, f) { return f != null ? Math.round(f) + ' ft' : (m != null ? Math.round(m * 3.28084) + ' ft' : ''); }
      function tag(pos, text, c) {
        return dsT.entities.add({ position: pos, label: { text: text, font: '700 12px "Open Sans",Arial,sans-serif', fillColor: C.Color.fromCssColorString('#1a1a1a'),
          showBackground: true, backgroundColor: C.Color.WHITE.withAlpha(0.92), backgroundPadding: new C.Cartesian2(6, 3),
          outlineWidth: 0, pixelOffset: new C.Cartesian2(0, -16), disableDepthTestDistance: Number.POSITIVE_INFINITY },
          point: { pixelSize: 8, color: c, outlineColor: C.Color.WHITE, outlineWidth: 2, disableDepthTestDistance: Number.POSITIVE_INFINITY } });
      }
      var hov = [];
      tracks.forEach(function (t, i) {
        var c = C.Color.fromCssColorString(COLORS[i % COLORS.length]), step = Math.max(1, Math.ceil(t.path.length / 400)), arr = [];
        for (var k = 0; k < t.path.length; k += step) { var q = t.path[k]; if (q[2] != null && isFinite(q[2])) arr.push(q[0], q[1], g0 + q[2]); }
        var z = t.path[t.path.length - 1]; if (z[2] != null && isFinite(z[2])) arr.push(z[0], z[1], g0 + z[2]);
        if (arr.length < 6) return;
        var pts = C.Cartesian3.fromDegreesArrayHeights(arr), a = pts[0], b = pts[pts.length - 1], len = 0;
        for (var j = 1; j < pts.length; j++) len += C.Cartesian3.distance(pts[j - 1], pts[j]);
        var n = 'V' + (i + 1);
        if (len < 15) {
          // videos shot while hovering in the same spot share one label
          var hf = ft(t.path[0][2], t.startAglFt), same = hov.filter(function (o) { return o.ft === hf && C.Cartesian3.distance(o.pos, a) < 20; })[0];
          if (same) { same.names.push(n); same.e.label.text = '\u25C9 ' + same.names.join(', ') + ' hover ' + hf; return; }
          var he = tag(a, '\u25C9 ' + n + ' hover ' + hf, c); he.__pwV = i;
          hov.push({ pos: a, ft: hf, names: [n], e: he }); return;
        }
        var pl = dsT.entities.add({ polyline: { positions: pts, width: 3, arcType: C.ArcType.NONE,
          material: new C.PolylineDashMaterialProperty({ color: c, gapColor: C.Color.TRANSPARENT, dashLength: 18 }),
          depthFailMaterial: new C.PolylineDashMaterialProperty({ color: c.withAlpha(0.45), gapColor: C.Color.TRANSPARENT, dashLength: 18 }) } });
        pl.__pwV = i;
        tag(a, '\u25B6 ' + n + ' start ' + ft(t.path[0][2], t.startAglFt), c).__pwV = i;
        tag(b, '\u25C6 ' + n + ' end ' + ft(z[2], t.endAglFt), c).__pwV = i;
      });
      scene.requestRender();
    }
    var tries = 0;
    (function sample() {
      // wait for the model, then read the model's surface height under each photo
      var ts = null, prims = scene.primitives;
      for (var i = 0; i < prims.length; i++) { var q = prims.get(i); if (q && q.root && q.boundingSphere && typeof q.maximumScreenSpaceError === 'number') { ts = q; break; } }
      if (!ts && ++tries < 120) { setTimeout(sample, 500); return; }
      if (!ts || !scene.sampleHeightSupported) { place(null); return; }
      var done = false, timer = setTimeout(function () { if (!done) { done = true; place(null); } }, 20000);
      scene.sampleHeightMostDetailed(carts).then(function (r) {
        if (done) return; done = true; clearTimeout(timer);
        place(r.map(function (c) { return c && c.height; }));
      }, function () { if (!done) { done = true; clearTimeout(timer); place(null); } });
    })();

    // a tap on a pin opens the photo; a drag still orbits the model
    var hd = new C.ScreenSpaceEventHandler(scene.canvas);
    // a tap on a video label or path plays that video in the corner player (Gregg, Dec 15)
    hd.setInputAction(function (ev) {
      if (window.__pwPick && window.__pwPick.on3d) return;
      if (!ds.show && !dsT.show) return;
      var hits = scene.drillPick(ev.position, 5) || [];
      for (var i = 0; i < hits.length; i++) {
        var en = hits[i] && hits[i].id;
        var isPin = en && en.__pwN != null && ds.show, isVid = en && en.__pwV != null && dsT.show;
        if (isPin || isVid) {
          setTimeout(function () { try { v.selectedEntity = undefined; } catch (e) {} }, 0);
          var I = window.__pwInlay;
          if (isPin) { if (I) I.photo(en.__pwN); else P.open(en.__pwN, 'parceled'); }
          else if (I) I.video(en.__pwV);
          return;
        }
      }
    }, C.ScreenSpaceEventType.LEFT_CLICK);
    // the pointer becomes a hand over a pin, a video label or a path
    hd.setInputAction(function (ev) {
      var hit = scene.pick(ev.endPosition), id = hit && hit.id,
        on = !!(id && ((id.__pwN != null && ds.show) || (id.__pwV != null && dsT.show)));
      scene.canvas.style.cursor = on ? 'pointer' : '';
    }, C.ScreenSpaceEventType.MOUSE_MOVE);
  }

  function hook() {
    var P = window.__pwPhotos, f = o3.querySelector('iframe');
    if (!P || !f) return;
    var w; try { w = f.contentWindow; if (!w || !w.document) return; } catch (e) { return; }
    if (w.__nvViewer) build(w, w.__nvViewer, P);
    else if (!w.__pwWait) { w.__pwWait = true; w.addEventListener('nv-viewer', function () { setTimeout(function () { build(w, w.__nvViewer, P); }, 0); }); }
  }
  // the viewer starts after the frame's page has loaded, so look again for a while
  var n = 0, iv = setInterval(function () { hook(); if (++n > 240) clearInterval(iv); }, 500);
  new MutationObserver(function () { setTimeout(hook, 50); }).observe(o3, { childList: true, subtree: true });
  o3.addEventListener('load', function () { setTimeout(hook, 50); }, true);

  // the switch, under the 3D map's note
  function addSwitch() {
    var P = window.__pwPhotos, note = document.getElementById('m3d-note');
    if (!P || !note || document.getElementById('pw3-sw')) return;
    var nt = tracksOf(P).length;
    var k = P.nums.filter(function (x) { return P.positions[x] && P.positions[x].lat != null; }).length;
    if (!k) return;
    var css = document.createElement('style');
    css.textContent = '#pw3-sw{display:flex;align-items:center;gap:8px;margin:6px 0 0;font:600 13px/1.3 "Open Sans",Arial,sans-serif;cursor:pointer;user-select:none}' +
      '#pw3-sw input{margin:0;width:15px;height:15px;accent-color:#687d53;cursor:pointer}' +
      '#pw3-sw i{display:inline-block;width:12px;height:12px;border-radius:999px;background:#1d2a33;border:2px solid #fff;box-shadow:0 0 0 1px rgba(0,0,0,.45)}' +
      '#pw3-sw small{font-weight:400;opacity:.8}' +
      '#pw3-sw2{display:flex;align-items:center;gap:8px;margin:4px 0 0;font:600 13px/1.3 "Open Sans",Arial,sans-serif;cursor:pointer;user-select:none}' +
      '#pw3-sw2 input{margin:0;width:15px;height:15px;accent-color:#687d53;cursor:pointer}' +
      '#pw3-sw2 i{display:inline-block;width:16px;height:0;border-top:3px dashed #e8711a}#pw3-sw2 small{font-weight:400;opacity:.8}';
    document.head.appendChild(css);
    var lb = document.createElement('label'); lb.id = 'pw3-sw';
    lb.innerHTML = '<input type="checkbox" checked><i></i><span>Photo Locations (' + k + ')</span><small>Tap a circle to see the photo.</small>';
    note.parentNode.insertBefore(lb, note.nextSibling);
    lb.querySelector('input').addEventListener('change', function (e) {
      SHOW = e.target.checked;
      if (cur) { cur.ds.show = SHOW; try { cur.v.scene.requestRender(); } catch (x) {} }
    });
    if (!nt) return;
    var l2 = document.createElement('label'); l2.id = 'pw3-sw2';
    l2.innerHTML = '<input type="checkbox" checked><i></i><span>Video Flight Paths (' + nt + ')</span><small>Shown at the drone\'s height.</small>';
    lb.parentNode.insertBefore(l2, lb.nextSibling);
    l2.querySelector('input').addEventListener('change', function (e) {
      SHOWT = e.target.checked;
      if (cur) { cur.dsT.show = SHOWT; try { cur.v.scene.requestRender(); } catch (x) {} }
    });
  }
  if (window.__pwPhotos) { addSwitch(); hook(); }
  document.addEventListener('pw-photos-ready', function () { addSwitch(); hook(); });
})();
