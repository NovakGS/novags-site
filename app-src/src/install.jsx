// "Get the App": iPhone can't install an app file from a website, so it's Safari's Share, then Add to Home Screen.
// Android's Chrome offers its own Install button, which this shows when the browser allows it.
import { useEffect, useState } from 'react';
import { Icon } from './ui.jsx';

let deferred = null;
const listeners = new Set();
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; listeners.forEach((f) => f()); });
  window.addEventListener('appinstalled', () => { deferred = null; listeners.forEach((f) => f()); });
}
export const installed = () => (typeof window !== 'undefined') && (window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true);
export function platform() {
  const ua = navigator.userAgent;
  if (/iPhone|iPod/.test(ua) || (/iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1))) return /CriOS|FxiOS|EdgiOS/.test(ua) ? 'ios-other' : 'ios';
  if (/Android/.test(ua)) return 'android';
  return 'desktop';
}

function useInstall() {
  const [, tick] = useState(0);
  useEffect(() => { const f = () => tick((n) => n + 1); listeners.add(f); return () => listeners.delete(f); }, []);
  return deferred;
}

function Steps({ p, prompt }) {
  if (p === 'ios') return (
    <ol className="steps">
      <li>Tap <b>Share</b> <span className="share-ic"><Icon n="share" size={16} /></span> at the bottom of Safari.</li>
      <li>Scroll down and tap <b>Add to Home Screen</b>.</li>
      <li>Tap <b>Add</b>. The Novak icon is now on your home screen.</li>
    </ol>
  );
  if (p === 'ios-other') return <p className="muted">On iPhone, Safari works best: open <b>novakgs.com/app</b> in <b>Safari</b>, then tap Share and Add to Home Screen.</p>;
  if (p === 'android') return prompt
    ? <button className="btn big" type="button" onClick={() => prompt.prompt()}>Install the Novak App</button>
    : (<ol className="steps"><li>Tap the <b>⋮</b> menu at the top of Chrome.</li><li>Tap <b>Install app</b> (or <b>Add to Home screen</b>).</li><li>Tap <b>Install</b>.</li></ol>);
  return <p className="muted">On a phone, open <b>novakgs.com/app</b>. On iPhone, tap Share, then Add to Home Screen. On Android, tap Install.{prompt ? '' : ' On a computer, it works right here in the browser.'}</p>;
}

// a small card on the sign-in screen, and the full Get the App screen
export function InstallCard({ compact }) {
  const prompt = useInstall();
  if (installed()) return null;
  const p = platform();
  if (compact) return (
    <div className="install mini"><img src="/app/icons/icon-64.png" alt="" width="40" height="40" />
      <span><b>Get the Novak App</b><small>{p === 'ios' ? 'Add it to your home screen from Safari.' : p === 'android' ? 'Install it on your phone.' : 'Add it to your phone’s home screen.'}</small></span>
      <a className="btn small" href="#/get">How</a></div>
  );
  return <div className="install"><Steps p={p} prompt={prompt} /></div>;
}

export function GetApp() {
  const prompt = useInstall();
  const p = platform();
  return (
    <div className="solo"><div className="card">
      <div className="logo"><img src="/app/icons/icon-192.png" alt="" width="72" height="72" style={{ borderRadius: 16 }} /></div>
      <div><p className="kicker">Novak Geospatial Solutions</p><h1>Get the Novak App</h1></div>
      {installed() ? <p className="ok">The app is installed on this device.</p> : <Steps p={p} prompt={prompt} />}
      <p className="muted">It opens full screen from its own icon, like any app, and updates by itself. Nothing to download from an app store.</p>
      <p><a className="btn ghost" href="#/">Back</a></p>
    </div></div>
  );
}
