// The live pages inside the app: the company portal and the listing pages are shown exactly as novakgs.com serves them
// (same address, same sign-in, same request form and prices), in a frame under the app's own top bar. When the app asks
// for one part of a page (the portal's Request section, a listing's Downloads tab), it taps that part for the agent.
import { useEffect, useRef, useState } from 'react';
import { Icon } from './ui.jsx';

// portal sections: the phone layout's own section bar (phone/v1/phone.js), or on a wider screen the page's own tabs
const PANE = { how: 'pilot', pricing: 'pricing', get: 'sample', listings: 'how', request: 'pilot' };
function portalGo(doc, k) {
  const b = doc.querySelector(`.nvp-pbar button[data-nvp-k="${k}"]`);
  if (b) { b.click(); return true; }
  if (doc.documentElement.classList.contains('nv-phone') && !doc.documentElement.classList.contains('nvp-ready')) return false;   // phone layout still building
  const t = doc.querySelector(`.ptabs [role=tab][data-pane="${PANE[k]}"]`);
  if (!t) return false;
  t.click();
  if (k === 'request') { const s = doc.querySelector('#pp-pilot .hsteps > li'); if (s) s.click(); }
  return true;
}
// listing tabs: Property, Maps, Downloads, Contact; "onsite" opens the map and shows where you're standing
const TAB = { property: 'Property', maps: 'Maps', downloads: 'Downloads', contact: 'Contact' };
function listingGo(doc, k) {
  if (k === 'onsite') {
    const g = doc.querySelector('[aria-label="Show my location on the map"]');
    if (!g) return false;
    g.click(); return true;
  }
  const want = TAB[k];
  if (!want) return true;
  const t = [...doc.querySelectorAll('[role=tab], [data-p]')].find((x) => (x.textContent || '').trim() === want);
  if (!t) return false;
  t.click(); return true;
}

export function LiveFrame({ src, title, kind, part, onShare, home, onSignOut, switcher }) {
  const ref = useRef(null);
  const [loading, setLoading] = useState(true);
  const docRef = useRef(null), timer = useRef(0);
  useEffect(() => { setLoading(true); docRef.current = null; }, [src]);
  // tap the asked-for part (a portal section, a listing tab), retrying while the page builds its layout
  const drive = (doc, want) => {
    clearTimeout(timer.current);
    if (!doc || !want) return;
    let n = 0;
    const go = kind === 'portal' ? portalGo : listingGo;
    const tick = () => { let ok = false; try { ok = go(doc, want); } catch {} if (!ok && ++n < 40) timer.current = setTimeout(tick, 150); };
    tick();
  };
  useEffect(() => { if (docRef.current) drive(docRef.current, part); }, [part]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => clearTimeout(timer.current), []);
  const loaded = () => {
    setLoading(false);
    const f = ref.current;
    let doc;
    try { doc = f.contentDocument; } catch { return; }
    if (!doc) return;
    // links that leave novakgs.com, and files, open outside the frame (other sites often refuse to show in a frame,
    // and a file should open in the phone's own viewer or download)
    doc.addEventListener('click', (e) => {
      const a = e.target.closest && e.target.closest('a[href]');
      if (!a || a.hasAttribute('download')) return;
      // the portal's own Sign Out signs out of the app too
      if (onSignOut && /\/_signout$/.test(a.getAttribute('href') || '')) { e.preventDefault(); onSignOut(); return; }
      const href = a.getAttribute('href') || '';
      if (/^(tel|sms|mailto):/i.test(href) || href.startsWith('#')) return;
      let u; try { u = new URL(a.href); } catch { return; }
      const file = /\/files\/[^/]+\.[a-z0-9]{2,5}$/i.test(u.pathname) || /\.(pdf|zip|kmz|kml|gpx)$/i.test(u.pathname);
      if (u.origin !== location.origin || file) { e.preventDefault(); window.open(u.href, '_blank', 'noopener'); }
    }, true);
    docRef.current = doc;
    drive(doc, part);
  };
  const back = () => { if (history.length > 1) history.back(); else location.hash = '#/'; };
  return (
    <div className="live">
      <div className="live-bar">
        {home ? <span className="live-back live-logo"><img src="/app/icons/icon-64.png" alt="" width="28" height="28" /></span>
          : <button className="live-back" type="button" onClick={back} aria-label="Back"><Icon n="back" size={22} /></button>}
        {switcher || <b className="live-t">{title}</b>}
        {onShare ? <button className="live-act" type="button" onClick={onShare}><Icon n="share" size={18} /><span>Share</span></button>
          : home ? <a className="live-act" href="#/menu"><Icon n="menu" size={18} /><span>Menu</span></a>
          : <a className="live-act" href="#/"><Icon n="home" size={18} /><span>Portal</span></a>}
      </div>
      {loading ? <div className="live-load"><div className="loading">Loading…</div></div> : null}
      <iframe ref={ref} key={src} src={src} title={title} onLoad={loaded} allow="geolocation; fullscreen; clipboard-write; web-share" />
    </div>
  );
}
