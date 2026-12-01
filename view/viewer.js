/* Novak|GS 3D viewer: CesiumJS + DJI Terra 3D Tiles + GPS photo pins.
   URL: /view/<slug>  ->  data at https://maps.novakgs.com/<slug>/config.json
   No Cesium ion: no token, explicit basemap, flat ellipsoid terrain. */
(function () {
  'use strict';
  const C = window.Cesium;
  C.Ion.defaultAccessToken = '';

  const qs = new URLSearchParams(location.search);
  const m = location.pathname.match(/\/view\/([a-z0-9][a-z0-9-]{3,80})\/?$/);
  const slug = (m && m[1]) || qs.get('j') || '';
  let dataBase = 'https://maps.novakgs.com/' + slug + '/';
  const dq = qs.get('data');                  // testing only: same-site path or maps.novakgs.com
  if (dq && (/^\/[\w\-/.]*$/.test(dq) || dq.startsWith('https://maps.novakgs.com/'))) dataBase = dq.replace(/\/?$/, '/');

  const $ = (id) => document.getElementById(id);
  const status = (t) => { $('status').textContent = t || ''; };
  if (!slug && !dq) { status('No viewer link given.'); return; }

  const esri = new C.UrlTemplateImageryProvider({
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    maximumLevel: 19,
    credit: new C.Credit('Imagery &copy; Esri, Maxar, Earthstar Geographics, and the GIS User Community', true)
  });
  const osm = new C.UrlTemplateImageryProvider({
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    maximumLevel: 19,
    credit: new C.Credit('&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a> contributors', true)
  });

  const viewer = new C.Viewer('cesium', {
    baseLayer: new C.ImageryLayer(esri),
    terrainProvider: new C.EllipsoidTerrainProvider(),
    baseLayerPicker: false, geocoder: false, homeButton: false, sceneModePicker: false,
    navigationHelpButton: true, navigationInstructionsInitiallyVisible: false, animation: false, timeline: false, fullscreenButton: true,
    infoBox: false, selectionIndicator: false, requestRenderMode: false
  });
  const scene = viewer.scene;
  scene.globe.depthTestAgainstTerrain = false;
  scene.globe.baseColor = C.Color.fromCssColorString('#1F3444');
  scene.screenSpaceCameraController.minimumZoomDistance = 2;
  viewer.cesiumWidget.creditContainer.style.fontSize = '11px';

  let cfg, tileset, home, photos = [], pinEntities = [], cur = -1, base = 'esri';

  function setHome() {
    const c = cfg.center, cam = cfg.camera || {};
    const target = C.Cartesian3.fromDegrees(c.lon, c.lat, cam.targetHeight || 15);
    home = new C.BoundingSphere(target, 1);
    viewer.camera.flyToBoundingSphere(home, {
      duration: 0,
      offset: new C.HeadingPitchRange(C.Math.toRadians(cam.heading || 0), C.Math.toRadians(cam.pitch || -30), cam.range || 250)
    });
  }
  function flyHome() {
    const cam = cfg.camera || {};
    viewer.camera.flyToBoundingSphere(home, {
      duration: 1.2,
      offset: new C.HeadingPitchRange(C.Math.toRadians(cam.heading || 0), C.Math.toRadians(cam.pitch || -30), cam.range || 250)
    });
  }

  function pinImage() {
    const cv = document.createElement('canvas'); cv.width = cv.height = 44;
    const g = cv.getContext('2d');
    g.beginPath(); g.arc(22, 22, 18, 0, Math.PI * 2); g.fillStyle = '#EF6B1A'; g.fill();
    g.lineWidth = 3; g.strokeStyle = '#fff'; g.stroke();
    g.fillStyle = '#fff'; g.fillRect(12, 16, 20, 13); g.fillRect(17, 13, 8, 4);
    g.beginPath(); g.arc(22, 22.5, 4.2, 0, Math.PI * 2); g.fillStyle = '#EF6B1A'; g.fill();
    return cv;
  }

  function addPhotos() {
    const img = pinImage(), strip = $('strip');
    photos.forEach((p, i) => {
      const h = Math.max(2, (p.relAlt || 30) + (cfg.photoHeightAdjust || 0));
      const pos = C.Cartesian3.fromDegrees(p.lon, p.lat, h);
      const e = viewer.entities.add({
        position: pos,
        billboard: { image: img, width: 30, height: 30, disableDepthTestDistance: Number.POSITIVE_INFINITY },
        polyline: { positions: [pos, C.Cartesian3.fromDegrees(p.lon, p.lat, 0)], width: 1.5,
          material: C.Color.WHITE.withAlpha(0.55) },
        properties: { photoIndex: i }
      });
      pinEntities.push(e);
      const b = document.createElement('button');
      b.title = p.name; b.innerHTML = '<img loading="lazy" alt="" src="' + dataBase + p.thumb + '">';
      b.onclick = () => { openPhoto(i); };
      strip.appendChild(b);
    });
  }

  function openPhoto(i) {
    cur = (i + photos.length) % photos.length;
    const p = photos[cur];
    const im = $('lbImg');
    im.src = dataBase + p.thumb;
    const full = new Image();
    full.onload = () => { if (cur === photos.indexOf(p)) im.src = full.src; };
    full.src = dataBase + p.full;
    const bits = [p.date ? p.date.slice(0, 16) : '', p.relAlt != null ? Math.round(p.relAlt * 3.28084) + ' ft AGL' : '',
      (cur + 1) + ' of ' + photos.length].filter(Boolean);
    $('lbCap').textContent = bits.join('  \u00b7  ');
    $('lbOpen').href = dataBase + p.full;
    $('lightbox').hidden = false;
    [...$('strip').children].forEach((b, k) => b.classList.toggle('sel', k === cur));
  }
  $('lbClose').onclick = () => { $('lightbox').hidden = true; };
  $('lbPrev').onclick = () => openPhoto(cur - 1);
  $('lbNext').onclick = () => openPhoto(cur + 1);
  $('lightbox').addEventListener('click', (e) => { if (e.target.id === 'lightbox') $('lightbox').hidden = true; });
  document.addEventListener('keydown', (e) => {
    if ($('lightbox').hidden) { if (e.key === 'Escape' && measuring) stopMeasure(); return; }
    if (e.key === 'Escape') $('lightbox').hidden = true;
    if (e.key === 'ArrowLeft') openPhoto(cur - 1);
    if (e.key === 'ArrowRight') openPhoto(cur + 1);
  });

  // ---- measure: click two points on the model or ground ----
  let measuring = false, mPts = [], mEnts = [];
  function clearMeasure() { mEnts.forEach((e) => viewer.entities.remove(e)); mEnts = []; mPts = []; }
  function stopMeasure() { measuring = false; $('btnMeasure').classList.remove('on'); $('hint').hidden = true; }
  $('btnMeasure').onclick = () => {
    if (measuring) { stopMeasure(); clearMeasure(); return; }
    measuring = true; clearMeasure(); $('btnMeasure').classList.add('on');
    $('hint').hidden = false; $('hint').textContent = 'Measure: click a first point on the model.';
  };
  function pickPoint(pos) {
    let p;
    if (scene.pickPositionSupported) {
      const f = scene.pick(pos);
      if (f) p = scene.pickPosition(pos);
    }
    if (!p) p = viewer.camera.pickEllipsoid(pos, scene.globe.ellipsoid);
    return p;
  }
  const handler = new C.ScreenSpaceEventHandler(scene.canvas);
  handler.setInputAction((ev) => {
    if (measuring) {
      const p = pickPoint(ev.position); if (!p) return;
      if (mPts.length === 2) clearMeasure();
      mPts.push(p);
      mEnts.push(viewer.entities.add({ position: p, point: { pixelSize: 9, color: C.Color.fromCssColorString('#EF6B1A'),
        outlineColor: C.Color.WHITE, outlineWidth: 2, disableDepthTestDistance: Number.POSITIVE_INFINITY } }));
      if (mPts.length === 1) { $('hint').textContent = 'Now click the second point.'; return; }
      const d = C.Cartesian3.distance(mPts[0], mPts[1]);
      const c0 = C.Cartographic.fromCartesian(mPts[0]), c1 = C.Cartographic.fromCartesian(mPts[1]);
      const dz = Math.abs(c1.height - c0.height);
      const label = (d * 3.28084).toFixed(1) + ' ft  (' + d.toFixed(2) + ' m)';
      mEnts.push(viewer.entities.add({
        polyline: { positions: mPts.slice(), width: 3, material: C.Color.fromCssColorString('#EF6B1A'), depthFailMaterial: C.Color.fromCssColorString('#EF6B1A').withAlpha(0.5) },
        position: C.Cartesian3.midpoint(mPts[0], mPts[1], new C.Cartesian3()),
        label: { text: label, font: '600 14px system-ui, sans-serif', fillColor: C.Color.WHITE, showBackground: true,
          backgroundColor: C.Color.fromCssColorString('#1F3444').withAlpha(0.9), pixelOffset: new C.Cartesian2(0, -16),
          disableDepthTestDistance: Number.POSITIVE_INFINITY }
      }));
      $('hint').textContent = 'Distance ' + label + ', height difference ' + (dz * 3.28084).toFixed(1) +
        ' ft. Click again to start a new measurement, or press Measure to finish.';
      return;
    }
    const f = scene.pick(ev.position);
    if (f && f.id && f.id.properties && f.id.properties.photoIndex) openPhoto(f.id.properties.photoIndex.getValue());
  }, C.ScreenSpaceEventType.LEFT_CLICK);

  $('btnHome').onclick = () => cfg && flyHome();
  $('btnBase').onclick = () => {
    const layers = viewer.imageryLayers; layers.removeAll();
    base = base === 'esri' ? 'osm' : 'esri';
    layers.add(new C.ImageryLayer(base === 'esri' ? esri : osm));
    $('btnBase').textContent = base === 'esri' ? 'Map' : 'Satellite';
  };
  $('btnPhotos').onclick = () => {
    const on = !$('btnPhotos').classList.toggle('on') ? false : true;
    pinEntities.forEach((e) => { e.show = on; });
    $('strip').style.display = on ? '' : 'none';
  };

  async function main() {
    const r = await fetch(dataBase + 'config.json', { cache: 'no-cache' });
    if (!r.ok) throw new Error('This viewer link was not found.');
    cfg = await r.json();
    document.title = cfg.title + ' | 3D Viewer | Novak|GS';
    $('title').textContent = cfg.title;
    $('sub').textContent = [cfg.client, cfg.job ? 'Job ' + cfg.job : '', 'Drag to orbit, scroll to zoom'].filter(Boolean).join('  \u00b7  ');
    if (cfg.logo) $('logo').src = cfg.logo;
    setHome();

    tileset = await C.Cesium3DTileset.fromUrl(dataBase + cfg.tileset, {
      maximumScreenSpaceError: cfg.maximumScreenSpaceError || 12,
      skipLevelOfDetail: false
    });
    if (cfg.heightOffset) {
      const surf = C.Cartesian3.fromDegrees(cfg.center.lon, cfg.center.lat, 0);
      const up = C.Ellipsoid.WGS84.geodeticSurfaceNormal(surf, new C.Cartesian3());
      tileset.modelMatrix = C.Matrix4.fromTranslation(C.Cartesian3.multiplyByScalar(up, cfg.heightOffset, new C.Cartesian3()));
    }
    if (cfg.clip && cfg.clip.radius) {          // keep only a circle around the subject; trims Terra's ragged edges
      const lat = cfg.clip.lat || cfg.center.lat, lon = cfg.clip.lon || cfg.center.lon, r = cfg.clip.radius, pts = [];
      for (let i = 0; i < 64; i++) {
        const a = (i / 64) * Math.PI * 2;
        pts.push(lon + (r * Math.sin(a)) / (111320 * Math.cos(C.Math.toRadians(lat))), lat + (r * Math.cos(a)) / 110540);
      }
      tileset.clippingPolygons = new C.ClippingPolygonCollection({
        polygons: [new C.ClippingPolygon({ positions: C.Cartesian3.fromDegreesArray(pts) })], inverse: true
      });
    }
    scene.primitives.add(tileset);
    tileset.initialTilesLoaded.addEventListener(() => status(''));
    tileset.tileFailed.addEventListener((e) => console.warn('tile failed', e.url, e.message));
    window.__viewer = viewer; window.__tileset = tileset;

    if (cfg.photos) {
      const pr = await fetch(dataBase + cfg.photos, { cache: 'no-cache' });
      if (pr.ok) { photos = await pr.json(); addPhotos(); }
    }
  }
  main().catch((e) => { console.error(e); status(e.message || 'Could not load this viewer.'); });
})();
