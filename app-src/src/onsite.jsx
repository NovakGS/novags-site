// On site: an aerial map of the property or listing with the phone's own position on it, live, and the distance to the
// property's point. Directions open the phone's own maps app. Sharing a listing: the phone's share menu, a text, or a QR
// code a buyer standing next to you can scan. Nothing here needs the buyer to have an account.
import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Icon } from './ui.jsx';
import { platform } from './install.jsx';

const IMAGERY = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
function feet(m) {
  const ft = m * 3.28084;
  return ft < 1000 ? `${Math.round(ft)} ft` : `${(ft / 5280).toFixed(ft < 52800 ? 1 : 0)} mi`;
}
export function directionsUrl(lat, lon) {
  return platform() === 'ios' ? `https://maps.apple.com/?daddr=${lat},${lon}` : `https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}`;
}

export function OnSiteMap({ lat, lon, name }) {
  const box = useRef(null), map = useRef(null), me = useRef(null), ring = useRef(null), watch = useRef(null);
  const [state, setState] = useState(''), [dist, setDist] = useState('');
  useEffect(() => {
    if (!box.current || map.current) return undefined;
    const m = L.map(box.current, { zoomControl: true, attributionControl: true }).setView([lat, lon], 16);
    L.tileLayer(IMAGERY, { maxZoom: 19, attribution: 'Imagery © Esri' }).addTo(m);
    L.circleMarker([lat, lon], { radius: 10, color: '#fff', weight: 3, fillColor: '#e8711a', fillOpacity: 1 }).addTo(m).bindTooltip(name, { direction: 'top', offset: [0, -8] });
    map.current = m;
    return () => { if (watch.current != null) navigator.geolocation.clearWatch(watch.current); m.remove(); map.current = null; };
  }, [lat, lon, name]);
  const follow = () => {
    if (!navigator.geolocation) { setState('This phone can’t share its location.'); return; }
    if (watch.current != null) { navigator.geolocation.clearWatch(watch.current); watch.current = null; setState(''); return; }
    setState('Finding where you are…');
    let first = true;
    watch.current = navigator.geolocation.watchPosition((p) => {
      const ll = [p.coords.latitude, p.coords.longitude], m = map.current;
      if (!m) return;
      if (!me.current) {
        ring.current = L.circle(ll, { radius: p.coords.accuracy, color: '#1a73e8', weight: 1, fillOpacity: 0.12 }).addTo(m);
        me.current = L.circleMarker(ll, { radius: 8, color: '#fff', weight: 3, fillColor: '#1a73e8', fillOpacity: 1 }).addTo(m);
      } else { me.current.setLatLng(ll); ring.current.setLatLng(ll).setRadius(p.coords.accuracy); }
      if (first) { m.fitBounds(L.latLngBounds([ll, [lat, lon]]).pad(0.3), { maxZoom: 18 }); first = false; }
      setDist(feet(m.distance(ll, [lat, lon])));
      setState(`You’re the blue dot (within about ${feet(p.coords.accuracy)}).`);
    }, () => { setState('Location is off or was declined. Turn it on for this app in your phone’s settings.'); watch.current = null; },
    { enableHighAccuracy: true, maximumAge: 5000, timeout: 30000 });
  };
  return (
    <div className="onsite">
      <div ref={box} className="onsite-map" role="img" aria-label={`Aerial map of ${name}`} />
      <div className="onsite-bar">
        <button type="button" className="btn small" onClick={follow}><Icon n="pin" size={16} /> {watch.current != null ? 'Stop' : 'Show where I am'}</button>
        <a className="btn small ghost" href={directionsUrl(lat, lon)} target="_blank" rel="noopener"><Icon n="map" size={16} /> Directions</a>
        {dist ? <span className="chip">{dist} to the pin</span> : null}
      </div>
      {state ? <p className="faint" role="status">{state}</p> : null}
    </div>
  );
}

// a QR code for the listing's address, drawn by the same small library the listing pages use (served from this site)
function loadQr() {
  if (window.qrcode) return Promise.resolve(window.qrcode);
  return new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = '/listing-fixes/vendor/qrcode-generator-1.4.4.js';
    s.onload = () => ok(window.qrcode); s.onerror = no;
    document.head.appendChild(s);
  });
}
function QrSheet({ l, close }) {
  const [svg, setSvg] = useState('');
  useEffect(() => { loadQr().then((qr) => { const q = qr(0, 'M'); q.addData(l.share); q.make(); setSvg(q.createSvgTag({ cellSize: 6, margin: 3, scalable: true })); }, () => setSvg('')); }, [l.share]);
  return (
    <div className="sheet-back" role="dialog" aria-modal="true" aria-labelledby="qr-h" onClick={close}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <h2 id="qr-h">{l.name}</h2>
        <p className="muted">Have the buyer point their phone’s camera here to open the listing.</p>
        <div className="qr" dangerouslySetInnerHTML={{ __html: svg }} />
        <button className="btn big" type="button" onClick={close}>Done</button>
      </div>
    </div>
  );
}

export function ShareButtons({ l }) {
  const [msg, setMsg] = useState(''), [qr, setQr] = useState(false);
  const text = `${l.name}${l.place ? `, ${l.place}` : ''}`;
  const share = async () => {
    setMsg('');
    if (navigator.share) { try { await navigator.share({ title: l.name, text, url: l.share }); } catch {} return; }
    try { await navigator.clipboard.writeText(l.share); setMsg('Link copied.'); } catch { setMsg(l.share); }
  };
  const sms = `sms:${platform() === 'ios' ? '&' : '?'}body=${encodeURIComponent(`${text}: ${l.share}`)}`;
  return (<>
    <div className="inline">
      <button className="btn small" type="button" onClick={share}><Icon n="share" size={16} /> Share</button>
      <a className="btn small ghost" href={sms}>Text a Buyer</a>
      <button className="btn small ghost" type="button" onClick={() => setQr(true)}>Show QR Code</button>
    </div>
    {msg ? <p className="faint" role="status">{msg}</p> : null}
    {qr ? <QrSheet l={l} close={() => setQr(false)} /> : null}
  </>);
}
