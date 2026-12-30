/* Novak|GS Land Intelligence quote (novakgs.com/land-intelligence/quote/): the company portal's How It Works steps,
   with Step 1 as the Requested Land Intelligence Package form (Gregg, Dec 21 2026). Sends to /api/quote (step "li"). */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
  var steps = $$('.q-step'), views = $$('.q-view'), right = $('#q-right');
  var phone = { matches: true };   // one column everywhere: each step opens in place under itself (Gregg, Dec 21)
  var cur = 0;

  // ---- steps: one open at a time; on a computer the open step shows on the right, on a phone it opens in place ----
  function place() {
    views.forEach(function (v, i) {
      var home = phone.matches ? steps[i] : right;
      if (v.parentNode !== home) home.appendChild(v);
    });
    if (map) setTimeout(function () { map.invalidateSize(); }, 60);
  }
  function show(i, scroll) {
    cur = i;
    steps.forEach(function (s, j) { s.classList.toggle('on', j === i); s.querySelector('.q-sbtn').setAttribute('aria-expanded', j === i ? 'true' : 'false'); });
    views.forEach(function (v, j) { v.hidden = j !== i; });
    if (i === 0) initMap();
    if (scroll) {
      var t = steps[i];
      if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }
  steps.forEach(function (s, i) {
    s.querySelector('.q-sbtn').addEventListener('click', function () { show(i, phone.matches); });
  });
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('.q-go'); if (!b) return;
    show(+b.getAttribute('data-go'), true);
  });

  var PK = [
    { key: 'see', name: 'See', full: 'Listing Media' }, { key: 'read', name: 'Read', full: 'Mapped & Measured' },
    { key: 'know', name: 'Know', full: 'Acreage & Buildability' }, { key: 'experience', name: 'Experience', full: 'Recreation & Complete Land' }
  ];
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  var Q = function (n) { return '&lsquo;' + n + '&rsquo; the Land Package'; };

  var form = $('.q-form'), done = $('.q-done'), f = form.elements;
  f.startedAt.value = String(Date.now());
  function acres() { var a = parseFloat(String(f.acres.value).replace(/,/g, '')); return a > 0 ? a : 0; }
  function agent() { var r = $('input[name=role]:checked', form); return !!(r && r.value === 'Real Estate Agent or Broker'); }
  function pick() { var r = $('input[name=package]:checked', form); return r ? PK.filter(function (o) { return o.key === r.dataset.k; })[0] : null; }
  // No prices on the public quote (Gregg, Dec 21: "Hide the prices"); the price comes on the SOW and Quote in Step 2.
  function update() {
    var p = pick();
    $$('.q-pk', form).forEach(function (l) { l.classList.toggle('on', !!(p && p.key === l.dataset.k)); });
    var incl = p && p.key === 'experience';
    f.addOn3d.disabled = !p || incl; if (incl) f.addOn3d.checked = true; else if (!p) f.addOn3d.checked = false;
    if (p && !incl && f.addOn3d.dataset.wasIncl) f.addOn3d.checked = false;
    f.addOn3d.dataset.wasIncl = incl ? '1' : '';
    $('#q-o3d').classList.toggle('dis', f.addOn3d.disabled);
    $('.q-o3dn').innerHTML = incl ? 'Included with ' + Q('Experience') + '.' : p ? 'The whole property as a true-to-scale 3D model: canopy height, 3D flight routes, photo points at drone height, 2&#8209;ft contours, and measuring.' :
      'Pick ' + Q('See') + ', ' + Q('Read') + ', or ' + Q('Know') + ' to add it. ' + Q('Experience') + ' already includes it.';
    // Novak360: included with 'Experience', an add-on to the others (Gregg, Dec 30)
    f.addOn360.disabled = !p || incl; if (incl) f.addOn360.checked = true; else if (!p || f.addOn360.dataset.wasIncl) f.addOn360.checked = false;
    f.addOn360.dataset.wasIncl = incl ? '1' : '';
    $('#q-o360').classList.toggle('dis', f.addOn360.disabled);
    $('.q-o360n').innerHTML = incl ? 'Included with ' + Q('Experience') + '.' : p ? 'Look in every direction from above the property: up to 3 linked aerial 360 viewpoints, with the property lines and labels.' :
      'Pick ' + Q('See') + ', ' + Q('Read') + ', or ' + Q('Know') + ' to add it. ' + Q('Experience') + ' already includes it.';
    f.skipSee.disabled = !p || p.key === 'see'; if (f.skipSee.disabled) f.skipSee.checked = false;
    $('#q-osee').classList.toggle('dis', f.skipSee.disabled);
    f.noGroundPhotos.disabled = f.skipSee.checked; if (f.skipSee.checked) f.noGroundPhotos.checked = false;
    $('#q-ognd').classList.toggle('dis', f.noGroundPhotos.disabled);
    var pt = $('input[name=propertyType]:checked', form);
    f.propertyTypeOther.hidden = !(pt && pt.value === 'Other');
    // agents only: is the listing signed to them yet, and if not, about when (Gregg, Dec 22, same as the company portals)
    var ag = agent(), sg = $('input[name=listingSigned]:checked', form);
    $('.q-sgd', form).hidden = !ag;
    if (!ag) $$('input[name=listingSigned]', form).forEach(function (x) { x.checked = false; });
    var nt = ag && sg && sg.value === 'Not Yet';
    $('.q-sgt', form).hidden = !nt;
    if (!nt) $$('input[name=signTimeline]', form).forEach(function (x) { x.checked = false; });
    f.estimate.value = '';
  }
  form.addEventListener('input', update); form.addEventListener('change', update); update();
  f.notesNA.addEventListener('change', function () { f.accessNotes.disabled = this.checked; if (this.checked) f.accessNotes.value = ''; });

  // What's Included: one list open at a time, under the package cards
  $$('.q-inc', form).forEach(function (b) {
    b.addEventListener('click', function (e) {
      e.preventDefault(); e.stopPropagation();
      var pop = document.getElementById(b.getAttribute('aria-controls')), was = !pop.hidden;
      $$('.q-pop', form).forEach(function (x) { x.hidden = true; }); $$('.q-inc', form).forEach(function (x) { x.setAttribute('aria-expanded', 'false'); x.textContent = 'What\u2019s Included'; });
      if (!was) { pop.hidden = false; b.setAttribute('aria-expanded', 'true'); b.textContent = 'Hide the List'; }
    });
  });

  // ---- map (Leaflet, loaded the first time Step 1 shows) ----
  var map = null, pin = null, loading = false;
  function initMap() {
    if (map) { setTimeout(function () { map.invalidateSize(); }, 60); return; }
    if (loading) return; loading = true;
    var css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css'; document.head.appendChild(css);
    var s = document.createElement('script'); s.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
    s.onload = function () {
      var L = window.L;
      map = L.map('q-map', { scrollWheelZoom: false, dragging: !L.Browser.mobile, tap: true }).setView([43.1, -89.4], 8);
      var road = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap contributors' });
      var img = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, attribution: 'Imagery &copy; Esri' });
      road.addTo(map);
      L.control.layers({ 'Streets': road, 'Aerial': img }, null, { position: 'topright' }).addTo(map);
      map.on('click', function (e) { setPin(e.latlng.lat, e.latlng.lng); });
      setTimeout(function () { map.invalidateSize(); }, 80);
    };
    s.onerror = function () { $('#q-map').innerHTML = '<p class="q-pin" style="padding:12px">The map couldn\u2019t load. Use the address or parcel number instead.</p>'; };
    document.head.appendChild(s);
  }
  function setPin(lat, lng) {
    var L = window.L;
    if (pin) pin.setLatLng([lat, lng]); else pin = L.circleMarker([lat, lng], { radius: 9, color: '#fff', weight: 3, fillColor: '#e8711a', fillOpacity: 1 }).addTo(map);
    f.lat.value = lat.toFixed(6); f.lng.value = lng.toFixed(6);
    $('#q-pin').textContent = 'Pin at ' + lat.toFixed(5) + ', ' + lng.toFixed(5);
    $('#q-clr').hidden = false;
  }
  $('#q-clr').addEventListener('click', function () {
    if (pin) { map.removeLayer(pin); pin = null; }
    f.lat.value = ''; f.lng.value = ''; $('#q-pin').textContent = 'No pin yet.'; this.hidden = true;
  });

  // ---- send ----
  var err = $('#q-err');
  function fail(msg, el) { err.textContent = msg; err.hidden = false; if (el && el.focus) el.focus(); }
  function where() { return f.address.value.trim() || (f.parcel.value.trim() ? 'Parcel ' + f.parcel.value.trim() : 'Map pin ' + f.lat.value + ', ' + f.lng.value); }
  form.addEventListener('submit', function (e) {
    e.preventDefault(); err.hidden = true;
    if (!pick()) return fail('Please pick a Land Intelligence Package.', $('input[name=package]', form));
    if (!f.name.value.trim()) return fail('Please add your name.', f.name);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.value.trim())) return fail('Please add a valid email.', f.email);
    if (f.phone.value.trim() && f.phone.value.replace(/\D/g, '').length < 10) return fail('Please add a full phone number, or leave it blank.', f.phone);
    if (!f.address.value.trim() && !f.parcel.value.trim() && !f.lat.value) return fail('Please add the property address, a parcel number, or drop a pin on the map.', f.address);
    if (f.acres.value.trim() && !acres()) return fail('Please enter total acres as a number.', f.acres);
    if (agent() && !$('input[name=listingSigned]:checked', form)) return fail('Please say whether the listing is signed to you yet.', $('input[name=listingSigned]', form));
    if (agent() && $('input[name=listingSigned]:checked', form).value === 'Not Yet' && !$('input[name=signTimeline]:checked', form)) return fail('Please pick about when you expect the listing to be signed.', $('input[name=signTimeline]', form));
    var btn = $('button[type=submit]', form), label = btn.innerHTML; btn.disabled = true; btn.textContent = 'Sending...';
    fetch('/api/quote', { method: 'POST', body: new FormData(form) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { r: r, j: j }; }); })
      .then(function (x) {
        if (!x.r.ok || !x.j.ok) throw new Error(x.j.error || 'Something went wrong. Please try again, or call or text (608) 820-0224.');
        var p = pick();
        try { window.dataLayer && window.dataLayer.push({ event: 'li_quote_submit', li_package: p.name }); } catch (ex) {}
        // the requester's own quote page (functions/_lib/quote-page.js): where it stands, and the quote to review and sign once it's ready
        var qp = /^\/your-quote\/[\w-]{32}\/$/.test(x.j.quotePage || '') ? x.j.quotePage : '';
        done.innerHTML = '<div class="q-card"><h2>Thanks, Your Request Is In.</h2><p>I&rsquo;ll review it and be in touch soon. ' +
          (qp ? 'Your quote page shows where your request stands, and once your quote is ready, you can review and sign it there. Keep its link handy.</p>' +
            '<p><a class="btn-primary" href="' + qp + '" target="_blank" rel="noopener">Open Your Quote Page</a></p>' : 'Next, you&rsquo;ll get an email to sign the documents in Step 2.</p>') +
          '<p class="q-sum"><b>' + Q(esc(p.name)) + ': ' + esc(p.full) + '</b><br>' + esc(where()) + '</p>' +
          (x.j.preview ? '<p class="q-prev">Preview only: nothing was sent.</p>' : '') +
          '<div class="q-nav"><button type="button" class="btn-primary q-go" data-go="1">Next: Step 2</button><button type="button" class="btn-ghost q-again">Start Another Request</button></div></div>';
        form.hidden = true; done.hidden = false;
        done.scrollIntoView({ behavior: 'smooth', block: 'start' });
        $('.q-again', done).addEventListener('click', function () {
          form.reset(); if (pin) { map.removeLayer(pin); pin = null; } $('#q-pin').textContent = 'No pin yet.'; $('#q-clr').hidden = true;
          f.accessNotes.disabled = false; f.startedAt.value = String(Date.now()); update(); done.hidden = true; form.hidden = false;
        });
      })
      .catch(function (ex) { fail(ex.message); })
      .then(function () { btn.disabled = false; btn.innerHTML = label; });
  });

  place(); show(0, false);
})();
