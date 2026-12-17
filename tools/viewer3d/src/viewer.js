// Novak Geospatial Solutions 3D client page viewer, v1.
// Each job folder holds index.html (a tiny shell), manifest.json and model/tileset.json (DJI Terra 3D Tiles).
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { Line2 } from 'three/addons/lines/Line2.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { LineGeometry } from 'three/addons/lines/LineGeometry.js';
import { TilesRenderer } from '3d-tiles-renderer/three';
import { ReorientationPlugin, GLTFExtensionsPlugin } from '3d-tiles-renderer/three/plugins';

const FT = 3.2808333333;               // US survey feet per meter
const LIB = new URL('./', import.meta.url).href;
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const num = (v, d = 0) => Number(v).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const size = (b) => !b ? '' : b > 1e9 ? `${num(b / 1e9, 1)} GB` : b > 1e6 ? `${num(b / 1e6, 1)} MB` : `${num(Math.max(b / 1e3, 1))} KB`;
const ft = (m) => `${num(m * FT, m * FT < 100 ? 1 : 0)} ft`;
const fdate = (s) => { if (!s) return ''; const d = new Date(String(s).length === 10 ? s + 'T12:00:00' : s); return isNaN(d) ? String(s) : d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }); };

// ------------------------------------------------------------------ page shell
document.body.insertAdjacentHTML('afterbegin', `
<div id="app">
 <header>
  <img src="${LIB}logo.png" alt="Novak Geospatial Solutions">
  <div class="t"><div class="k" id="kicker">3D Model</div><b id="title">Loading…</b><span id="sub"></span></div>
  <div class="tools">
   <button class="tb" id="toggle">Panel</button>
   <button class="tb" id="mDist" title="Measure a distance between two points">Distance</button>
   <button class="tb" id="mHeight" title="Measure the height between two points">Height</button>
   <button class="tb" id="mArea" title="Measure a flat (plan) area">Area</button>
   <button class="tb wide" id="mClear" title="Clear all measurements">Clear</button>
   <button class="tb wide" id="home" title="Show the whole model">Fit Model</button>
   <button class="tb wide" id="shot" title="Save a picture of this view">Save Image</button>
   <button class="tb hot" id="flythru" style="display:none">Play Fly-Thru</button>
  </div>
 </header>
 <main>
  <aside id="panel">
   <div class="tabs"><button data-p="display" class="on">Display</button><button data-p="measure">Measurements</button><button data-p="downloads">Downloads</button><button data-p="about">About</button></div>
   <div class="panes">
    <div class="pane on" id="p_display"></div><div class="pane" id="p_measure"></div><div class="pane" id="p_downloads"></div><div class="pane" id="p_about"></div>
   </div>
  </aside>
  <div id="map">
   <div class="views" id="views"></div>
   <div id="labels"></div>
   <div class="legend" id="legend"><svg viewBox="-50 -50 100 100" id="compass" aria-label="Compass, click to face north"><circle r="46" fill="#fff" stroke="#d9dee4" stroke-width="3"/><g id="rose"><path d="M0-40 9 0H-9z" fill="#EF6B1A"/><path d="M0 40 9 0H-9z" fill="#1F3444"/><text y="-22" text-anchor="middle" font-size="15" font-weight="700" fill="#fff" dominant-baseline="middle">N</text></g></svg><div class="lt"><b>Units</b>US survey feet<br>Drag to orbit · right-drag to pan</div></div>
   <div id="load"><span>Loading model</span><i><u></u></i></div>
   <div id="hint"><span id="hintText"></span><button id="hintDone" class="go" style="display:none">Finish</button><button id="hintCancel">Cancel</button></div>
   <div id="err"></div>
  </div>
 </main>
 <footer><span>Visualization and planning product, not a land survey; not for boundary, legal, or engineering determinations.</span><span id="foot"></span><span class="tag">ELEVATED DATA | GROUNDED TRUTH</span></footer>
</div>
<div id="vid"><div class="box"><div class="bar"><span id="vidTitle">Fly-Thru</span><button id="vidClose">Close</button></div><video id="vidEl" controls playsinline preload="none"></video></div></div>`);

