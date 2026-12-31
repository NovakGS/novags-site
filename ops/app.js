// Novak|GS Ops: the shell. Each screen is its own file in ops/screens/ with { id, title, icon, mount(el) }, and mount
// returns a function that tidies up on leaving it. To add a screen, import it and put it in SCREENS.
import { installButton } from './install.js';
import gonogo from './screens/gonogo.js';
import newjob from './screens/newjob.js';
import calendars from './screens/calendars.js';
import links from './screens/links.js';

const SCREENS = [gonogo, calendars, links, newjob];
// His admin page isn't a screen of the app: /ops/_admin signs him in there and opens it
const ADMIN = '<a href="/ops/_admin"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z"/></svg><span>Admin</span></a>';
const $ = (s, el = document) => el.querySelector(s);
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Every request to the app's own data. A sign-in that has run out goes back to the sign-in page.
export async function api(path, opts = {}) {
  let r;
  try { r = await fetch(`/ops/api/${path}`, { headers: opts.body ? { 'Content-Type': 'application/json' } : {}, ...opts, signal: AbortSignal.timeout(25000) }); }
  catch { throw new Error('No connection to the app.'); }
  if (r.status === 401) { location.href = '/ops/'; throw new Error('Your sign-in ended.'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `The app answered ${r.status}.`);
  return j;
}

let leave = null;
function show() {
  const s = SCREENS.find((x) => location.hash === `#${x.id}`) || SCREENS[0], el = $('#screen');
  if (leave) leave();
  document.title = `${s.title} | Novak|GS Ops`;
  $('#nav').innerHTML = SCREENS.map((x) => `<a href="#${x.id}"${x === s ? ' aria-current="page"' : ''}>${x.icon}<span>${esc(x.title)}</span></a>`).join('') + ADMIN;
  document.body.classList.toggle('many', SCREENS.length > 1);
  el.innerHTML = ''; leave = s.mount(el) || null;
}
addEventListener('hashchange', show);

const menu = $('#menu');
$('#menu-btn').addEventListener('click', () => menu.showModal());
document.addEventListener('click', (e) => {
  const d = e.target.closest('dialog');
  if (d && (e.target === d || e.target.closest('[data-close]'))) d.close();
});

installButton($('#install'), $('#install-how'));
// A new version replaces an open app by itself (ops/sw.js), so ask for one each time the app comes back on screen
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/ops/sw.js', { scope: '/ops/', updateViaCache: 'none' }).then((r) => {
  document.addEventListener('visibilitychange', () => { if (!document.hidden) r.update().catch(() => {}); });
}).catch(() => {});
show();
