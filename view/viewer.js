/* Novak|GS 3D viewer: CesiumJS + DJI Terra 3D Tiles + GPS photo pins.
   URL: /view/<slug>  ->  data at https://maps.novakgs.com/<slug>/config.json
   No Cesium ion: no token, explicit basemap, flat ellipsoid terrain.
   The church (or config focus) stays sharp; surroundings load coarser. */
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
  const status = (t) => {
    $('statusText').textContent = t || '';
    $('status').hidden = !t;
  };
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
    navigationHelpButton: false, animation: false, timeline: false, fullscreenButton: true,
    infoBox: false, selectionIndicator: false,
    requestRenderMode: true,
    maximumRenderTimeChange: Infinity
  });
  const scene = viewer.scene;
  scene.globe.depthTestAgainstTerrain = false;
  scene.globe.baseColor = C.Color.fromCssColorString('#1F3444');
  const camCtl = scene.screenSpaceCameraController;
  camCtl.minimumZoomDistance = 2;
  camCtl.inertiaSpin = 0.65;
  camCtl.inertiaTranslate = 0.55;
  camCtl.inertiaZoom = 0.65;
  // Match the help panel. In 3D, left-drag pans; tilt is middle-drag, pinch, and Ctrl+drag.
  camCtl.translateEventTypes = C.CameraEventType.LEFT_DRAG;
  camCtl.zoomEventTypes = [C.CameraEventType.RIGHT_DRAG, C.CameraEventType.WHEEL, C.CameraEventType.PINCH];
  camCtl.tiltEventTypes = [
    C.CameraEventType.MIDDLE_DRAG,
    C.CameraEventType.PINCH,
    { eventType: C.CameraEventType.LEFT_DRAG, modifier: C.KeyboardEventModifier.CTRL },
    { eventType: C.CameraEventType.RIGHT_DRAG, modifier: C.KeyboardEventModifier.CTRL }
  ];
  viewer.cesiumWidget.creditContainer.style.fontSize = '11px';

  let renderQueued = false;
  function renderSoon() {
    if (renderQueued) return;
    renderQueued = true;
    requestAnimationFrame(() => { renderQueued = false; scene.requestRender(); });
  }
  scene.globe.tileLoadProgressEvent.addEventListener(() => renderSoon());

  let cfg, tileset, home, photos = [], pinEntities = [], cur = -1, base = 'esri';
  let focus = { lon: 0, lat: 0, radius: 38 }, detailSSE = 5, contextSSE = 20;
  const lodStats = { boosted: 0, plain: 0, tilesets: 0, misses: [] };

  function num(v, fallback) { return typeof v === 'number' && isFinite(v) ? v : fallback; }

  function focusOf(config) {
    const c = config.center || {};
    const f = config.focus || {};
    return {
      lon: num(f.lon, c.lon),
      lat: num(f.lat, c.lat),
      radius: num(f.radius, 0) > 0 ? f.radius : 38
    };
  }

  // Cesium has one screen-space error per tileset. Raise geometricError on tiles
  // that intersect the focus so they refine to detailSSE while the tileset
  // threshold stays at contextSSE. Rewriting the JSON covers nested DJI tilesets.
  function installLodRewrite() {
    const boost = contextSSE / detailSSE;
    if (!(boost > 1.05) || !isFinite(focus.lon) || !isFinite(focus.lat)) return;
    const focusCart = C.Cartesian3.fromDegrees(focus.lon, focus.lat, 0);
    const enuInv = C.Matrix4.inverse(C.Transforms.eastNorthUpToFixedFrame(focusCart), new C.Matrix4());
    const rewritten = new WeakSet();
    const scratch = new C.Cartesian3();

    function toEN(cartesian) {
      return C.Matrix4.multiplyByPoint(enuInv, cartesian, new C.Cartesian3());
    }
    function cross(o, a, b) { return (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x); }
    function hull(pts) {
      const p = pts.slice().sort((a, b) => a.x - b.x || a.y - b.y);
      if (p.length <= 2) return p;
      const lower = [];
      for (let i = 0; i < p.length; i++) {
        while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p[i]) <= 0) lower.pop();
        lower.push(p[i]);
      }
      const upper = [];
      for (let i = p.length - 1; i >= 0; i--) {
        while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p[i]) <= 0) upper.pop();
        upper.push(p[i]);
      }
      lower.pop(); upper.pop();
      return lower.concat(upper);
    }
    function insidePoly(pt, poly) {
      let c = false;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const yi = poly[i].y, yj = poly[j].y;
        if ((yi > pt.y) !== (yj > pt.y) && pt.x < (poly[j].x - poly[i].x) * (pt.y - yi) / (yj - yi) + poly[i].x) c = !c;
      }
      return c;
    }
    function segDist(p, a, b) {
      const vx = b.x - a.x, vy = b.y - a.y, l2 = vx * vx + vy * vy;
      if (l2 === 0) return Math.hypot(p.x - a.x, p.y - a.y);
      const t = Math.max(0, Math.min(1, ((p.x - a.x) * vx + (p.y - a.y) * vy) / l2));
      return Math.hypot(p.x - (a.x + t * vx), p.y - (a.y + t * vy));
    }
    function horizDist(points) {
      const poly = hull(points);
      if (poly.length === 0) return Infinity;
      if (poly.length < 3) return Math.min.apply(null, poly.map((q) => Math.hypot(q.x, q.y)));
      const origin = { x: 0, y: 0 };
      if (insidePoly(origin, poly)) return 0;
      let d = Infinity;
      for (let i = 0; i < poly.length; i++) d = Math.min(d, segDist(origin, poly[i], poly[(i + 1) % poly.length]));
      return d;
    }
    function applyWorld(world, x, y, z) {
      scratch.x = x; scratch.y = y; scratch.z = z;
      return toEN(C.Matrix4.multiplyByPoint(world, scratch, new C.Cartesian3()));
    }
    function intersects(vol, world) {
      if (!vol) return true;
      if (vol.box) {
        const b = vol.box, pts = [];
        for (let sx = -1; sx <= 1; sx += 2)
          for (let sy = -1; sy <= 1; sy += 2)
            for (let sz = -1; sz <= 1; sz += 2)
              pts.push(applyWorld(world,
                b[0] + sx * b[3] + sy * b[6] + sz * b[9],
                b[1] + sx * b[4] + sy * b[7] + sz * b[10],
                b[2] + sx * b[5] + sy * b[8] + sz * b[11]));
        return horizDist(pts) <= focus.radius;
      }
      if (vol.sphere) {
        const s = vol.sphere;
        const p = applyWorld(world, s[0], s[1], s[2]);
        return Math.hypot(p.x, p.y) - s[3] <= focus.radius;
      }
      if (vol.region) {
        const west = C.Math.toDegrees(vol.region[0]), south = C.Math.toDegrees(vol.region[1]);
        const east = C.Math.toDegrees(vol.region[2]), north = C.Math.toDegrees(vol.region[3]);
        const latPad = focus.radius / 110540;
        const lonPad = focus.radius / (111320 * Math.cos(C.Math.toRadians(focus.lat)));
        return focus.lat <= north + latPad && focus.lat >= south - latPad && focus.lon <= east + lonPad && focus.lon >= west - lonPad;
      }
      return true;
    }
    function walk(tile, parentWorld) {
      let world = parentWorld;
      if (tile.transform) world = C.Matrix4.multiply(parentWorld, C.Matrix4.fromArray(tile.transform), new C.Matrix4());
      const hit = intersects(tile.boundingVolume, world);
      if (hit && tile.geometricError > 0) { tile.geometricError *= boost; lodStats.boosted++; }
      else lodStats.plain++;
      const kids = tile.children || [];
      for (let i = 0; i < kids.length; i++) walk(kids[i], world);
    }
    function applyLod(json) {
      if (!json || !json.root || !json.root.boundingVolume || rewritten.has(json)) return false;
      rewritten.add(json);
      lodStats.tilesets++;
      const ident = C.Matrix4.clone(C.Matrix4.IDENTITY, new C.Matrix4());
      const rootWorld = json.root.transform ? C.Matrix4.multiply(ident, C.Matrix4.fromArray(json.root.transform), new C.Matrix4()) : ident;
      if (json.geometricError > 0 && intersects(json.root.boundingVolume, rootWorld)) json.geometricError *= boost;
      walk(json.root, ident);
      return true;
    }
    function ours(url) {
      return url.indexOf(dataBase) === 0 || (url.indexOf('://') === -1 && /\.json(\?|$)/i.test(url));
    }
    const origJson = C.Resource.prototype.fetchJson;
    C.Resource.prototype.fetchJson = function () {
      const url = String(this.url || '');
      const pending = origJson.apply(this, arguments);
      if (!pending || !pending.then) return pending;
      if (!ours(url)) {
        if (lodStats.misses.length < 4) lodStats.misses.push(url.slice(0, 180));
        return pending;
      }
      return pending.then((json) => { applyLod(json); return json; });
    };
    // Nested DJI tilesets arrive as array buffers, not fetchJson.
    const origBuf = C.Resource.prototype.fetchArrayBuffer;
    C.Resource.prototype.fetchArrayBuffer = function () {
      const url = String(this.url || '');
      const pending = origBuf.apply(this, arguments);
      if (!pending || !pending.then || !ours(url) || !/\.json(\?|$)/i.test(url)) return pending;
      return pending.then((buf) => {
        if (!buf || buf.byteLength < 2 || buf.byteLength > 8000000) return buf;
        const bytes = new Uint8Array(buf);
        let i = 0;
        while (i < 8 && (bytes[i] === 32 || bytes[i] === 9 || bytes[i] === 10 || bytes[i] === 13)) i++;
        if (bytes[i] !== 0x7b) return buf;
        try {
          const json = JSON.parse(new TextDecoder().decode(bytes));
          if (!applyLod(json)) return buf;
          const out = new TextEncoder().encode(JSON.stringify(json));
          return out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength);
        } catch (err) {
          console.warn('lod rewrite', err);
          return buf;
        }
      });
    };
  }

  function overviewOffset() {
    const cam = cfg.camera || {};
    return {
      heading: num(cam.heading, 0),
      pitch: num(cam.pitch, -30),
      range: num(cam.range, 250)
    };
  }
  function targetSphere() {
    const cam = cfg.camera || {};
    const target = C.Cartesian3.fromDegrees(cfg.center.lon, cfg.center.lat, num(cam.targetHeight, 15));
    return new C.BoundingSphere(target, 1);
  }
  function setHome() {
    const o = overviewOffset();
    home = targetSphere();
    viewer.camera.flyToBoundingSphere(home, {
      duration: 0,
      offset: new C.HeadingPitchRange(C.Math.toRadians(o.heading), C.Math.toRadians(o.pitch), o.range)
    });
    renderSoon();
  }
  function flyLook(heading, pitch, range) {
    viewer.camera.flyToBoundingSphere(targetSphere(), {
      duration: 1.2,
      offset: new C.HeadingPitchRange(C.Math.toRadians(heading), C.Math.toRadians(pitch), range),
      complete: renderSoon,
      cancel: renderSoon
    });
  }
  function flyPose(v) {
    viewer.camera.flyTo({
      destination: C.Cartesian3.fromDegrees(v.lon, v.lat, num(v.h, 80)),
      orientation: {
        heading: C.Math.toRadians(num(v.heading, 0)),
        pitch: C.Math.toRadians(num(v.pitch, -30)),
        roll: 0
      },
      duration: 1.2,
      complete: renderSoon,
      cancel: renderSoon
    });
  }
  function setActiveView(id) {
    const buttons = $('views').querySelectorAll('button');
    for (let i = 0; i < buttons.length; i++) buttons[i].classList.toggle('on', buttons[i].dataset.view === id);
  }
  function buildViews() {
    const o = overviewOffset();
    const oblique = Math.max(80, focus.radius * 2.5);
    const top = Math.max(95, focus.radius * 3);
    const pitch = -35;
    // Heading is the direction the camera looks. North means the camera sits north of the church.
    const items = [
      { id: 'overview', name: 'Overview', title: 'Default view', run: () => flyLook(o.heading, o.pitch, o.range) },
      { id: 'north', name: 'North', title: 'Oblique from the north', run: () => flyLook(180, pitch, oblique) },
      { id: 'south', name: 'South', title: 'Oblique from the south', run: () => flyLook(0, pitch, oblique) },
      { id: 'east', name: 'East', title: 'Oblique from the east', run: () => flyLook(270, pitch, oblique) },
      { id: 'west', name: 'West', title: 'Oblique from the west', run: () => flyLook(90, pitch, oblique) },
      { id: 'top', name: 'Top-down', title: 'Straight down', run: () => flyLook(o.heading, -89, top) }
    ];
    // Featured photos become go-to buttons that put the camera where the photo was taken.
    photos.forEach((p, i) => {
      if (!p.featured || !isFinite(p.yaw)) return;
      items.push({ id: 'photo-' + i, name: '★ ' + (p.caption || p.name).slice(0, 32), title: p.caption || p.name, run: () => flyToPhoto(p) });
    });
    const extra = Array.isArray(cfg.views) ? cfg.views : [];
    extra.forEach((v, i) => {
      if (!v || typeof v.name !== 'string' || !isFinite(v.lon) || !isFinite(v.lat)) return;
      items.push({ id: 'custom-' + i, name: v.name, title: v.name, run: () => flyPose(v) });
    });
    items.push({
      id: 'reset', name: 'Reset', title: 'Back to the default view',
      run: () => { flyLook(o.heading, o.pitch, o.range); setActiveView('overview'); }
    });
    const nav = $('views');
    nav.textContent = '';
    items.forEach((item) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.view = item.id;
      b.textContent = item.name;
      b.title = item.title;
      b.onclick = () => {
        if (!cfg) return;
        item.run();
        if (item.id !== 'reset') setActiveView(item.id);
        renderSoon();
      };
      nav.appendChild(b);
    });
    setActiveView('overview');
  }

  // Severity colours for picked pins (Pick-3DViewerPins.ps1); plain photos stay orange.
  const SEV = { note: { color: '#4F9FD8', label: 'Note' }, monitor: { color: '#F2B33D', label: 'Monitor' }, repair: { color: '#E5483B', label: 'Repair' } };
  const pinImages = {};
  function pinImage(color) {
    color = color || '#EF6B1A';
    if (pinImages[color]) return pinImages[color];
    const cv = document.createElement('canvas'); cv.width = cv.height = 44;
    const g = cv.getContext('2d');
    g.beginPath(); g.arc(22, 22, 18, 0, Math.PI * 2); g.fillStyle = color; g.fill();
    g.lineWidth = 3; g.strokeStyle = '#fff'; g.stroke();
    g.fillStyle = '#fff'; g.fillRect(12, 16, 20, 13); g.fillRect(17, 13, 8, 4);
    g.beginPath(); g.arc(22, 22.5, 4.2, 0, Math.PI * 2); g.fillStyle = color; g.fill();
    return (pinImages[color] = cv);
  }
  const photoHeight = (h) => Math.max(0.5, (h == null ? 30 : h) + (cfg.photoHeightAdjust || 0));
  // Camera position of a photo: same rule as before picked pins, so existing links place pins where they did.
  const camHeight = (h) => Math.max(2, (h || 30) + (cfg.photoHeightAdjust || 0));
  const hasTarget = (p) => isFinite(p.tLat) && isFinite(p.tLon);
  const picked = (p) => !!(p.caption || p.severity || p.featured);
  function stripLabel(p) { return p.caption || p.name; }

  function addPhotos() {
    const strip = $('strip');
    photos.forEach((p, i) => {
      const sev = SEV[p.severity];
      const cam = C.Cartesian3.fromDegrees(p.lon, p.lat, camHeight(p.relAlt));
      // A picked photo with a rangefinder target is pinned on the spot it shows, with a line back to the camera.
      const onTarget = picked(p) && hasTarget(p);
      const pos = onTarget ? C.Cartesian3.fromDegrees(p.tLon, p.tLat, photoHeight(p.tAlt)) : cam;
      const size = p.featured ? 40 : 30;
      const opts = {
        position: pos,
        billboard: { image: pinImage(sev && sev.color), width: size, height: size, disableDepthTestDistance: Number.POSITIVE_INFINITY },
        polyline: { positions: onTarget ? [cam, pos] : [pos, C.Cartesian3.fromDegrees(p.lon, p.lat, 0)], width: 1.5,
          material: C.Color.WHITE.withAlpha(onTarget ? 0.35 : 0.55) },
        properties: { photoIndex: i }
      };
      if (p.featured && p.caption) opts.label = { text: p.caption, font: '600 13px system-ui, sans-serif', fillColor: C.Color.WHITE,
        showBackground: true, backgroundColor: C.Color.fromCssColorString('#0a0d12').withAlpha(0.85),
        pixelOffset: new C.Cartesian2(0, -30), disableDepthTestDistance: Number.POSITIVE_INFINITY,
        distanceDisplayCondition: new C.DistanceDisplayCondition(0, 400) };
      const e = viewer.entities.add(opts);
      pinEntities.push(e);
      const b = document.createElement('button');
      b.type = 'button';
      b.title = stripLabel(p);
      b.innerHTML = '<img loading="lazy" alt="" src="' + dataBase + p.thumb + '">';
      if (p.featured || sev) {
        const bd = document.createElement('span'); bd.className = 'badge';
        if (sev) { const dot = document.createElement('i'); dot.style.background = sev.color; bd.appendChild(dot); }
        if (p.featured) bd.appendChild(document.createTextNode('★'));
        b.appendChild(bd);
      }
      b.onclick = () => { openPhoto(i); flyToPhoto(p); };
      strip.appendChild(b);
    });
    $('stripWrap').hidden = photos.length === 0;
    buildFilter();
    renderSoon();
  }

  // Fly to where the photo was taken, looking the way the camera looked.
  function flyToPhoto(p) {
    if (!isFinite(p.yaw) || !isFinite(p.pitch)) return;
    viewer.camera.flyTo({
      destination: C.Cartesian3.fromDegrees(p.lon, p.lat, camHeight(p.relAlt)),
      orientation: { heading: C.Math.toRadians(p.yaw), pitch: C.Math.toRadians(Math.max(-89.9, p.pitch)), roll: 0 },
      duration: 1.2, complete: renderSoon, cancel: renderSoon
    });
  }

  // Strip filter: shown only when the publisher picked featured photos or severities.
  let stripFilter = 'all';
  function buildFilter() {
    const box = $('stripFilter'); if (!box) return;
    const opts = [['all', 'All']];
    if (photos.some((p) => p.featured)) opts.push(['featured', '★ Featured']);
    Object.keys(SEV).reverse().forEach((k) => { if (photos.some((p) => p.severity === k)) opts.push([k, SEV[k].label]); });
    box.hidden = opts.length < 2;
    box.textContent = '';
    opts.forEach(([id, name]) => {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = name; b.dataset.f = id;
      b.classList.toggle('on', id === stripFilter);
      b.onclick = () => { stripFilter = id; applyFilter(); };
      box.appendChild(b);
    });
  }
  const passes = (p) => stripFilter === 'all' || (stripFilter === 'featured' ? p.featured : p.severity === stripFilter);
  function applyFilter() {
    const on = $('btnPhotos').classList.contains('on');
    [...$('strip').children].forEach((b, k) => { b.hidden = !passes(photos[k]); });
    pinEntities.forEach((e, k) => { e.show = on && passes(photos[k]); });
    [...$('stripFilter').children].forEach((b) => b.classList.toggle('on', b.dataset.f === stripFilter));
    renderSoon();
  }

  function openPhoto(i) {
    cur = (i + photos.length) % photos.length;
    const p = photos[cur];
    const im = $('lbImg');
    im.src = dataBase + p.thumb;
    const full = new Image();
    full.onload = () => { if (cur === photos.indexOf(p)) im.src = full.src; };
    full.src = dataBase + p.full;
    const bits = [p.caption || '', SEV[p.severity] ? SEV[p.severity].label : '', p.date ? p.date.slice(0, 16) : '',
      p.relAlt != null ? Math.round(p.relAlt * 3.28084) + ' ft AGL' : '',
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

  const HELP_KEY = 'novakgs-viewer-help-dismissed';
  function helpHidden() { try { return localStorage.getItem(HELP_KEY) === '1'; } catch (e) { return false; } }
  function dismissHelp() {
    $('help').hidden = true;
    try { localStorage.setItem(HELP_KEY, '1'); } catch (e) {}
  }
  function openHelp() { $('help').hidden = false; }
  $('btnHelp').onclick = openHelp;
  $('helpClose').onclick = dismissHelp;
  $('helpDismiss').onclick = dismissHelp;
  if (!helpHidden()) openHelp();

  document.addEventListener('keydown', (e) => {
    if (!$('help').hidden && e.key === 'Escape') { dismissHelp(); return; }
    if ($('lightbox').hidden) { if (e.key === 'Escape' && measuring) stopMeasure(); if (e.key === 'Escape' && noting && e.target.id !== 'noteText') stopNotes(); return; }
    if (e.key === 'Escape') $('lightbox').hidden = true;
    if (e.key === 'ArrowLeft') openPhoto(cur - 1);
    if (e.key === 'ArrowRight') openPhoto(cur + 1);
  });

  // ---- measure: click two points on the model or ground ----
  let measuring = false, mPts = [], mEnts = [];
  function clearMeasure() { mEnts.forEach((e) => viewer.entities.remove(e)); mEnts = []; mPts = []; renderSoon(); }
  function stopMeasure() { measuring = false; $('btnMeasure').classList.remove('on'); $('hint').hidden = true; }
  $('btnMeasure').onclick = () => {
    if (measuring) { stopMeasure(); clearMeasure(); return; }
    if (noting) stopNotes();
    measuring = true; clearMeasure(); $('btnMeasure').classList.add('on');
    $('hint').hidden = false; $('hint').textContent = 'Measure: click a first point on the model.';
    renderSoon();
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
  // ---- my notes: a viewer drops notes on the model; kept only in this browser ----
  const NOTES_KEY = 'novakgs-notes-' + (slug || dq || '');
  let noting = false, notes = [], noteEnts = [];
  const escHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function saveNotes() { try { localStorage.setItem(NOTES_KEY, JSON.stringify(notes)); } catch (e) {} }
  function drawNotes() {
    noteEnts.forEach((e) => viewer.entities.remove(e)); noteEnts = [];
    notes.forEach((n, i) => {
      noteEnts.push(viewer.entities.add({
        position: C.Cartesian3.fromDegrees(n.lon, n.lat, n.h),
        point: { pixelSize: 12, color: C.Color.WHITE, outlineColor: C.Color.fromCssColorString('#1F3444'), outlineWidth: 3,
          disableDepthTestDistance: Number.POSITIVE_INFINITY },
        label: { text: n.text, font: '600 13px system-ui, sans-serif', fillColor: C.Color.fromCssColorString('#1d2733'),
          showBackground: true, backgroundColor: C.Color.WHITE.withAlpha(0.92), pixelOffset: new C.Cartesian2(0, -20),
          disableDepthTestDistance: Number.POSITIVE_INFINITY, distanceDisplayCondition: new C.DistanceDisplayCondition(0, 300) },
        properties: { noteIndex: i }
      }));
    });
    renderSoon();
  }
  function loadNotes() {
    try { notes = JSON.parse(localStorage.getItem(NOTES_KEY) || '[]'); } catch (e) { notes = []; }
    if (!Array.isArray(notes)) notes = [];
    notes = notes.filter((n) => n && isFinite(n.lon) && isFinite(n.lat) && isFinite(n.h) && typeof n.text === 'string');
    drawNotes();
  }
  function hintHtml(html) { const h = $('hint'); h.innerHTML = html; h.hidden = false; return h; }
  function stopNotes() { noting = false; $('btnNotes').classList.remove('on'); $('hint').hidden = true; }
  $('btnNotes').onclick = () => {
    if (noting) { stopNotes(); return; }
    if (measuring) { stopMeasure(); clearMeasure(); }
    noting = true; $('btnNotes').classList.add('on');
    hintHtml('<b>My notes.</b> Click the model to drop a note. Notes are saved in this browser only; nobody else sees them.' +
      (notes.length ? ' <button type="button" class="linkish" id="notesClear">Delete all ' + notes.length + '</button>' : ''));
    const c = $('notesClear');
    if (c) c.onclick = () => { notes = []; saveNotes(); drawNotes(); stopNotes(); };
  };
  function askNote(cart) {
    const g = C.Cartographic.fromCartesian(cart);
    const h = hintHtml('<label for="noteText"><b>Note for this spot</b></label>' +
      '<input id="noteText" maxlength="120" placeholder="e.g. ask about this seam">' +
      '<div class="hint-row"><button type="button" id="noteSave">Save</button><button type="button" id="noteCancel">Cancel</button></div>');
    const input = $('noteText'); input.focus();
    const save = () => {
      const text = input.value.trim(); if (!text) { input.focus(); return; }
      notes.push({ lon: C.Math.toDegrees(g.longitude), lat: C.Math.toDegrees(g.latitude), h: g.height, text: text, t: Date.now() });
      saveNotes(); drawNotes(); $('btnNotes').onclick(); $('btnNotes').onclick();
    };
    $('noteSave').onclick = save;
    $('noteCancel').onclick = () => { h.hidden = true; if (noting) { noting = false; $('btnNotes').onclick(); } };
    input.onkeydown = (e) => { if (e.key === 'Enter') save(); if (e.key === 'Escape') $('noteCancel').onclick(); };
  }
  function showNote(i) {
    const n = notes[i]; if (!n) return;
    hintHtml('<b>My note</b><br>' + escHtml(n.text) + '<div class="hint-row"><button type="button" id="noteDel">Delete</button><button type="button" id="noteClose">Close</button></div>');
    $('noteDel').onclick = () => { notes.splice(i, 1); saveNotes(); drawNotes(); $('hint').hidden = true; };
    $('noteClose').onclick = () => { $('hint').hidden = true; };
  }

  const handler = new C.ScreenSpaceEventHandler(scene.canvas);
  handler.setInputAction((ev) => {
    if (noting) { const p = pickPoint(ev.position); if (p) askNote(p); return; }
    if (measuring) {
      const p = pickPoint(ev.position); if (!p) return;
      if (mPts.length === 2) clearMeasure();
      mPts.push(p);
      mEnts.push(viewer.entities.add({ position: p, point: { pixelSize: 9, color: C.Color.fromCssColorString('#EF6B1A'),
        outlineColor: C.Color.WHITE, outlineWidth: 2, disableDepthTestDistance: Number.POSITIVE_INFINITY } }));
      if (mPts.length === 1) { $('hint').textContent = 'Now click the second point.'; renderSoon(); return; }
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
      renderSoon();
      return;
    }
    const f = scene.pick(ev.position);
    if (f && f.id && f.id.properties && f.id.properties.photoIndex) openPhoto(f.id.properties.photoIndex.getValue());
    else if (f && f.id && f.id.properties && f.id.properties.noteIndex) showNote(f.id.properties.noteIndex.getValue());
  }, C.ScreenSpaceEventType.LEFT_CLICK);

  $('btnBase').onclick = () => {
    const layers = viewer.imageryLayers; layers.removeAll();
    base = base === 'esri' ? 'osm' : 'esri';
    layers.add(new C.ImageryLayer(base === 'esri' ? esri : osm));
    $('btnBase').textContent = base === 'esri' ? 'Map' : 'Satellite';
    renderSoon();
  };
  $('btnPhotos').onclick = () => {
    const on = $('btnPhotos').classList.toggle('on');
    $('strip').style.display = on ? '' : 'none';
    $('stripFilter').style.display = on ? '' : 'none';
    applyFilter();
  };

  async function main() {
    const r = await fetch(dataBase + 'config.json', { cache: 'no-cache' });
    if (!r.ok) throw new Error('This viewer link was not found.');
    cfg = await r.json();
    document.title = cfg.title + ' | 3D Viewer | Novak|GS';
    $('title').textContent = cfg.title;
    $('sub').textContent = [cfg.client, cfg.job ? 'Job ' + cfg.job : '', 'Drag to pan, scroll to zoom'].filter(Boolean).join('  \u00b7  ');
    focus = focusOf(cfg);
    detailSSE = num(cfg.focusScreenSpaceError, num(cfg.maximumScreenSpaceError, 5));
    contextSSE = num(cfg.contextScreenSpaceError, 20);
    if (!(contextSSE > detailSSE)) contextSSE = detailSSE;
    buildViews();
    setHome();
    installLodRewrite();

    const split = contextSSE > detailSSE + 0.5;
    tileset = await C.Cesium3DTileset.fromUrl(dataBase + cfg.tileset, {
      maximumScreenSpaceError: split ? contextSSE : detailSSE,
      skipLevelOfDetail: false,
      preferLeaves: false,
      loadSiblings: false,
      cacheBytes: 256 * 1024 * 1024,
      maximumCacheOverflowBytes: 128 * 1024 * 1024
    });
    if (cfg.heightOffset) {
      const surf = C.Cartesian3.fromDegrees(cfg.center.lon, cfg.center.lat, 0);
      const up = C.Ellipsoid.WGS84.geodeticSurfaceNormal(surf, new C.Cartesian3());
      tileset.modelMatrix = C.Matrix4.fromTranslation(C.Cartesian3.multiplyByScalar(up, cfg.heightOffset, new C.Cartesian3()));
    }
    if (cfg.clip && cfg.clip.radius) {          // keep only a circle around the subject; trims Terra's ragged edges
      const lat = cfg.clip.lat || cfg.center.lat, lon = cfg.clip.lon || cfg.center.lon, rad = cfg.clip.radius, pts = [];
      for (let i = 0; i < 64; i++) {
        const a = (i / 64) * Math.PI * 2;
        pts.push(lon + (rad * Math.sin(a)) / (111320 * Math.cos(C.Math.toRadians(lat))), lat + (rad * Math.cos(a)) / 110540);
      }
      tileset.clippingPolygons = new C.ClippingPolygonCollection({
        polygons: [new C.ClippingPolygon({ positions: C.Cartesian3.fromDegreesArray(pts) })], inverse: true
      });
    }
    scene.primitives.add(tileset);
    tileset.tileLoad.addEventListener(() => renderSoon());
    tileset.initialTilesLoaded.addEventListener(() => { status(''); renderSoon(); });
    tileset.allTilesLoaded.addEventListener(() => renderSoon());
    tileset.tileFailed.addEventListener((e) => console.warn('tile failed', e.url, e.message));
    window.__viewer = viewer;
    window.__tileset = tileset;
    window.__viewerStats = { detailSSE, contextSSE, focus, lod: lodStats, split };

    if (cfg.photos) {
      const pr = await fetch(dataBase + cfg.photos, { cache: 'no-cache' });
      if (pr.ok) { photos = await pr.json(); addPhotos(); if (photos.some((p) => p.featured)) buildViews(); }
    }
    loadNotes();
  }
  main().catch((e) => { console.error(e); status(e.message || 'Could not load this viewer.'); });
})();
