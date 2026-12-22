/* Novak|GS call and text links, site-wide (Gregg, Dec 21 2026: "those QR codes for the text/call buttons should do
   the same thing across the entire novakgs.com site"; Dec 16 rule for listing sites: on a computer, Call or Text for
   any realtor shows a QR code that puts the number on the visitor's phone, ready to call or save as a contact).

   On a computer (mouse, no touch screen), a click on any tel: or sms: link opens a QR code instead of handing the
   number to the computer:
     - tel: shows "Scan to Call ..." (the code opens the phone's dialer with the number filled in), with a switch to
       "Save Contact" (the code adds the contact to the phone).
     - sms: shows "Scan to Text ..." (the code starts a text; a ?body= on the link is filled in too).
   Phones and tablets keep tap to call and tap to text. Novak's own number is labeled Novak|GS; a realtor's number
   takes the name from the page's "Call Travis" / "Text Travis" buttons and Contact details.

   One copy for every page: functions/_middleware.js adds this script to every HTML page it serves (static pages,
   listings and portals from R2 alike), theme.js loads it too, and /listing-fixes/contact-qr.js just loads this file.
   It listens on window, after the page's own handlers, so a page that already handled a click keeps its own
   behavior. Pages can open it themselves: NovakContactQR.show('sms', '+16088200224', { body, title }).
   Add data-no-qr to a link to leave it as a plain link.
   QR codes are drawn with qrcode-generator 1.4.4 (Kazuhiko Arase, MIT), /listing-fixes/vendor/qrcode-generator-1.4.4.js. */