function fail(msg) { const e = $('err'); e.innerHTML = msg; e.style.display = 'flex'; $('load').style.display = 'none'; }

// tabs and phone drawer
document.querySelectorAll('.tabs button').forEach((b) => b.onclick = () => {
  document.querySelectorAll('.tabs button').forEach((x) => x.classList.toggle('on', x === b));
  document.querySelectorAll('.pane').forEach((p) => p.classList.toggle('on', p.id === 'p_' + b.dataset.p));
});
$('toggle').onclick = () => $('panel').classList.toggle('open');
const showTab = (p) => document.querySelector(`.tabs button[data-p="${p}"]`).click();

// ------------------------------------------------------------------ manifest
let M = {};
try { const r = await fetch('manifest.json', { cache: 'no-cache' }); if (r.ok) M = await r.json(); } catch {}
const siteName = M.site || M.title || 'Project 3D Model';
document.title = `${siteName} | Novak Geospatial Solutions™`;
$('title').textContent = siteName;
$('kicker').textContent = M.kicker || '3D Model';
$('sub').textContent = [M.client && `Prepared for ${M.client}`, M.location, M.captured && `Captured ${fdate(M.captured)}`].filter(Boolean).join(' · ');
$('foot').textContent = `Novak Geospatial Solutions™, a BUCK2NINETY LLC company${M.job ? ' · Job ' + M.job : ''}`;

// ------------------------------------------------------------------ three.js scene
const host = $('map');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, alpha: true });
} catch { fail('This page needs a browser with 3D graphics (WebGL) turned on.<br>Please try Chrome, Edge, Safari or Firefox on a recent computer or phone.'); throw new Error('no webgl'); }
const PHONE = !!window.NV_PHONE;  // phone layout (/phone/v1/): fewer pixels and a little less detail, so the model loads faster on cell data
renderer.setPixelRatio(Math.min(devicePixelRatio, PHONE ? 1.5 : 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
host.prepend(renderer.domElement);
const labels = new CSS2DRenderer({ element: $('labels') });
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 10000);
scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8478, 1.6));
const sun = new THREE.DirectionalLight(0xffffff, 1.8); sun.position.set(-0.5, 1, 0.35); scene.add(sun);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true; controls.dampingFactor = 0.12; controls.screenSpacePanning = true;
controls.maxPolarAngle = Math.PI * 0.495;
controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };

const tilesetUrl = new URL(M.tileset || 'model/tileset.json', location.href).href;
const tiles = new TilesRenderer(tilesetUrl);
const draco = new DRACOLoader().setDecoderPath(LIB + 'draco/');
tiles.registerPlugin(new GLTFExtensionsPlugin({ dracoLoader: draco }));
tiles.registerPlugin(new ReorientationPlugin({ recenter: true }));
const DETAIL = PHONE ? 3 : 2;     // Terra tilesets use large geometric errors; 16 (the default) looks blurry
tiles.errorTarget = DETAIL;
tiles.setCamera(camera);
tiles.setResolutionFromRenderer(camera, renderer);
scene.add(tiles.group);

// display modes: Photo Texture shows the Terra texture as captured (no added lighting); Shaded is a clay model
let mode = 'photo';
const clay = new THREE.MeshStandardMaterial({ color: 0xd8d2c8, roughness: 0.92, metalness: 0, side: THREE.DoubleSide });
function styleMesh(m) {
  if (!m.isMesh) return;
  if (!m.userData.orig) {
    const o = Array.isArray(m.material) ? m.material[0] : m.material;
    m.userData.orig = o;
    m.userData.photo = new THREE.MeshBasicMaterial({ map: o.map || null, color: o.map ? 0xffffff : (o.color || new THREE.Color(0xcccccc)), side: THREE.DoubleSide,
      vertexColors: !!m.geometry.attributes.color && !o.map });
    if (!m.geometry.attributes.normal) m.geometry.computeVertexNormals();
  }
  m.material = mode === 'photo' ? m.userData.photo : clay;
}
tiles.addEventListener('load-model', ({ scene: s }) => s.traverse(styleMesh));
tiles.addEventListener('dispose-model', ({ scene: s }) => s.traverse((m) => { if (m.userData.photo) m.userData.photo.dispose(); }));
function setMode(m) { mode = m; tiles.group.traverse(styleMesh); }

