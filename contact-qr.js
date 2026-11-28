/* Novak|GS contact buttons, sitewide.
   On a computer, Text (sms:) and phone-number (tel:) links open a QR code to scan with a phone.
   On phones and tablets they work as normal links. Email (mailto:) links are left alone so they open
   the visitor's own email program. Pages with their own QR handling (deer and pet recovery) keep it:
   any click a page already handled is skipped. */
(function () {
  var MOBILE = (window.matchMedia && matchMedia('(pointer: coarse)').matches) || /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
  if (MOBILE) return;

  var qrState = 0, qrWait = [];
  function withQR(cb) {
    if (window.NovakQR) return cb();
    qrWait.push(cb);
    if (qrState) return;
    qrState = 1;
    var s = document.createElement('script');
    s.src = '/qr.js';
    s.onload = function () { var w = qrWait; qrWait = []; w.forEach(function (f) { f(); }); };
    s.onerror = function () { qrState = 0; qrWait = []; };
    document.head.appendChild(s);
  }
  // Load the QR generator once the page is idle so the first click is instant.
  window.addEventListener('load', function () { setTimeout(function () { withQR(function () {}); }, 400); });

  var css = '.nqr{width:min(92vw,380px);padding:0;border:1px solid rgba(255,255,255,.12);border-top:3px solid #e8711a;border-radius:14px;background:#10151c;color:#eef1f3;box-shadow:0 24px 60px rgba(0,0,0,.55);font-family:Roboto,system-ui,-apple-system,"Segoe UI",sans-serif}' +
    '.nqr::backdrop{background:rgba(5,7,10,.72)}' +
    '.nqr-in{position:relative;padding:22px 22px 20px;display:flex;flex-direction:column;align-items:center;gap:12px;text-align:center}' +
    '.nqr-k{margin:0;font-family:"Roboto Mono",Consolas,monospace;font-size:12px;letter-spacing:.12em;text-transform:uppercase;color:#c3cad1}' +
    '.nqr-h{margin:0;font-size:21px;line-height:1.3;font-weight:700;color:#eef1f3}' +
    '.nqr-tile{background:#fff;border-radius:12px;padding:12px;box-shadow:0 10px 30px rgba(0,0,0,.45)}' +
    '.nqr-tile svg{display:block;width:220px;height:220px}' +
    '.nqr-p{margin:0;font-size:15px;line-height:1.5;color:#bec6ce;max-width:300px}' +
    '.nqr-alt{margin:0;font-size:14px;color:#a4adb6}.nqr-alt b{color:#eef1f3;font-weight:600;white-space:nowrap}' +
    '.nqr-x{position:absolute;top:8px;right:8px;width:36px;height:36px;border:0;border-radius:8px;background:transparent;color:#bec6ce;font-size:24px;line-height:1;cursor:pointer}' +
    '.nqr-x:hover,.nqr-x:focus-visible{background:rgba(255,255,255,.08);color:#eef1f3;outline:none}';

  var dlg;
  function build() {
    if (dlg) return dlg;
    var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
    dlg = document.createElement('dialog');
    dlg.className = 'nqr';
    dlg.setAttribute('aria-labelledby', 'nqr-h');
    dlg.innerHTML = '<div class="nqr-in"><button type="button" class="nqr-x" aria-label="Close">&times;</button>' +
      '<p class="nqr-k"></p><h2 class="nqr-h" id="nqr-h"></h2><div class="nqr-tile" role="img"></div>' +
      '<p class="nqr-p"></p><p class="nqr-alt"></p></div>';
    document.body.appendChild(dlg);
    dlg.querySelector('.nqr-x').addEventListener('click', function () { dlg.close(); });
    dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); });
    return dlg;
  }

  function pretty(n) {
    var d = n.replace(/\D/g, '');
    if (d.length === 11 && d[0] === '1') d = d.slice(1);
    return d.length === 10 ? '(' + d.slice(0, 3) + ') ' + d.slice(3, 6) + '-' + d.slice(6) : n;
  }

  function show(call, number, body) {
    var d = build();
    var num = pretty(number);
    d.querySelector('.nqr-k').textContent = call ? 'Call From Your Phone' : 'Text From Your Phone';
    d.querySelector('.nqr-h').textContent = call ? 'Call the Operator' : 'Text the Operator';
    d.querySelector('.nqr-p').textContent = call
      ? 'Scan with your phone camera. Your phone app opens with the number ready to dial. Just tap call.'
      : (body ? 'Scan with your phone camera. Your messages app opens with the message already filled in. Just hit send.'
              : 'Scan with your phone camera. Your messages app opens with a new text to the operator.');
    d.querySelector('.nqr-alt').innerHTML = 'Can&rsquo;t scan? ' + (call ? 'Call' : 'Text') + ' <b></b>';
    d.querySelector('.nqr-alt b').textContent = num;
    var tile = d.querySelector('.nqr-tile');
    tile.setAttribute('aria-label', call ? 'QR code that opens your phone app to call ' + num : 'QR code that opens a text message to ' + num);
    tile.innerHTML = window.NovakQR(call ? 'tel:' + number : 'SMSTO:' + number + ':' + (body || ''));
    d.showModal();
  }

  // Window-level listener runs after page-level handlers, so pages that already show their own QR code win.
  window.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var a = e.target.closest && e.target.closest('a[href^="sms:"],a[href^="tel:"]');
    if (!a || !window.HTMLDialogElement) return;
    var href = a.getAttribute('href');
    var call = href.indexOf('tel:') === 0;
    var rest = href.replace(/^(sms|tel):/, '');
    var number = decodeURIComponent(rest.split(/[?;&]/)[0]).replace(/[^\d+]/g, '');
    if (!number) return;
    var body = '';
    var m = rest.match(/[?&;]body=([^&]*)/);
    if (m) { try { body = decodeURIComponent(m[1].replace(/\+/g, ' ')); } catch (x) { body = m[1]; } }
    e.preventDefault();
    withQR(function () { show(call, number, body); });
  });
})();