(function () {
  if (window.__nvContactQr) return;
  window.__nvContactQr = true;

  var NOVAK = /^\+?1?6088200224$/;
  var LIB = '/listing-fixes/vendor/qrcode-generator-1.4.4.js';

  function desktop() {
    if (/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '')) return false;
    if (!window.matchMedia) return true;
    return matchMedia('(hover: hover) and (pointer: fine)').matches && !matchMedia('(any-pointer: coarse)').matches;
  }

  // The QR library: already on listing pages; elsewhere loaded once the page is idle so the first click is instant.
  var libState = 0, libWait = [];
  function withLib(cb, fail) {
    if (typeof window.qrcode === 'function') return cb();
    libWait.push([cb, fail]);
    if (libState) return;
    libState = 1;
    var s = document.createElement('script');
    s.src = LIB;
    s.onload = function () { var w = libWait; libWait = []; w.forEach(function (f) { f[0](); }); };
    s.onerror = function () { libState = 0; var w = libWait; libWait = []; w.forEach(function (f) { if (f[1]) f[1](); }); };
    document.head.appendChild(s);
  }
  function preload() { if (desktop()) setTimeout(function () { withLib(function () {}); }, 300); }
  if (document.readyState === 'complete') preload(); else window.addEventListener('load', preload);

  function digits(href) {
    var rest = href.replace(/^(tel|sms):/i, '').split(/[?;&]/)[0];
    try { rest = decodeURIComponent(rest); } catch (e) { /* keep as is */ }
    return rest.replace(/[^\d+]/g, '');
  }
  function bodyOf(href) {
    var m = href.match(/[?&;]body=([^&]*)/i);
    if (!m) return '';
    try { return decodeURIComponent(m[1].replace(/\+/g, ' ')); } catch (e) { return m[1]; }
  }
  function pretty(d) {
    var m = String(d).replace(/^\+?1(?=\d{10}$)/, '').match(/^(\d{3})(\d{3})(\d{4})$/);
    return m ? '(' + m[1] + ') ' + m[2] + '-' + m[3] : d;
  }
  function same(a, b) { return a.replace(/^\+?1(?=\d{10}$)/, '') === b.replace(/^\+?1(?=\d{10}$)/, ''); }
  // textContent, not innerText: buttons styled in capitals would otherwise give "TRAVIS"
  function txt(el) { return (el && el.textContent || '').replace(/\s+/g, ' ').trim(); }
  function nice(w) { return w && w === w.toUpperCase() ? w.charAt(0) + w.slice(1).toLowerCase() : w; }

  // Who the number belongs to: "Call Travis" / "Text Travis" buttons give the first name; the Contact tab gives the full name.
  function person(num) {
    if (NOVAK.test(num)) return { novak: true, first: 'Novak|GS' };
    var first = '';
    document.querySelectorAll('a[href^="tel:"],a[href^="sms:"]').forEach(function (a) {
      var m = !first && same(digits(a.getAttribute('href')), num) && txt(a).match(/^(?:call|text)\s+([A-Z][\w'-]+)/i);
      if (m && !/^(us|me|now|or|the|novak|today)$/i.test(m[1])) first = nice(m[1]);
    });
    var full = '', email = '';
    if (first) {
      var re = new RegExp('^' + first + '\\s+[A-Z][\\w\'-]+', 'i');
      [].some.call(document.querySelectorAll('p,h3,h4,h5,strong,b,div'), function (el) {
        if (el.children.length) return false;
        var t = txt(el);
        if (t.length < 60 && re.test(t)) { full = t; return true; }
        return false;
      });
      document.querySelectorAll('a[href^="mailto:"]').forEach(function (a) {
        var m = a.getAttribute('href').slice(7).split('?')[0];
        if (!email && m.toLowerCase().indexOf(first.toLowerCase()) === 0) email = m;
      });
    }
    if (full) first = full.split(/[\s,]+/)[0];
    return { first: first, full: full, email: email };
  }

  function vcard(p, num) {
    var esc = function (s) { return String(s).replace(/([\\;,])/g, '\\$1'); };
    if (p.novak) {
      return ['BEGIN:VCARD', 'VERSION:3.0', 'N:;;;;', 'FN:Novak Geospatial Solutions', 'ORG:Novak Geospatial Solutions',
        'TEL;TYPE=CELL,VOICE:+16088200224', 'EMAIL;TYPE=INTERNET,WORK:info@novakgs.com', 'URL:https://novakgs.com',
        'END:VCARD'].join('\r\n');
    }
    var name = (p.full || p.first || '').split(',')[0].trim() || pretty(num);
    var parts = name.split(/\s+/), last = parts.length > 1 ? parts.pop() : '', firstN = parts.join(' ');
    var v = ['BEGIN:VCARD', 'VERSION:3.0', 'N:' + esc(last) + ';' + esc(firstN) + ';;;', 'FN:' + esc(name),
      'TEL;TYPE=CELL,VOICE:' + num];
    if (p.email) v.push('EMAIL;TYPE=WORK:' + p.email);
    v.push('URL:' + location.origin + location.pathname, 'END:VCARD');
    return v.join('\r\n');
  }

  function qrSvg(text) {
    window.qrcode.stringToBytes = function (s) { return Array.prototype.slice.call(new TextEncoder().encode(s)); };
    var q = window.qrcode(0, 'M');
    q.addData(text, 'Byte');
    q.make();
    return q.createSvgTag({ cellSize: 6, margin: 24, scalable: true }); // 4-module quiet zone, as on the sample listing
  }

  var css = '.nvqr-bg{position:fixed;inset:0;z-index:2147483000;background:rgba(10,13,18,.55);display:flex;align-items:center;justify-content:center;padding:20px}'
    + '.nvqr{position:relative;box-sizing:border-box;background:#fff;color:#191919;border-radius:14px;box-shadow:0 18px 60px rgba(0,0,0,.35);width:340px;max-width:100%;max-height:calc(100vh - 40px);overflow:auto;padding:26px 26px 22px;text-align:center;font-family:Roboto,system-ui,-apple-system,"Segoe UI",Arial,sans-serif;letter-spacing:normal;text-transform:none}'
    + '.nvqr h3{margin:0 0 4px;padding:0 18px;font-size:19px;font-weight:700;line-height:1.25;color:#191919;text-transform:none;letter-spacing:normal;font-family:inherit}'
    + '.nvqr .nvqr-n{font-size:15px;color:#555;margin:0 0 14px}'
    + '.nvqr .nvqr-code{width:236px;height:236px;margin:0 auto;border:1px solid rgba(25,25,25,.13);border-radius:10px;overflow:hidden;background:#fff}'
    + '.nvqr .nvqr-code svg{display:block;width:100%;height:100%}'
    + '.nvqr .nvqr-h{font-size:13.5px;color:#4a4a4a;margin:12px 0 0;line-height:1.45}'
    + '.nvqr .nvqr-sw{margin-top:14px;display:flex;gap:8px;justify-content:center}'
    + '.nvqr .nvqr-sw button{font:inherit;font-size:12.5px;font-weight:600;letter-spacing:.04em;text-transform:uppercase;padding:8px 12px;border-radius:6px;border:1px solid rgba(25,25,25,.22);background:#fff;color:#191919;cursor:pointer}'
    + '.nvqr .nvqr-sw button.on{background:var(--nvqr-ac,#1f3445);border-color:var(--nvqr-ac,#1f3445);color:#fff}'
    + '.nvqr .nvqr-x{position:absolute;top:8px;right:10px;width:34px;height:34px;padding:0;border:0;background:none;font-size:24px;line-height:1;color:#6b6b6b;cursor:pointer;border-radius:50%}'
    + '.nvqr .nvqr-x:hover,.nvqr .nvqr-x:focus-visible{background:#f1f1f1;outline:none}';

  // Listing pages use the realtor's accent color for the switch; the rest of the site uses the sample's navy.
  function accent() {
    if (!/^\/(listings|samples\/land-intel-listing|clients)\//.test(location.pathname)) return '';
    var c = '';
    [].some.call(document.querySelectorAll('a[href^="tel:"]'), function (a) {
      var b = getComputedStyle(a).backgroundColor;
      if (b && b !== 'transparent' && !/rgba\(\s*0,\s*0,\s*0,\s*0\s*\)/.test(b) && !/255,\s*255,\s*255/.test(b)) { c = b; return true; }
      return false;
    });
    return c;
  }

  var open = null, back = null;
  function close() {
    if (!open) return;
    open.remove(); open = null;
    document.removeEventListener('keydown', onKey, true);
    if (back && back.focus) { try { back.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
    back = null;
  }
  function onKey(e) { if (e.key === 'Escape') { e.preventDefault(); close(); } }

  function show(kind, num, opt) {
    opt = opt || {};
    if (!document.getElementById('nvqr-css')) {
      var st = document.createElement('style'); st.id = 'nvqr-css'; st.textContent = css; document.head.appendChild(st);
    }
    var keepBack = open ? back : document.activeElement;
    close();
    back = keepBack;
    var p = person(num), who = p.first || '';
    var to = who ? ' ' + who : '';
    var body = opt.body || '';
    var modes = kind === 'sms'
      ? [{ label: 'Text', title: opt.title || 'Scan to Text' + to, data: 'SMSTO:' + num + ':' + body,
           help: opt.help || (body ? 'Point your phone\u2019s camera at the code. A text' + (who ? ' to ' + who : '') + ' opens with the message filled in, ready to send.'
                                   : 'Point your phone\u2019s camera at the code to start a text' + (who ? ' to ' + who : '') + '.') }]
      : [{ label: 'Call', title: opt.title || 'Scan to Call' + to, data: 'tel:' + num, help: opt.help || 'Point your phone\u2019s camera at the code, then tap to call.' },
         { label: 'Save Contact', title: who ? 'Scan to Save ' + who + ' as a Contact' : 'Scan to Save This Contact', data: vcard(p, num),
           help: 'Point your phone\u2019s camera at the code, then tap to add ' + (who || 'this number') + ' to your contacts.' }];
    var bg = document.createElement('div');
    bg.className = 'nvqr-bg';
    var ac = accent();
    bg.innerHTML = '<div class="nvqr" role="dialog" aria-modal="true" aria-labelledby="nvqr-t"' + (ac ? ' style="--nvqr-ac:' + ac + '"' : '') + '>'
      + '<button type="button" class="nvqr-x" aria-label="Close">\u00d7</button>'
      + '<h3 id="nvqr-t"></h3><p class="nvqr-n"></p><div class="nvqr-code" role="img"></div><p class="nvqr-h"></p>'
      + (modes.length > 1 ? '<div class="nvqr-sw">' + modes.map(function (m, i) { return '<button type="button" data-i="' + i + '">' + m.label + '</button>'; }).join('') + '</div>' : '')
      + '</div>';
    bg.querySelector('.nvqr-n').textContent = pretty(num);
    function pick(i) {
      var m = modes[i];
      bg.querySelector('h3').textContent = m.title;
      bg.querySelector('.nvqr-h').textContent = m.help;
      var code = bg.querySelector('.nvqr-code');
      code.setAttribute('aria-label', 'QR code: ' + m.title);
      code.setAttribute('data-qr', m.data);
      code.innerHTML = qrSvg(m.data);
      [].forEach.call(bg.querySelectorAll('.nvqr-sw button'), function (b) {
        var on = Number(b.dataset.i) === i;
        b.classList.toggle('on', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
    }
    bg.addEventListener('click', function (e) {
      if (e.target === bg || e.target.closest('.nvqr-x')) return close();
      var b = e.target.closest('.nvqr-sw button');
      if (b) pick(Number(b.dataset.i));
    });
    document.body.appendChild(bg);
    open = bg;
    pick(0);
    document.addEventListener('keydown', onKey, true);
    bg.querySelector('.nvqr-x').focus();
  }

  // For pages that build their own message, such as a calendar slot request: NovakContactQR.show('sms', num, { body }).
  window.NovakContactQR = {
    desktop: desktop,
    show: function (kind, num, opt) {
      num = String(num).replace(/[^\d+]/g, '');
      withLib(function () { show(kind === 'sms' ? 'sms' : 'tel', num, opt); });
    }
  };

  // Window-level, so it runs after the page's own click handlers: a click a page already handled is left alone.
  window.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var a = e.target.closest && e.target.closest('a[href^="tel:" i],a[href^="sms:" i]');
    if (!a || a.hasAttribute('data-no-qr') || !desktop()) return;
    var href = a.getAttribute('href');
    var num = digits(href);
    if (!/\d{7,}/.test(num)) return;
    e.preventDefault();
    var kind = /^sms:/i.test(href) ? 'sms' : 'tel';
    var body = kind === 'sms' ? bodyOf(href) : '';
    // If the QR library can't load, hand the link to the computer as before.
    withLib(function () { show(kind, num, { body: body }); }, function () { location.href = href; });
  });
})();