// ------------------------------------------------------------------ frame: center, radius, north
const sphere = new THREE.Sphere();
let north = new THREE.Vector3(0, 0, -1), east = new THREE.Vector3(1, 0, 0), ready = false, ground = 0;
const UP = new THREE.Vector3(0, 1, 0);
tiles.addEventListener('load-root-tileset', () => {
  tiles.group.updateMatrixWorld(true);
  tiles.getBoundingSphere(sphere);           // in tile (ECEF) space before the group transform
  const ell = tiles.ellipsoid, m = new THREE.Matrix4();
  if (sphere.center.length() > Math.min(...ell.radius) * 0.5) {      // georeferenced (DJI Terra default)
    const c = {}; ell.getPositionToCartographic(sphere.center, c);
    ell.getEastNorthUpFrame(c.lat, c.lon, c.height, m);
    const e = new THREE.Vector3(), n = new THREE.Vector3(), u = new THREE.Vector3(); m.extractBasis(e, n, u);
    north.copy(n).transformDirection(tiles.group.matrixWorld);
  } else north.set(0, 1, 0).transformDirection(tiles.group.matrixWorld);   // local model: +Y is north
  north.y = 0; north.normalize(); east.crossVectors(north, UP).normalize();
  sphere.applyMatrix4(tiles.group.matrixWorld);
  const r = Math.max(sphere.radius, 1);
  camera.near = r / 2000; camera.far = r * 60; camera.updateProjectionMatrix();
  controls.minDistance = r * 0.02; controls.maxDistance = r * 8;
  ground = sphere.center.y - r * 0.5;
  ready = true; goView('Overview', false);
});
tiles.addEventListener('load-error', (e) => { if (!ready) fail('The 3D model could not be loaded.<br>Please refresh the page. If it keeps happening, contact Novak Geospatial Solutions.'); console.warn(e); });

// ------------------------------------------------------------------ views
const VIEWS = { Overview: [-0.62, -0.78, 0.55], North: [0, 1, 0.22], East: [1, 0, 0.22], South: [0, -1, 0.22], West: [-1, 0, 0.22], Top: [0, -0.01, 1] };
$('views').innerHTML = Object.keys(VIEWS).map((k) => `<button data-v="${k}">${k}</button>`).join('');
$('views').onclick = (e) => { const b = e.target.closest('button'); if (b) goView(b.dataset.v); };
let anim = null;
function goView(name, smooth = true) {
  if (!ready) return;
  const [ex, ny, up] = VIEWS[name];
  const dir = new THREE.Vector3().addScaledVector(east, ex).addScaledVector(north, ny).addScaledVector(UP, up).normalize();
  const half = Math.min(THREE.MathUtils.degToRad(camera.fov / 2), Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect));
  const dist = sphere.radius / Math.sin(half) * (name === 'Overview' ? 0.62 : name === 'Top' ? 0.72 : 0.7);
  const to = sphere.center.clone().addScaledVector(dir, dist), tgt = sphere.center.clone();
  document.querySelectorAll('#views button').forEach((b) => b.classList.toggle('on', b.dataset.v === name));
  if (!smooth) { camera.position.copy(to); controls.target.copy(tgt); controls.update(); return; }
  const p0 = camera.position.clone(), t0 = controls.target.clone(), s = performance.now();
  anim = (now) => { let k = Math.min((now - s) / 900, 1); k = k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
    camera.position.lerpVectors(p0, to, k); controls.target.lerpVectors(t0, tgt, k); if (k >= 1) anim = null; };
}
$('home').onclick = () => goView('Overview');
controls.addEventListener('start', () => { anim = null; document.querySelectorAll('#views button').forEach((b) => b.classList.remove('on')); });
$('compass').onclick = () => {           // face north, keep the tilt and distance
  const off = camera.position.clone().sub(controls.target), h = Math.hypot(off.x, off.z);
  const to = controls.target.clone().addScaledVector(north, -h); to.y = camera.position.y;
  const p0 = camera.position.clone(), s = performance.now();
  anim = (now) => { const k = Math.min((now - s) / 700, 1); camera.position.lerpVectors(p0, to, k); if (k >= 1) anim = null; };
};

