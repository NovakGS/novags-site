// Peaceful Waters, Contact tab (Gregg, Dec 15):
// 1. The Novak Geospatial Solutions box moves to the bottom of the tab, under a thick line, with tight line spacing.
// 2. Travis's round "TH" bubble shows his headshot from his United Country Midwest Lifestyle Auctions agent page
//    (served here as agent-photo; the initials come back if the photo can't load).
(function () {
  var css = '#pane-contact .pw-nov-wrap{margin-top:30px;padding-top:24px;border-top:4px solid #56683f}'
    + '#pane-contact .pw-nov .bd{gap:2px;padding-top:10px}'
    + '#pane-contact .pw-nov p{margin:0;line-height:1.35}'
    + '#pane-contact .pw-nov .ln{gap:2px 18px;margin-top:2px}'
    + '#pane-contact .xav.pw-av-img{background:none;overflow:hidden}'
    + '#pane-contact .xav.pw-av-img img{width:100%;height:100%;object-fit:cover;object-position:50% 30%;border-radius:999px;display:block}';
  function run() {
    var pane = document.getElementById('pane-contact');
    if (!pane) return;
    if (!document.getElementById('pw-contact-css')) {
      var st = document.createElement('style'); st.id = 'pw-contact-css'; st.textContent = css; document.head.appendChild(st);
    }
    var nov = null;
    pane.querySelectorAll('.contact > .box').forEach(function (b) {
      var h = b.querySelector('h4');
      if (h && /property mapping/i.test(h.textContent)) nov = b;
    });
    if (nov && !nov.classList.contains('pw-nov')) {
      nov.classList.add('pw-nov');
      var wrap = document.createElement('div'); wrap.className = 'pw-nov-wrap';
      wrap.appendChild(nov); pane.appendChild(wrap);
    }
    var av = pane.querySelector('.xav');
    if (av && !av.classList.contains('pw-av-img')) {
      var im = new Image();
      im.alt = 'Travis Hamele';
      im.onload = function () { av.textContent = ''; av.classList.add('pw-av-img'); av.removeAttribute('aria-hidden'); av.appendChild(im); };
      im.src = 'agent-photo';
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run();
})();
