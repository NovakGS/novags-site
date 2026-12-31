// The wind compass on Go/No-Go: a dial with an arrow blowing the way the wind does, from the station's last report or the
// forecast hour picked. On a phone the dial can turn with the phone, so the arrow lies along the real wind.
import { esc } from './app.js';

const DIRS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
export const point = (deg) => DIRS[Math.round(deg / 22.5) % 16];
const STORE = 'novak-ops-compass';
let heading = null, follow = true, seen = false;      // heading: degrees the top of the phone points, clockwise from north
try { follow = localStorage.getItem(STORE) !== 'north'; } catch {}
const asks = typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function' && navigator.maxTouchPoints > 0;      // an iPhone needs a tap first

// w: { dir, main, sub, src } where dir is where the wind comes from, in degrees, or null when it's calm or shifting
export function compassCard(w, title) {
  const tick = (a) => `<path d="M100 ${a % 30 ? 19 : 14}V26" transform="rotate(${a} 100 100)"/>`, letter = (t, a) => `<g transform="rotate(${a} 100 100)"><text x="100" y="44" data-a="${a}">${t}</text></g>`;
  return `<section class="card wind"><div class="wind-head"><h2>${title}</h2><button type="button" class="wind-btn" id="wind-turn" hidden></button></div><div class="wind-body">
    <svg class="dial" viewBox="0 0 200 200" role="img" aria-label="${esc(`${title}: ${w.main}${w.sub ? `, ${w.sub}` : ''}`)}"><circle cx="100" cy="100" r="88"/><g id="dial-turn"><g class="ticks">${Array.from({ length: 24 }, (x, i) => tick(i * 15)).join('')}</g><path class="north" d="M100 3l7 12H93z"/>
      ${letter('N', 0)}${letter('E', 90)}${letter('S', 180)}${letter('W', 270)}
      ${w.dir === null ? '' : `<g class="arrow" transform="rotate(${w.dir} 100 100)"><path d="M100 56V134"/><path d="M82 118l18 24 18-24z"/></g>`}</g>${w.dir === null ? '<circle class="calm" cx="100" cy="100" r="9"/>' : ''}</svg>
    <div class="wind-text"><b>${esc(w.main)}</b>${w.sub ? `<span>${esc(w.sub)}</span>` : ''}<small>${esc(w.src)}</small><small id="wind-how"></small></div></div></section>`;
}

const root = () => document.getElementById('dial-turn');
function paint() {
  const g = root(), b = document.getElementById('wind-turn'), how = document.getElementById('wind-how');
  if (!g) return;
  const on = follow && heading !== null, a = on ? -heading : 0;
  g.setAttribute('transform', `rotate(${a.toFixed(1)} 100 100)`);
  g.querySelectorAll('text').forEach((t) => t.setAttribute('transform', `rotate(${(-a - Number(t.dataset.a)).toFixed(1)} 100 39)`));      // letters stay upright
  b.hidden = !seen && !asks;
  b.textContent = on ? 'Keep North Up' : 'Turn With My Phone';
  how.textContent = on ? `Turning with your phone. Hold it flat; it’s pointing ${point(heading)}.` : g.querySelector('.arrow') ? 'North is up. The arrow blows the way the wind does.' : '';
}
function turned(e) {
  const top = typeof e.webkitCompassHeading === 'number' ? e.webkitCompassHeading : e.absolute && e.alpha !== null ? 360 - e.alpha : null;
  if (top === null) return;
  const next = (top + ((screen.orientation && screen.orientation.angle) || 0) + 720) % 360;
  if (seen && heading !== null) { const d = ((next - heading + 540) % 360) - 180; if (Math.abs(d) < 0.5) return; heading = (heading + d * 0.3 + 360) % 360; } else heading = next;      // smoothed, the short way around north
  seen = true; paint();
}
const NAMES = ['deviceorientationabsolute', 'deviceorientation'];
export function startCompass(el) {
  const listen = () => NAMES.forEach((n) => addEventListener(n, turned));
  const click = async (e) => {
    if (!e.target.closest('#wind-turn')) return;
    const on = follow && heading !== null;
    if (!on && heading === null && asks) { try { if (await DeviceOrientationEvent.requestPermission() !== 'granted') throw 0; } catch { document.getElementById('wind-how').textContent = 'Your phone didn’t allow the compass. North is up.'; return; } }
    follow = !on;
    try { localStorage.setItem(STORE, follow ? 'phone' : 'north'); } catch {}
    paint();
  };
  listen();
  el.addEventListener('click', click);
  return { paint, stop() { NAMES.forEach((n) => removeEventListener(n, turned)); el.removeEventListener('click', click); heading = null; seen = false; } };
}
