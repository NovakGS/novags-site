// Listing sites, Call and Text on a computer (Gregg, Dec 16 rule for all listing sites; Dec 21: the same QR codes
// "across the entire novakgs.com site"). The code now lives in one place, /contact-qr.js, shared by every page on
// novakgs.com. This file stays for listing pages that still point here and just loads the shared one.
(function () {
  if (window.__nvContactQr || document.querySelector('script[src*="/contact-qr.js?v=3"]')) return;
  var s = document.createElement('script');
  s.src = '/contact-qr.js?v=3';
  (document.head || document.documentElement).appendChild(s);
})();