// ------------------------------------------------------------------ measuring
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
const lineMats = [];
const mGroup = new THREE.Group(); scene.add(mGroup);
const measures = []; let tool = null, draft = null, seq = 0;
function pick(ev) {
  const b = renderer.domElement.getBoundingClientRect();
  ndc.set(((ev.clientX - b.left) / b.width) * 2 - 1, -((ev.clientY - b.top) / b.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const hit = ray.intersectObject(tiles.group, true).find((h) => h.object.visible);
  return hit ? hit.point.clone() : null;
}
function lineMat(color) { const m = new LineMaterial({ color, linewidth: 3, depthTest: false, transparent: true }); m.resolution.set(host.clientWidth, host.clientHeight); lineMats.push(m); return m; }
const dotGeo = new THREE.SphereGeometry(1, 12, 8);
function dot(p, color) { const d = new THREE.Mesh(dotGeo, new THREE.MeshBasicMaterial({ color, depthTest: false })); d.position.copy(p); d.renderOrder = 10; d.userData.dot = true; return d; }
function label(text, p, cls = '') { const el = document.createElement('div'); el.className = 'mlabel ' + cls; el.innerHTML = text; const o = new CSS2DObject(el); o.position.copy(p); return o; }
function polyline(pts, color, closed) {
  const arr = []; pts.concat(closed ? [pts[0]] : []).forEach((p) => arr.push(p.x, p.y, p.z));
  const l = new Line2(new LineGeometry().setPositions(arr), lineMat(color)); l.renderOrder = 9; l.computeLineDistances(); return l;
}
function planArea(pts) {   // area projected on the horizontal plane, in square meters
  let a = 0; for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length];
    const px = p.dot(east), pz = p.dot(north), qx = q.dot(east), qz = q.dot(north); a += px * qz - qx * pz; } return Math.abs(a) / 2;
}
function build(m) {
  if (m.obj) { mGroup.remove(m.obj); m.obj.traverse((o) => { if (o.element) o.element.remove(); }); }
  const g = new THREE.Group(), pts = m.pts, orange = 0xEF6B1A, navy = 0x1F3444;
  pts.forEach((p) => g.add(dot(p, m.kind === 'height' ? orange : navy)));
  if (m.kind === 'dist' && pts.length === 2) {
    g.add(polyline(pts, navy));
    const d = pts[0].distanceTo(pts[1]); m.value = ft(d); m.sub = `${num(d, 2)} m · slope distance`;
    g.add(label(m.value, pts[0].clone().lerp(pts[1], .5)));
  } else if (m.kind === 'height' && pts.length === 2) {
    const [a, b] = pts[0].y <= pts[1].y ? pts : [pts[1], pts[0]];
    const corner = new THREE.Vector3(b.x, a.y, b.z);
    g.add(polyline([b, corner], orange)); g.add(polyline([a, corner], 0x8a96a3));
    const h = b.y - a.y, hz = a.distanceTo(corner); m.value = ft(h); m.sub = `${num(h, 2)} m vertical · ${ft(hz)} apart`;
    g.add(label(`↕ ${m.value}`, b.clone().lerp(corner, .5), 'h'));
  } else if (m.kind === 'area') {
    if (pts.length > 1) g.add(polyline(pts, navy, m.done && pts.length > 2));
    if (m.done && pts.length > 2) {
      const a = planArea(pts) * FT * FT; let per = 0; pts.forEach((p, i) => per += p.distanceTo(pts[(i + 1) % pts.length]));
      m.value = a >= 43560 * 0.5 ? `${num(a / 43560, 2)} ac` : `${num(a)} sq ft`; m.sub = `${a >= 43560 * .5 ? num(a) + ' sq ft · ' : ''}perimeter ${ft(per)} · plan area`;
      const c = pts.reduce((s, p) => s.add(p), new THREE.Vector3()).divideScalar(pts.length);
      g.add(label(m.value, c));
      const tri = new THREE.Shape(pts.map((p) => new THREE.Vector2(p.dot(east), p.dot(north))));
      const sg = new THREE.ShapeGeometry(tri), pos = sg.attributes.position;
      for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), z = pos.getY(i); const v = east.clone().multiplyScalar(x).addScaledVector(north, z);
        let best = pts[0], bd = Infinity; pts.forEach((p) => { const d = Math.hypot(p.dot(east) - x, p.dot(north) - z); if (d < bd) { bd = d; best = p; } });
        v.y = best.y + 0.05; pos.setXYZ(i, v.x, v.y, v.z); }
      const fill = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ color: 0xEF6B1A, transparent: true, opacity: .22, side: THREE.DoubleSide, depthTest: false })); fill.renderOrder = 8; g.add(fill);
    }
  }
  m.obj = g; mGroup.add(g); sizeDots(); listMeasures();
}
function sizeDots() { const r = Math.max(camera.position.distanceTo(controls.target), 1) * 0.006; mGroup.traverse((o) => { if (o.userData.dot) o.scale.setScalar(r); }); }
const NAMES = { dist: 'Distance', height: 'Height', area: 'Area' };
const HINTS = { dist: 'Click two points on the model', height: 'Click a low point, then a high point', area: 'Click the corners, then Finish' };
function setTool(t) {
  if (draft && !draft.done) cancelDraft();
  tool = tool === t ? null : t;
  ['dist', 'height', 'area'].forEach((k) => $('m' + { dist: 'Dist', height: 'Height', area: 'Area' }[k]).classList.toggle('on', tool === k));
  host.classList.toggle('measuring', !!tool);
  $('hint').style.display = tool ? 'flex' : 'none'; $('hintText').textContent = tool ? HINTS[tool] : ''; $('hintDone').style.display = 'none';
}
function cancelDraft() { if (draft) { if (draft.obj) { mGroup.remove(draft.obj); draft.obj.traverse((o) => o.element && o.element.remove()); } draft = null; } }
function finishArea() { if (!draft || draft.kind !== 'area' || draft.pts.length < 3) return; draft.done = true; build(draft); measures.push(draft); draft = null; listMeasures(); setTool(null); showTab('measure'); }
$('mDist').onclick = () => setTool('dist'); $('mHeight').onclick = () => setTool('height'); $('mArea').onclick = () => setTool('area');
$('hintCancel').onclick = () => { cancelDraft(); setTool(null); };
$('hintDone').onclick = finishArea;
$('mClear').onclick = () => { cancelDraft(); measures.splice(0).forEach((m) => { mGroup.remove(m.obj); m.obj.traverse((o) => o.element && o.element.remove()); }); listMeasures(); };
let down = null;
renderer.domElement.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY, performance.now()]; });
renderer.domElement.addEventListener('pointerup', (e) => {
  if (!tool || !down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
  const p = pick(e); if (!p) return;
  if (!draft) draft = { id: ++seq, kind: tool, pts: [] };
  if (draft.kind === 'area' && draft.pts.length > 2 && p.distanceTo(draft.pts[0]) < camera.position.distanceTo(p) * 0.02) return finishArea();
  draft.pts.push(p); build(draft);
  if (draft.kind !== 'area' && draft.pts.length === 2) { draft.done = true; measures.push(draft); draft = null; listMeasures(); setTool(null); showTab('measure'); return; }
  if (draft.kind === 'area') { $('hintDone').style.display = draft.pts.length > 2 ? 'inline-block' : 'none'; $('hintText').textContent = draft.pts.length > 2 ? `${draft.pts.length} corners · click the first corner or Finish` : HINTS.area; }
});
renderer.domElement.addEventListener('dblclick', () => finishArea());
addEventListener('keydown', (e) => { if (e.key === 'Escape') { cancelDraft(); setTool(null); } if (e.key === 'Enter') finishArea(); });
function listMeasures() {
  $('p_measure').innerHTML = `<h3>Your Measurements</h3>` + (measures.length ? `<div class="grp mlist"><div class="gh">${measures.length} on the model<button class="x" id="clearAll" style="margin-left:auto;font:700 11.5px Arial;color:var(--navy)">Clear All</button></div>${measures.map((m, i) =>
    `<div class="row" data-i="${i}"><div class="ic">${i + 1}</div><div class="nm">${NAMES[m.kind]} <span class="v">${esc(m.value)}</span><small>${esc(m.sub)}</small></div><button class="x" title="Remove" data-x="${i}">×</button></div>`).join('')}</div>`
    : `<p class="empty">Use Distance, Height or Area at the top, then click points on the model. Results show here and on the model.</p>`) +
    `<h3>How Measuring Works</h3><p class="small">Distance is the straight line between two points. Height is the vertical difference between two points. Area is the flat (plan) area inside the corners you click.</p><p class="small">Measurements are taken on the 3D model and are shown in US survey feet. They are for planning and visualization, not survey or engineering use.</p>`;
}
$('p_measure').addEventListener('click', (e) => { if (e.target.id === 'clearAll') return $('mClear').click(); const x = e.target.closest('[data-x]'); if (!x) return; const m = measures.splice(+x.dataset.x, 1)[0]; mGroup.remove(m.obj); m.obj.traverse((o) => o.element && o.element.remove()); listMeasures(); });
listMeasures();

// ------------------------------------------------------------------ display tab
const BGS = { Sky: 'linear-gradient(#cfdbe6,#eef2f5 70%)', Light: '#f4f6f8', Dark: '#1c2530' };
$('p_display').innerHTML = `
 <h3>Model Display</h3><div class="bases" id="modes"><button data-m="photo" class="on">Photo Texture</button><button data-m="shaded">Shaded</button></div>
 <p class="small">Photo Texture shows the model as captured. Shaded removes the photo so shapes and edges are easier to read.</p>
 <h3>Background</h3><div class="bases" id="bgs">${Object.keys(BGS).map((k, i) => `<button data-b="${k}"${i ? '' : ' class="on"'}>${k}</button>`).join('')}</div>
 <h3>Options</h3>
 <div class="grp"><div class="gh">Viewer</div>
  <label class="row"><span class="nm">Sharper Detail<small>Loads more detail; slower on phones</small></span><span class="sw"><input type="checkbox" id="optHi"><span></span></span></label>
  <label class="row"><span class="nm">Slow Spin<small>Turns the model slowly</small></span><span class="sw"><input type="checkbox" id="optSpin"><span></span></span></label>
 </div>`;
$('modes').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; $('modes').querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); setMode(b.dataset.m); };
$('bgs').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; $('bgs').querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); host.style.background = BGS[b.dataset.b]; };
$('optHi').onchange = (e) => { tiles.errorTarget = e.target.checked ? 0.75 : DETAIL; };
$('optSpin').onchange = (e) => { controls.autoRotate = e.target.checked; controls.autoRotateSpeed = 0.6; };

