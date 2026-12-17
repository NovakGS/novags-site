// Listing sites, Call and Text on a computer (Gregg, Dec 16: "when visitors click call or text travis, or any realtor,
// from a desktop computer, that should present a QR code on the screen they can scan which will put travis' number
// in their phone, ready to call or save as a contact").
// On a computer (mouse, no touch screen), a click on a realtor's phone or text link opens a QR code instead of
// handing the number to the computer. Call shows a code that dials the number, with a switch to a code that saves the
// realtor as a contact. Text shows a code that starts a text. Phones and tablets keep tap to call and tap to text.
// The page's click tracking still sees the click: this only stops the computer from opening its own phone app.
// QR codes are drawn here with qrcode-generator 1.4.4 (Kazuhiko Arase, MIT), vendor/qrcode-generator-1.4.4.js.
(function () {
  if (window.__nvContactQr) return;
  window.__nvContactQr = true;
  var NOT_REALTOR = /^\+?1?6088200224$/; // Novak Geospatial Solutions' own number stays a plain link

  function desktop() {
    return matchMedia('(hover: hover) and (pointer: fine)').matches && !matchMedia('(any-pointer: coarse)').matches;
  }
  function digits(href) { return decodeURIComponent(href.replace(/^(tel|sms):/i, '').split(/[?;&]/)[0]).replace(/[^\d+]/g, ''); }
  function pretty(d) {
    var m = d.replace(/^\+?1/, '').match(/^(\d{3})(\d{3})(\d{4})$/);
    return m ? '(' + m[1] + ') ' + m[2] + '-' + m[3] : d;
  }
  // textContent, not innerText: buttons styled in capitals would otherwise give "TRAVIS"
  function txt(el) { return (el && el.textContent || '').replace(/\s+/g, ' ').trim(); }
  function nice(w) { return w && w === w.toUpperCase() ? w.charAt(0) + w.slice(1).toLowerCase() : w; }

  // who the number belongs to: "Call Travis" / "Text Travis" buttons give the first name; the Contact tab gives the full name
  function person(num) {
    var first = '';
    document.querySelectorAll('a[href^="tel:"],a[href^="sms:"]').forEach(function (a) {
      var m = !first && digits(a.getAttribute('href')) === num && txt(a).match(/^(?:call|text)\s+([A-Z][\w'-]+)/i);
      if (m) first = nice(m[1]);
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
    var name = (p.full || p.first || '').split(',')[0].trim();
    var parts = name.split(/\s+/), last = parts.length > 1 ? parts.pop() : '', firstN = parts.join(' ');
    var esc = function (s) { return String(s).replace(/([\\;,])/g, '\\$1'); };
    var v = ['BEGIN:VCARD', 'VERSION:3.0', 'N:' + esc(last) + ';' + esc(firstN) + ';;;', 'FN:' + esc(name),
      'TEL;TYPE=CELL,VOICE:' + num];
    if (p.email) v.push('EMAIL;TYPE=WORK:' + p.email);
    v.push('URL:' + location.origin + location.pathname, 'END:VCARD');
    return v.join('\r\n');
  }

  function qrSvg(text) {
    qrcode.stringToBytes = function (s) { return Array.prototype.slice.call(new TextEncoder().encode(s)); };
    var q = qrcode(0, 'M');
    q.addData(text, 'Byte');
    q.make();
    return q.createSvgTag({ cellSize: 6, margin: 3, scalable: true });
  }

  var css = '.nvqr-bg{position:fixed;inset:0;z-index:2147483000;background:rgba(10,13,18,.55);display:flex;align-items:center;justify-content:center;padding:20px}'
    + '.nvqr{position:relative;background:#fff;color:#191919;border-radius:14px;box-shadow:0 18px 60px rgba(0,0,0,.35);width:340px;max-width:100%;padding:26px 26px 22px;text-align:center;font-family:inherit}'
    + '.nvqr h3{margin:0 0 4px;font-size:19px;font-weight:700;line-height:1.25;color:#191919}'
    + '.nvqr .nvqr-n{font-size:15px;color:#555;margin:0 0 14px}'
    + '.nvqr .nvqr-code{width:236px;height:236px;margin:0 auto;border:1px solid rgba(25,25,25,.13);border-radius:10px;overflow:hidden}'
    + '.nvqr .nvqr-code svg{display:block;width:100%;height:100%}'
    + '.nvqr .nvqr-h{font-size:13.5px;color:#4a4a4a;margin:12px 0 0;line-height:1.45}'
    + '.nvqr .nvqr-sw{margin-top:14px;display:flex;gap:8px;justify-content:center}'
    + '.nvqr .nvqr-sw button{font:inherit;font-size:12.5px;font-weight:600;letter-spacing:.04em;text-transform:uppercase;padding:8px 12px;border-radius:6px;border:1px solid rgba(25,25,25,.22);background:#fff;color:#191919;cursor:pointer}'
    + '.nvqr .nvqr-sw button.on{background:var(--nvqr-ac,#556d3d);border-color:var(--nvqr-ac,#556d3d);color:#fff}'
    + '.nvqr .nvqr-x{position:absolute;top:8px;right:10px;width:34px;height:34px;border:0;background:none;font-size:24px;line-height:1;color:#6b6b6b;cursor:pointer;border-radius:50%}'
    + '.nvqr .nvqr-x:hover{background:#f1f1f1}';

  function accent() {
    var c = '';
    [].some.call(document.querySelectorAll('a[href^="tel:"]'), function (a) {
      var b = getComputedStyle(a).backgroundColor;
      if (b && b !== 'transparent' && !/rgba\(\s*0,\s*0,\s*0,\s*0\s*\)/.test(b) && !/255,\s*255,\s*255/.test(b)) { c = b; return true; }
      return false;
    });
    return c;
  }

  var open = null;
  function close() { if (open) { open.remove(); open = null; document.removeEventListener('keydown', onKey, true); } }
  function onKey(e) { if (e.key === 'Escape') close(); }

  function show(kind, num) {
    if (!document.getElementById('nvqr-css')) {
      var st = document.createElement('style'); st.id = 'nvqr-css'; st.textContent = css; document.head.appendChild(st);
    }
    close();
    var p = person(num), who = p.first || 'the Agent';
    var modes = kind === 'sms'
      ? [{ k: 'text', label: 'Text', title: 'Scan to Text ' + who, data: 'SMSTO:' + num + ':', help: 'Point your phone\u2019s camera at the code to start a text to ' + who + '.' }]
      : [{ k: 'call', label: 'Call', title: 'Scan to Call ' + who, data: 'tel:' + num, help: 'Point your phone\u2019s camera at the code, then tap to call.' },
         { k: 'save', label: 'Save Contact', title: 'Scan to Save ' + who + ' as a Contact', data: vcard(p, num), help: 'Point your phone\u2019s camera at the code, then tap to add ' + who + ' to your contacts.' }];
    var bg = document.createElement('div');
    bg.className = 'nvqr-bg';
    var ac = accent();
    bg.innerHTML = '<div class="nvqr" role="dialog" aria-modal="true" aria-labelledby="nvqr-t"' + (ac ? ' style="--nvqr-ac:' + ac + '"' : '') + '>'
      + '<button type="button" class="nvqr-x" aria-label="Close">\u00d7</button>'
      + '<h3 id="nvqr-t"></h3><p class="nvqr-n">' + pretty(num) + '</p><div class="nvqr-code"></div><p class="nvqr-h"></p>'
      + (modes.length > 1 ? '<div class="nvqr-sw">' + modes.map(function (m, i) { return '<button type="button" data-i="' + i + '">' + m.label + '</button>'; }).join('') + '</div>' : '')
      + '</div>';
    function pick(i) {
      var m = modes[i];
      bg.querySelector('h3').textContent = m.title;
      bg.querySelector('.nvqr-h').textContent = m.help;
      bg.querySelector('.nvqr-code').innerHTML = qrSvg(m.data);
      [].forEach.call(bg.querySelectorAll('.nvqr-sw button'), function (b) { b.classList.toggle('on', Number(b.dataset.i) === i); });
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

  document.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var a = e.target.closest && e.target.closest('a[href^="tel:"],a[href^="sms:"]');
    if (!a || !desktop() || typeof qrcode !== 'function') return;
    var num = digits(a.getAttribute('href'));
    if (!num || NOT_REALTOR.test(num)) return;
    e.preventDefault();
    show(/^sms:/i.test(a.getAttribute('href')) ? 'sms' : 'tel', num);
  });
})();
