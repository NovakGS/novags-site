/* GA4 key events for quote leads, calls, and texts.
   The installed container GTM-5GBK7HP6 only has the Google Ads destination, so
   gtag('event', ...) on these pages never reaches GA4. Zaraz sends pageviews
   server-side and binds click listeners once, at startup, so links added later
   (deer and pet calendar slots) never notify it. tel: and sms: also leave the
   page immediately, which drops a hit that is not queued with sendBeacon.
   Event names match the key events already marked on the property. */
(function () {
  var TID = 'G-MMYT5GT63D';

  function cid() {
    try {
      var k = 'novak_ga_cid';
      var v = localStorage.getItem(k);
      if (!v) {
        v = Math.floor(Math.random() * 1e10) + '.' + Math.floor(Date.now() / 1000);
        localStorage.setItem(k, v);
      }
      return v;
    } catch (e) {
      return '0.' + Math.floor(Date.now() / 1000);
    }
  }

  function session() {
    var now = Date.now();
    var fresh = { id: String(Math.floor(now / 1000)), t: now, n: 1 };
    try {
      var raw = sessionStorage.getItem('novak_ga_sid');
      var o = raw ? JSON.parse(raw) : null;
      if (!o || !o.id || now - o.t > 30 * 60 * 1000) o = fresh;
      else { o.t = now; o.n = (o.n || 0) + 1; }
      sessionStorage.setItem('novak_ga_sid', JSON.stringify(o));
      return o;
    } catch (e) {
      return fresh;
    }
  }

  function send(name, params) {
    params = params || {};
    window.dataLayer = window.dataLayer || [];
    var payload = { event: name };
    Object.keys(params).forEach(function (k) { payload[k] = params[k]; });
    window.dataLayer.push(payload);

    var s = session();
    var q = new URLSearchParams();
    q.set('v', '2');
    q.set('tid', TID);
    q.set('cid', cid());
    q.set('sid', s.id);
    q.set('sct', String(s.n || 1));
    q.set('seg', '1');
    q.set('_s', '1');
    q.set('_et', '1');
    q.set('en', name);
    q.set('dl', location.href);
    q.set('dt', (document.title || '').slice(0, 150));
    if (document.referrer) q.set('dr', document.referrer.slice(0, 400));
    q.set('ul', (navigator.language || 'en-us').toLowerCase());
    q.set('epn.engagement_time_msec', '1');
    Object.keys(params).forEach(function (k) {
      if (params[k] == null || params[k] === '') return;
      q.set('ep.' + k, String(params[k]).slice(0, 100));
    });
    var url = 'https://www.google-analytics.com/g/collect?' + q.toString();
    var queued = false;
    if (navigator.sendBeacon) {
      try { queued = navigator.sendBeacon(url); } catch (e) { queued = false; }
    }
    if (!queued) {
      try { fetch(url, { method: 'POST', keepalive: true, mode: 'no-cors' }); } catch (e2) {}
    }
  }

  window.novakTrack = send;

  function linkOf(href) {
    return String(href || '').split('?')[0].slice(0, 80);
  }

  document.addEventListener('click', function (e) {
    if (e.button && e.button !== 0) return;
    var el = e.target && e.target.closest && e.target.closest('a[href]');
    if (!el || e.__novakTracked) return;
    var href = el.getAttribute('href') || '';
    var name = '';
    var method = '';
    if (href.indexOf('tel:') === 0) { name = 'phone_call_click'; method = 'tel'; }
    else if (href.indexOf('sms:') === 0) { name = 'text_message_click'; method = 'sms'; }
    else if (/\.vcf(?:$|\?)/i.test(href)) { name = 'save_contact_click'; method = 'vcf'; }
    if (!name) return;
    e.__novakTracked = true;
    var where = el.getAttribute('data-cta') || '';
    if (!where && el.classList && el.classList.contains('slot')) where = 'calendar';
    send(name, { method: method, link_url: linkOf(href), cta_location: where || 'link' });
  }, true);
})();
