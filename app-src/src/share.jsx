// Sharing a listing page with a buyer: the phone's own share menu, a text message, email, a copied link, or a QR code the
// buyer scans. It always shares the listing page's own address (the same page the portal links to).
import { useEffect, useState } from 'react';
import { Icon } from './ui.jsx';
import { platform } from './install.jsx';

function loadQr() {   // the same small QR library the listing pages use, served from this site
  if (window.qrcode) return Promise.resolve(window.qrcode);
  return new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = '/listing-fixes/vendor/qrcode-generator-1.4.4.js';
    s.onload = () => ok(window.qrcode); s.onerror = no;
    document.head.appendChild(s);
  });
}

export function ShareSheet({ l, close }) {
  const [msg, setMsg] = useState(''), [svg, setSvg] = useState('');
  useEffect(() => { loadQr().then((qr) => { const q = qr(0, 'M'); q.addData(l.share); q.make(); setSvg(q.createSvgTag({ cellSize: 6, margin: 3, scalable: true })); }, () => setSvg('')); }, [l.share]);
  const line = `${l.name}${l.where ? `, ${l.where}` : ''}`;
  const native = async () => {
    setMsg('');
    try { await navigator.share({ title: l.name, text: line, url: l.share }); } catch {}
  };
  const copy = async () => { try { await navigator.clipboard.writeText(l.share); setMsg('Link copied.'); } catch { setMsg(l.share); } };
  const sms = `sms:${platform() === 'ios' ? '&' : '?'}body=${encodeURIComponent(`${line}: ${l.share}`)}`;
  const mail = `mailto:?subject=${encodeURIComponent(l.name)}&body=${encodeURIComponent(`${line}\n\n${l.share}`)}`;
  return (
    <div className="sheet-back" role="dialog" aria-modal="true" aria-labelledby="sh-h" onClick={close}>
      <div className="sheet share" onClick={(e) => e.stopPropagation()}>
        <h2 id="sh-h">Share {l.name}</h2>
        <p className="muted">Send the listing page to a buyer, or have them scan the code with their phone’s camera.</p>
        {l.locked ? <p className="note-lock">This listing page asks for its password. Give the buyer the password along with the link.</p> : null}
        <div className="qr" dangerouslySetInnerHTML={{ __html: svg }} />
        <div className="shbtns">
          {navigator.share ? <button className="btn" type="button" onClick={native}><Icon n="share" size={18} />Share</button> : null}
          <a className="btn ghost" href={sms}><Icon n="text" size={18} />Text a Buyer</a>
          <a className="btn ghost" href={mail}><Icon n="mail" size={18} />Email</a>
          <button className="btn ghost" type="button" onClick={copy}><Icon n="copy" size={18} />Copy Link</button>
        </div>
        {msg ? <p className="faint" role="status">{msg}</p> : null}
        <p className="faint sm">{l.share}</p>
        <button className="btn big" type="button" onClick={close}>Done</button>
      </div>
    </div>
  );
}