// ------------------------------------------------------------------ downloads and about
const dls = Array.isArray(M.downloads) ? M.downloads : [];
$('p_downloads').innerHTML = `<h3>Project Files</h3>` + (dls.length ? dls.map((d) => {
  const t = d.type || (String(d.file).split('.').pop() || '').toUpperCase();
  return `<a class="dl" href="${esc(d.file)}" download><span class="b ${esc(t)}">${esc(t)}</span><span><span class="n">${esc(d.name || d.file)}</span><span class="f">${esc(d.note || String(d.file).split('/').pop())}</span></span><span class="s">${size(d.bytes)}</span></a>`;
}).join('') : `<p class="empty">No files have been added to this project yet.</p>`);
const facts = [['Project', siteName], ['Client', M.client], ['Location', M.location], ['Job', M.job], ['Captured', fdate(M.captured)], ['Delivered', fdate(M.published)], ['Method', M.method || 'Drone photogrammetry (DJI Terra)'], ['Units', 'US survey feet']].filter((f) => f[1]);
$('p_about').innerHTML = `<h3>About This Model</h3><dl class="facts">${facts.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
 ${M.notes ? `<h3>Notes</h3><p class="small" style="color:var(--ink)">${esc(M.notes)}</p>` : ''}
 <h3>Using the Model</h3><p class="small">Drag to turn the model, scroll or pinch to zoom, and right-drag or two-finger drag to move it. The buttons along the top jump to set views. Click the compass to face north.</p>
 <h3>Accuracy</h3><p class="small">${esc(M.accuracy || 'Measurements are taken on the 3D model and are for planning and visualization. This is not a land survey and is not for boundary, legal, or engineering determinations.')}</p>
 <h3>Questions</h3><p class="small">Novak Geospatial Solutions™ · <a href="https://novakgs.com" target="_blank" rel="noopener">novakgs.com</a></p>`;

