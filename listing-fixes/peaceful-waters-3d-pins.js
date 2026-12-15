/* Peaceful Waters listing (Gregg, Dec 15): the aerial photos as numbered pins on the 3D Interactive Map,
   the same pins as the 2D map's Photo Locations layer. Each pin sits on the model where the photo was taken,
   with an orange arrow for the way the camera faced. A tap opens the photo viewer (window.__pwPhotos, from
   peaceful-waters-gallery.js) with its Parcel / Clean switch. The 3D map is /viewer3d/hd/ in a same-site
   frame, which keeps its Cesium viewer as window.__nvViewer. */
(function () {
  'use strict';
  var o3 = document.getElementById('ov-3d');
  if (!o3) return;
  var SHOW = true, cur = null;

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
    v.dataSources.add(ds);
    cur = { ds: ds, v: v };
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
    hd.setInputAction(function (ev) {
      if (!ds.show) return;
      var hits = scene.drillPick(ev.position, 5) || [];
      for (var i = 0; i < hits.length; i++) {
        var en = hits[i] && hits[i].id;
        if (en && en.__pwN != null) {
          setTimeout(function () { try { v.selectedEntity = undefined; } catch (e) {} }, 0);
          P.open(en.__pwN, 'parceled');
          return;
        }
      }
    }, C.ScreenSpaceEventType.LEFT_CLICK);
    // the pointer becomes a hand over a pin
    hd.setInputAction(function (ev) {
      var hit = ds.show && scene.pick(ev.endPosition), on = !!(hit && hit.id && hit.id.__pwN != null);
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
    var k = P.nums.filter(function (x) { return P.positions[x] && P.positions[x].lat != null; }).length;
    if (!k) return;
    var css = document.createElement('style');
    css.textContent = '#pw3-sw{display:flex;align-items:center;gap:8px;margin:6px 0 0;font:600 13px/1.3 "Open Sans",Arial,sans-serif;cursor:pointer;user-select:none}' +
      '#pw3-sw input{margin:0;width:15px;height:15px;accent-color:#687d53;cursor:pointer}' +
      '#pw3-sw i{display:inline-block;width:12px;height:12px;border-radius:999px;background:#1d2a33;border:2px solid #fff;box-shadow:0 0 0 1px rgba(0,0,0,.45)}' +
      '#pw3-sw small{font-weight:400;opacity:.8}';
    document.head.appendChild(css);
    var lb = document.createElement('label'); lb.id = 'pw3-sw';
    lb.innerHTML = '<input type="checkbox" checked><i></i><span>Photo Locations (' + k + ')</span><small>Tap a circle to see the photo.</small>';
    note.parentNode.insertBefore(lb, note.nextSibling);
    lb.querySelector('input').addEventListener('change', function (e) {
      SHOW = e.target.checked;
      if (cur) { cur.ds.show = SHOW; try { cur.v.scene.requestRender(); } catch (x) {} }
    });
  }
  if (window.__pwPhotos) { addSwitch(); hook(); }
  document.addEventListener('pw-photos-ready', function () { addSwitch(); hook(); });
})();
