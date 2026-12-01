/* Novak|GS volumetrics deliverables.
   /d/<slug> loads https://maps.novakgs.com/<slug>/config.json (no-store).
   /d/demo-volumetrics loads the placeholder config in this folder.
   ?config=<url> overrides that for local preview. Client files stay on R2. */
(function () {
  'use strict';

  var SLUG_RE = /^[a-z0-9-]{6,80}$/;
  var DEMO_SLUG = 'demo-volumetrics';
  var HELP_KEY = 'novakgs-deliverables-help-v1';
  var Z = { flight2: 200, flight1: 450, hillshade: 470, cutfill: 490, piles: 640 };

  function byId(id) { return document.getElementById(id); }

  function safeConfigUrl(raw) {
    if (!raw || typeof raw !== 'string') return '';
    var t = raw.trim();
    if (t.charAt(0) === '/' && t.charAt(1) !== '/' && t.indexOf('\\') === -1) return t;
    var u;
    try { u = new URL(t); } catch (e) { return ''; }
    if (u.username || u.password) return '';
    if (u.protocol === 'https:') return u.href;
    if (u.protocol === 'http:' && (u.hostname === 'localhost' || u.hostname === '127.0.0.1')) return u.href;
    return '';
  }

  // Join a relative path onto a config directory without encoding {z}/{x}/{y}.
  function resolveUrl(url, base) {
    if (typeof url !== 'string') return '';
    var t = url.trim();
    if (!t || /^(javascript|data|vbscript):/i.test(t)) return '';
    if (/^https?:\/\//i.test(t)) return t;
    if (t.charAt(0) === '/' && t.charAt(1) !== '/') return t;
    if (!base) return '';
    var dir = base.slice(0, base.lastIndexOf('/') + 1);
    var m = /^(https?:\/\/)/i.exec(dir);
    var prefix = m ? m[1] : '';
    var path = prefix ? dir.slice(prefix.length) : dir;
    var bits = (path + t).split('/');
    var stack = [];
    for (var i = 0; i < bits.length; i++) {
      var p = bits[i];
      if (p === '' || p === '.') {
        if (i === 0) stack.push('');
        continue;
      }
      if (p === '..') {
        if (stack.length > 1) stack.pop();
        continue;
      }
      stack.push(p);
    }
    return prefix + stack.join('/');
  }

  function isFetchable(url) {
    if (!url) return false;
    if (url.charAt(0) === '/' && url.charAt(1) !== '/') return true;
    if (/^https:\/\//i.test(url)) return true;
    return /^http:\/\/(localhost|127\.0\.0\.1)(:|\/)/i.test(url);
  }

  function num(v, fallback) {
    return typeof v === 'number' && isFinite(v) ? v : fallback;
  }

  function formatDate(s) {
    if (!s) return '';
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s));
    if (!m) return String(s);
    var d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    return d.toLocaleDateString('en-US', { timeZone: 'UTC', year: 'numeric', month: 'short', day: 'numeric' });
  }

  function formatVolume(v) {
    if (v == null || v === '') return '';
    if (typeof v === 'string' && /pending/i.test(v.trim())) return '';
    var n = typeof v === 'number' ? v : Number(String(v).replace(/,/g, ''));
    if (!isFinite(n)) return '';
    return n.toLocaleString('en-US', { maximumFractionDigits: 2 }) + ' cu yd';
  }

  function formatAttr(v) {
    if (typeof v === 'number' && isFinite(v)) return v.toLocaleString('en-US', { maximumFractionDigits: 4 });
    if (typeof v === 'boolean') return v ? 'Yes' : 'No';
    if (v && typeof v === 'object') return JSON.stringify(v).slice(0, 500);
    return String(v).slice(0, 500);
  }

  function labelFor(key, labels) {
    if (labels && labels[key]) return String(labels[key]);
    var s = String(key).replace(/_/g, ' ');
    return s.charAt(0).toUpperCase() + s.slice(1);
  }

  function safeColor(c) {
    if (typeof c !== 'string') return '#e8711a';
    var t = c.trim();
    if (/^#[0-9a-fA-F]{3,8}$/.test(t)) return t;
    if (/^rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}(\s*,\s*(0|1|0?\.\d+))?\s*\)$/.test(t)) return t;
    return '#e8711a';
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function statusOf(item) {
    var s = item && item.status;
    if (s === 'pending' || s === 'not_produced') return s;
    return 'ready';
  }

  function pageContext() {
    var qs = new URLSearchParams(location.search);
    var match = location.pathname.match(/\/d\/([a-z0-9-]{6,80})\/?$/);
    return { slug: match ? match[1] : '', configParam: qs.get('config') };
  }

  function configRequest(ctx) {
    if (ctx.configParam) {
      var safe = safeConfigUrl(ctx.configParam);
      if (!safe) return { error: 'That preview config address is not allowed. Use a site path or an https URL.' };
      return { url: safe, override: true };
    }
    if (ctx.slug === DEMO_SLUG) return { url: '/deliverables/example-config.json', override: false };
    if (ctx.slug && SLUG_RE.test(ctx.slug)) {
      return { url: 'https://maps.novakgs.com/' + ctx.slug + '/config.json', override: false };
    }
    return { error: 'This deliverables link is not valid. Open the link you were sent, or add ?config= for a preview.' };
  }

  function fail(msg) {
    byId('loading').hidden = true;
    byId('app').hidden = true;
    byId('error').hidden = false;
    byId('errorText').textContent = msg;
    byId('title').textContent = 'Deliverables unavailable';
    document.title = 'Deliverables unavailable | Novak|GS';
  }

  function metaLine(cfg) {
    var bits = [];
    if (cfg.client) bits.push(String(cfg.client));
    if (cfg.job) bits.push('Job ' + cfg.job);
    if (cfg.date) bits.push(formatDate(cfg.date));
    return bits.join('  ·  ');
  }

  function renderBanner(cfg, override) {
    var parts = [];
    if (override) parts.push('Preview: this page is using a config override and may not be the published job.');
    if (cfg.demo) parts.push('Layout preview. The map, volumes, and files on this page are placeholders, not a client delivery.');
    var el = byId('banner');
    if (!parts.length) { el.hidden = true; return; }
    el.hidden = false;
    el.textContent = parts.join(' ');
  }

  function renderReports(list) {
    var section = byId('reportSection');
    var host = byId('reportList');
    host.textContent = '';
    if (!Array.isArray(list) || !list.length) { section.hidden = true; return; }
    section.hidden = false;
    list.forEach(function (item) {
      if (!item || typeof item !== 'object') return;
      var status = statusOf(item);
      var url = resolveUrl(item.url || '', configBase);
      var ready = status === 'ready' && isFetchable(url);
      var card = document.createElement(ready ? 'a' : 'div');
      card.className = 'report' + (ready ? '' : ' is-disabled');
      if (ready) {
        card.href = url;
        card.target = '_blank';
        card.rel = 'noopener noreferrer';
      }
      var kicker = document.createElement('span');
      kicker.className = 'report-kicker';
      kicker.textContent = item.format ? String(item.format) : 'PDF';
      var title = document.createElement('span');
      title.className = 'report-title';
      title.textContent = item.title ? String(item.title) : 'Report';
      card.appendChild(kicker);
      card.appendChild(title);
      var metaBits = [];
      if (item.date) metaBits.push(formatDate(item.date));
      if (item.size) metaBits.push(String(item.size));
      if (metaBits.length) {
        var meta = document.createElement('span');
        meta.className = 'report-meta';
        meta.textContent = metaBits.join(' · ');
        card.appendChild(meta);
      }
      var foot = document.createElement('span');
      if (ready) {
        foot.className = 'report-go';
        foot.textContent = 'Open';
      } else {
        foot.className = 'report-state';
        foot.textContent = status === 'pending' ? 'In progress' : 'Not yet produced';
      }
      card.appendChild(foot);
      host.appendChild(card);
    });
  }

  function renderDownloads(list) {
    var section = byId('downloadSection');
    var host = byId('downloadList');
    host.textContent = '';
    if (!Array.isArray(list) || !list.length) { section.hidden = true; return; }
    section.hidden = false;
    var groups = [];
    var seen = {};
    list.forEach(function (item) {
      if (!item || typeof item !== 'object') return;
      var name = item.group ? String(item.group) : 'Files';
      if (!seen[name]) { seen[name] = { name: name, items: [] }; groups.push(seen[name]); }
      seen[name].items.push(item);
    });
    groups.forEach(function (group) {
      var box = document.createElement('section');
      box.className = 'file-group';
      var h = document.createElement('h3');
      h.textContent = group.name;
      box.appendChild(h);
      group.items.forEach(function (item) {
        var status = statusOf(item);
        var url = resolveUrl(item.url || '', configBase);
        var ready = status === 'ready' && isFetchable(url);
        var row = document.createElement('div');
        row.className = 'file' + (ready ? '' : ' is-disabled');
        var main = document.createElement('div');
        var title = document.createElement('span');
        title.className = 'file-title';
        title.textContent = item.title ? String(item.title) : 'File';
        main.appendChild(title);
        var metaBits = [];
        if (item.format) metaBits.push(String(item.format));
        if (item.size && ready) metaBits.push(String(item.size));
        if (metaBits.length) {
          var meta = document.createElement('span');
          meta.className = 'file-meta';
          meta.textContent = metaBits.join(' · ');
          main.appendChild(meta);
        }
        row.appendChild(main);
        if (ready) {
          var a = document.createElement('a');
          a.className = 'file-go';
          a.href = url;
          a.target = '_blank';
          a.rel = 'noopener noreferrer';
          a.textContent = 'Download';
          row.appendChild(a);
        } else {
          var state = document.createElement('span');
          state.className = 'file-state';
          state.textContent = status === 'pending' ? 'In progress' : (status === 'not_produced' ? 'Not yet produced' : 'Link not available');
          row.appendChild(state);
        }
        box.appendChild(row);
      });
      host.appendChild(box);
    });
  }

  var configBase = '';
  var cfg = null;
  var map = null;
  var layerDefs = [];
  var built = {};
  var checked = {};
  var compare = false;
  var swipeRatio = 0.5;
  var siteBounds = null;
  var credits = {};
  var tileErrors = 0;

  function knownCredit(url) {
    if (!url) return '';
    if (url.indexOf('openstreetmap.org') !== -1) {
      return '© <a href="https://www.openstreetmap.org/copyright" rel="noreferrer noopener">OpenStreetMap</a> contributors';
    }
    if (url.indexOf('arcgisonline.com') !== -1) {
      return 'Imagery © Esri, Maxar, Earthstar Geographics, and the GIS User Community';
    }
    return '';
  }

  function addCredit(html) {
    if (!html || credits[html]) return;
    credits[html] = true;
    map.attributionControl.addAttribution(html);
  }

  function asBounds(b) {
    if (!b || !window.L || !Array.isArray(b) || b.length !== 2) return null;
    var sw = b[0], ne = b[1];
    if (!Array.isArray(sw) || !Array.isArray(ne) || sw.length < 2 || ne.length < 2) return null;
    var south = Number(sw[0]), west = Number(sw[1]), north = Number(ne[0]), east = Number(ne[1]);
    if (![south, west, north, east].every(function (n) { return isFinite(n); })) return null;
    if (south < -90 || north > 90 || west < -180 || east > 180) return null;
    if (south >= north || west >= east) return null;
    return L.latLngBounds([south, west], [north, east]);
  }

  function opacityOf(def) {
    var o = num(def.opacity, def.role === 'flight2' || def.role === 'flight1' ? 1 : 0.85);
    if (o < 0) o = 0;
    if (o > 1) o = 1;
    return o;
  }

  function styleFor(def, feature, opacity) {
    if (def.role === 'cutfill') {
      var keyName = def.classProperty || 'class';
      var value = feature && feature.properties ? feature.properties[keyName] : '';
      var legend = Array.isArray(def.legend) ? def.legend : [];
      var color = '#e8711a';
      for (var i = 0; i < legend.length; i++) {
        if (legend[i] && legend[i].value === value) { color = safeColor(legend[i].color); break; }
      }
      return { color: color, weight: 1.5, opacity: opacity, fillColor: color, fillOpacity: Math.min(0.65, opacity) };
    }
    return { color: '#e8711a', weight: 2.5, opacity: opacity, fillColor: '#e8711a', fillOpacity: Math.min(0.35, opacity * 0.4) };
  }

  function buildPopup(props, def) {
    var nameKey = def.nameProperty || 'name';
    var volKey = def.volumeProperty || 'volume_cu_yd';
    var labels = def.propertyLabels || {};
    var hide = {};
    hide[nameKey] = true;
    hide[volKey] = true;
    (def.hideProperties || []).forEach(function (k) { hide[k] = true; });
    var root = document.createElement('div');
    root.className = 'vol-popup';
    var name = document.createElement('p');
    name.className = 'vol-name';
    var rawName = props[nameKey];
    name.textContent = rawName == null || rawName === '' ? 'Pile' : String(rawName);
    root.appendChild(name);
    var vol = document.createElement('p');
    var formatted = formatVolume(props[volKey]);
    if (formatted) {
      vol.className = 'vol-num';
      vol.textContent = formatted;
    } else {
      vol.className = 'vol-pending';
      vol.textContent = 'Final volume pending';
    }
    root.appendChild(vol);
    var keys = Object.keys(props).filter(function (k) {
      return !hide[k] && props[k] != null && props[k] !== '';
    });
    if (keys.length) {
      var dl = document.createElement('dl');
      keys.forEach(function (k) {
        var dt = document.createElement('dt');
        dt.textContent = labelFor(k, labels);
        var dd = document.createElement('dd');
        dd.textContent = formatAttr(props[k]);
        dl.appendChild(dt);
        dl.appendChild(dd);
      });
      root.appendChild(dl);
    }
    return root;
  }

  function showMapNote(text) {
    var el = byId('mapNote');
    el.hidden = !text;
    el.textContent = text || '';
  }

  function ensurePane(def, index) {
    var name = 'ly-' + def.id;
    if (!map.getPane(name)) {
      map.createPane(name);
      var z = Z[def.role] || (500 + index);
      map.getPane(name).style.zIndex = String(z);
    }
    return name;
  }

  function loadGeoJSON(def, index) {
    var url = resolveUrl(def.url, configBase);
    if (!isFetchable(url)) return Promise.reject(new Error('Missing file address'));
    return fetch(url, { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error('Could not load');
      return r.json();
    }).then(function (data) {
      var opacity = opacityOf(def);
      var pane = ensurePane(def, index);
      var layer = L.geoJSON(data, {
        pane: pane,
        style: function (feature) { return styleFor(def, feature, opacity); }
      });
      if (def.role === 'piles' || def.popup === true) {
        layer.eachLayer(function (path) {
          var props = path.feature && path.feature.properties ? path.feature.properties : {};
          path.bindPopup(buildPopup(props, def));
        });
      }
      layer._kind = def.type;
      return layer;
    });
  }

  function loadXYZ(def, index) {
    var url = resolveUrl(def.url, configBase);
    if (!isFetchable(url)) return Promise.reject(new Error('Missing tile address'));
    var pane = ensurePane(def, index);
    var opts = {
      pane: pane,
      minZoom: num(def.minZoom, map.getMinZoom()),
      maxZoom: num(def.maxZoom, map.getMaxZoom()),
      opacity: opacityOf(def),
      attribution: ''
    };
    if (def.tms === true) opts.tms = true;
    if (typeof def.subdomains === 'string' && def.subdomains) opts.subdomains = def.subdomains;
    if (typeof def.maxNativeZoom === 'number') opts.maxNativeZoom = def.maxNativeZoom;
    var layer = L.tileLayer(url, opts);
    layer.on('tileerror', function () {
      tileErrors += 1;
      if (tileErrors === 4) showMapNote('Some map tiles did not load. Outlines on the map are still available.');
    });
    layer._kind = 'xyz';
    layer._src = url;
    return Promise.resolve(layer);
  }

  function ensureBuilt(def) {
    if (built[def.id]) return Promise.resolve(built[def.id]);
    var index = layerDefs.indexOf(def);
    var pending = def.type === 'geojson' ? loadGeoJSON(def, index) : loadXYZ(def, index);
    return pending.then(function (layer) {
      built[def.id] = layer;
      return layer;
    });
  }

  function setLayerError(id, msg) {
    var el = document.querySelector('[data-layer="' + id + '"] .layer-error');
    if (!el) return;
    el.hidden = !msg;
    el.textContent = msg || '';
  }

  function applyOpacity(def, layer) {
    var opacity = (compare && def.role === 'flight1') ? 1 : opacityOf(def);
    if (layer._kind === 'xyz') layer.setOpacity(opacity);
    else layer.eachLayer(function (path) {
      if (path.setStyle) path.setStyle(styleFor(def, path.feature, opacity));
    });
  }

  function flight1Layer() {
    for (var i = 0; i < layerDefs.length; i++) {
      if (layerDefs[i].role === 'flight1') return built[layerDefs[i].id] || null;
    }
    return null;
  }

  function applyClip() {
    var layer = flight1Layer();
    if (!compare || !layer || !layer.getContainer()) return;
    var container = layer.getContainer();
    var size = map.getSize();
    var nw = map.containerPointToLayerPoint([0, 0]);
    var se = map.containerPointToLayerPoint(size);
    var clipX = nw.x + size.x * swipeRatio;
    container.style.clip = 'rect(' + nw.y + 'px, ' + clipX + 'px, ' + se.y + 'px, ' + nw.x + 'px)';
  }

  function clearClip() {
    var layer = flight1Layer();
    if (layer && layer.getContainer()) layer.getContainer().style.clip = '';
  }

  function syncSwipeUi() {
    var bar = byId('swipeBar');
    var slider = byId('compareSlider');
    var wrap = byId('swipe');
    var pct = Math.round(swipeRatio * 100);
    wrap.hidden = !compare;
    bar.style.left = pct + '%';
    bar.setAttribute('aria-valuenow', String(pct));
    if (document.activeElement !== slider) slider.value = String(pct);
    slider.disabled = !compare;
    if (compare) applyClip();
    else clearClip();
  }

  function renderLegend() {
    var host = byId('legend');
    host.textContent = '';
    var any = false;
    layerDefs.forEach(function (def) {
      if (!def.legend || !checked[def.id] && !(compare && def.role === 'flight1')) return;
      if (statusOf(def) !== 'ready') return;
      if (!map.hasLayer(built[def.id] || { })) {
        if (!checked[def.id]) return;
      }
      if (!built[def.id] || !map.hasLayer(built[def.id])) return;
      def.legend.forEach(function (item) {
        if (!item) return;
        any = true;
        var row = document.createElement('div');
        row.className = 'legend-row';
        var sw = document.createElement('span');
        sw.className = 'swatch';
        sw.style.background = safeColor(item.color);
        var label = document.createElement('span');
        label.textContent = item.label ? String(item.label) : '';
        row.appendChild(sw);
        row.appendChild(label);
        host.appendChild(row);
      });
    });
    host.hidden = !any;
  }

  function syncLayers() {
    var jobs = layerDefs.map(function (def) {
      if (def.role === 'flight2') return Promise.resolve();
      if (statusOf(def) !== 'ready') return Promise.resolve();
      var want = !!checked[def.id] || (compare && def.role === 'flight1');
      if (!want) {
        if (built[def.id] && map.hasLayer(built[def.id])) map.removeLayer(built[def.id]);
        return Promise.resolve();
      }
      return ensureBuilt(def).then(function (layer) {
        applyOpacity(def, layer);
        if (!map.hasLayer(layer)) layer.addTo(map);
        if (def._src) addCredit(knownCredit(def._src) || (def.attribution ? escapeHtml(def.attribution) : ''));
        else if (layer._src) addCredit(knownCredit(layer._src));
        if (def.attribution) addCredit(escapeHtml(String(def.attribution)));
        setLayerError(def.id, '');
      }).catch(function () {
        setLayerError(def.id, 'Could not load this layer.');
      });
    });
    return Promise.all(jobs).then(function () {
      syncSwipeUi();
      renderLegend();
    });
  }

  function setSwipeRatio(next) {
    swipeRatio = Math.max(0, Math.min(1, next));
    syncSwipeUi();
  }

  function buildLayerList() {
    var host = byId('layerList');
    host.textContent = '';
    layerDefs.forEach(function (def) {
      var status = statusOf(def);
      var row = document.createElement('div');
      row.className = 'layer' + (status === 'ready' ? '' : ' is-disabled');
      row.setAttribute('data-layer', def.id);
      var top = document.createElement('div');
      top.className = 'layer-top';
      if (def.role === 'flight2') {
        var name = document.createElement('span');
        name.className = 'layer-name';
        name.textContent = def.title || 'Flight 2';
        var tag = document.createElement('span');
        tag.className = 'base-tag';
        tag.textContent = 'Base map';
        top.appendChild(name);
        top.appendChild(tag);
      } else if (status !== 'ready') {
        var held = document.createElement('span');
        held.className = 'layer-name';
        held.textContent = def.title || 'Layer';
        var badge = document.createElement('span');
        badge.className = 'badge' + (status === 'not_produced' ? ' quiet' : '');
        badge.textContent = status === 'pending' ? 'In progress' : 'Not yet produced';
        top.appendChild(held);
        top.appendChild(badge);
      } else {
        var label = document.createElement('label');
        label.className = 'check';
        var input = document.createElement('input');
        input.type = 'checkbox';
        input.checked = !!checked[def.id];
        input.addEventListener('change', function () {
          checked[def.id] = input.checked;
          syncLayers();
        });
        var span = document.createElement('span');
        span.className = 'layer-name';
        span.textContent = def.title || 'Layer';
        label.appendChild(input);
        label.appendChild(span);
        top.appendChild(label);
        def._input = input;
      }
      row.appendChild(top);
      if (status === 'ready' && def.role !== 'flight2') {
        var range = document.createElement('label');
        range.className = 'range';
        var cap = document.createElement('span');
        cap.textContent = 'Opacity';
        var slider = document.createElement('input');
        slider.type = 'range';
        slider.min = '0';
        slider.max = '100';
        slider.value = String(Math.round(opacityOf(def) * 100));
        slider.addEventListener('input', function () {
          def.opacity = Number(slider.value) / 100;
          if (built[def.id]) applyOpacity(def, built[def.id]);
        });
        range.appendChild(cap);
        range.appendChild(slider);
        row.appendChild(range);
        def._slider = slider;
      }
      var err = document.createElement('p');
      err.className = 'layer-error';
      err.hidden = true;
      row.appendChild(err);
      host.appendChild(row);
    });
  }

  function buildQuickViews() {
    var host = byId('quickViews');
    host.textContent = '';
    var views = Array.isArray(cfg.quickViews) ? cfg.quickViews : [];
    views.forEach(function (view) {
      if (!view || typeof view.name !== 'string') return;
      var bounds = asBounds(view.bounds);
      if (!bounds) return;
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = view.name;
      btn.addEventListener('click', function () {
        map.fitBounds(bounds, { padding: [28, 28] });
        markView(btn);
      });
      host.appendChild(btn);
    });
  }

  function markView(active) {
    var buttons = byId('quickViews').querySelectorAll('button');
    for (var i = 0; i < buttons.length; i++) buttons[i].classList.toggle('on', buttons[i] === active);
    byId('fitSite').classList.toggle('on', active === byId('fitSite'));
  }

  function setupCompare() {
    var flight = null;
    for (var i = 0; i < layerDefs.length; i++) if (layerDefs[i].role === 'flight1') flight = layerDefs[i];
    var toggle = byId('compareToggle');
    var note = byId('compareNote');
    var label = byId('compareLabel');
    if (!flight) {
      toggle.disabled = true;
      label.textContent = 'Flight 1 vs flight 2';
      note.hidden = false;
      note.textContent = 'No flight 1 layer in this file.';
      return;
    }
    var status = statusOf(flight);
    if (status !== 'ready') {
      toggle.disabled = true;
      note.hidden = false;
      note.textContent = status === 'pending' ? 'In progress' : 'Not yet produced';
      return;
    }
    toggle.addEventListener('change', function () {
      compare = toggle.checked;
      if (flight._input) {
        flight._input.checked = compare ? true : !!checked[flight.id];
        flight._input.disabled = compare;
      }
      if (flight._slider) flight._slider.disabled = compare;
      syncLayers();
    });
  }

  function setupSwipeDrag() {
    var bar = byId('swipeBar');
    var frame = byId('map');
    function fromClient(x) {
      var rect = frame.getBoundingClientRect();
      if (!rect.width) return;
      setSwipeRatio((x - rect.left) / rect.width);
    }
    bar.addEventListener('pointerdown', function (e) {
      if (!compare) return;
      bar.setPointerCapture(e.pointerId);
      fromClient(e.clientX);
    });
    bar.addEventListener('pointermove', function (e) {
      if (!bar.hasPointerCapture(e.pointerId)) return;
      fromClient(e.clientX);
    });
    bar.addEventListener('keydown', function (e) {
      if (!compare) return;
      if (e.key === 'ArrowLeft') { setSwipeRatio(swipeRatio - 0.02); e.preventDefault(); }
      if (e.key === 'ArrowRight') { setSwipeRatio(swipeRatio + 0.02); e.preventDefault(); }
    });
    byId('compareSlider').addEventListener('input', function (e) {
      setSwipeRatio(Number(e.target.value) / 100);
    });
  }

  function setupHelp() {
    var dialog = byId('help');
    function open() { dialog.hidden = false; }
    function close() { dialog.hidden = true; }
    byId('helpBtn').addEventListener('click', open);
    byId('helpClose').addEventListener('click', close);
    byId('helpDismiss').addEventListener('click', function () {
      close();
      try { localStorage.setItem(HELP_KEY, '1'); } catch (e) {}
    });
    dialog.addEventListener('click', function (e) { if (e.target === dialog) close(); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !dialog.hidden) close();
    });
    var seen = false;
    try { seen = localStorage.getItem(HELP_KEY) === '1'; } catch (e) {}
    if (!seen) open();
  }

  function startMap() {
    if (!window.L) {
      showMapNote('');
      var msg = document.createElement('p');
      msg.className = 'map-fallback';
      msg.textContent = 'The map library did not load. The file list below is still available.';
      byId('map').appendChild(msg);
      return;
    }
    var site = cfg.site || {};
    siteBounds = asBounds(site.bounds);
    map = L.map('map', {
      minZoom: num(site.minZoom, 0),
      maxZoom: num(site.maxZoom, 22),
      zoomControl: true,
      attributionControl: true,
      scrollWheelZoom: true
    });
    var maxBounds = asBounds(site.maxBounds);
    if (maxBounds) map.setMaxBounds(maxBounds);
    if (site.attribution) addCredit(escapeHtml(String(site.attribution)));

    map.on('move zoom resize', applyClip);
    map.on('layeradd', function () { if (compare) applyClip(); });

    var flight2 = null;
    layerDefs.forEach(function (def, index) {
      if (def.role === 'flight2') flight2 = def;
      if (statusOf(def) !== 'ready') return;
      if (def.role === 'piles' && def.defaultOn !== false) checked[def.id] = true;
      else if (def.defaultOn === true) checked[def.id] = true;
      def._index = index;
    });

    buildLayerList();
    buildQuickViews();
    setupCompare();
    setupSwipeDrag();

    byId('fitSite').addEventListener('click', function () {
      if (siteBounds) map.fitBounds(siteBounds, { padding: [28, 28] });
      markView(byId('fitSite'));
    });

    var baseJob = Promise.resolve();
    if (flight2 && statusOf(flight2) === 'ready') {
      baseJob = ensureBuilt(flight2).then(function (layer) {
        layer.addTo(map);
        if (layer._src) addCredit(knownCredit(layer._src));
        if (flight2.attribution) addCredit(escapeHtml(String(flight2.attribution)));
      }).catch(function () {
        showMapNote('The flight 2 base map did not load.');
      });
    } else if (flight2 && statusOf(flight2) === 'pending') {
      showMapNote('Flight 2 imagery is in progress.');
    } else if (!flight2) {
      showMapNote('This file has no flight 2 base map.');
    }

    if (siteBounds) map.fitBounds(siteBounds, { padding: [28, 28] });
    else map.setView([0, 0], 2);
    markView(byId('fitSite'));

    baseJob.then(syncLayers).then(function () {
      requestAnimationFrame(function () {
        map.invalidateSize();
        if (siteBounds) map.fitBounds(siteBounds, { padding: [28, 28] });
        applyClip();
      });
    });
    window.addEventListener('resize', function () {
      if (map) map.invalidateSize();
    });
    window.addEventListener('load', function () {
      if (!map) return;
      map.invalidateSize();
      if (siteBounds) map.fitBounds(siteBounds, { padding: [28, 28] });
    });
  }

  function boot() {
    var ctx = pageContext();
    var req = configRequest(ctx);
    if (req.error) { fail(req.error); return; }
    configBase = req.url.slice(0, req.url.lastIndexOf('/') + 1);
    fetch(req.url, { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error('status ' + r.status);
      return r.json();
    }).then(function (data) {
      if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('format');
      cfg = data;
      byId('loading').hidden = true;
      byId('app').hidden = false;
      var title = cfg.title ? String(cfg.title) : 'Deliverables';
      byId('title').textContent = title;
      byId('sub').textContent = metaLine(cfg);
      document.title = title + ' | Novak|GS';
      renderBanner(cfg, req.override);
      renderReports(cfg.reports);
      renderDownloads(cfg.downloads);
      layerDefs = (Array.isArray(cfg.layers) ? cfg.layers : []).filter(function (layer) {
        return layer && typeof layer === 'object' && layer.id;
      });
      layerDefs.forEach(function (layer) {
        if (!layer.type) layer.type = 'xyz';
        layer.id = String(layer.id).replace(/[^a-zA-Z0-9_-]/g, '') || 'layer';
      });
      setupHelp();
      startMap();
    }).catch(function () {
      fail('This deliverables page could not be loaded. Check the link, or try again in a moment.');
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