// fly-thru video
if (M.video) {
  $('flythru').style.display = 'inline-block';
  $('flythru').onclick = () => { const v = $('vidEl'); if (!v.src) v.src = M.video; $('vid').classList.add('on'); v.play().catch(() => {}); };
  $('vidClose').onclick = () => { $('vidEl').pause(); $('vid').classList.remove('on'); };
  $('vid').onclick = (e) => { if (e.target.id === 'vid') $('vidClose').click(); };
  $('vidTitle').textContent = `${siteName} Fly-Thru`;
}

// save image
$('shot').onclick = () => {
  render(); const a = document.createElement('a');
  a.download = `${siteName.replace(/[^\w.-]+/g, '_')}_3D_view.png`; a.href = renderer.domElement.toDataURL('image/png'); a.click();
};

// ------------------------------------------------------------------ loop
function resize() {
  const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return;
  renderer.setSize(w, h, false); renderer.domElement.style.width = w + 'px'; renderer.domElement.style.height = h + 'px';
  labels.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); tiles.setResolutionFromRenderer(camera, renderer);
  lineMats.forEach((m) => m.resolution.set(w, h));
}
new ResizeObserver(resize).observe(host); resize();
const rose = $('rose');
function render() {
  camera.updateMatrixWorld(); tiles.update(); renderer.render(scene, camera); labels.render(scene, camera);
}
let lastSize = 0;
renderer.setAnimationLoop((now) => {
  if (anim) anim(now); controls.update(); render();
  const dist = camera.position.distanceTo(controls.target); if (Math.abs(dist - lastSize) / dist > 0.05) { lastSize = dist; sizeDots(); }
  // compass: angle of north on screen
  const f = new THREE.Vector3(); camera.getWorldDirection(f); f.y = 0;
  if (f.lengthSq() > 1e-6) { f.normalize(); const a = Math.atan2(f.clone().cross(north).y, f.dot(north)); rose.setAttribute('transform', `rotate(${THREE.MathUtils.radToDeg(-a)})`); }
  const p = tiles.loadProgress, busy = ready ? p < 1 : true;
  $('load').style.display = busy ? 'flex' : 'none'; $('load').querySelector('u').style.width = `${Math.round((ready ? p : 0.1) * 100)}%`;
});
window.__v3d = { tiles, camera, controls, scene, north, east, sphere, measures, get ready() { return ready; }, goView, setMode, pick };
