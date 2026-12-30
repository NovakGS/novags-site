// Novak|GS Ops: the shell. Each screen is its own file in ops/screens/ with { id, title, icon, mount(el) }, and mount
// returns a function that tidies up on leaving it. To add a screen, import it and put it in SCREENS.
import gonogo from './screens/gonogo.js';

const SCREENS = [gonogo];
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
  $('#nav').innerHTML = SCREENS.map((x) => `<a href="#${x.id}"${x === s ? ' aria-current="page"' : ''}>${x.icon}<span>${esc(x.title)}</span></a>`).join('');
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
if (document.documentElement.dataset.test) document.querySelectorAll('.live-only').forEach((x) => x.remove());

// Install: Chrome and Edge hand over a prompt; an iPhone needs the Share button
let prompt = null;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); prompt = e; });
if (matchMedia('(display-mode: standalone)').matches || navigator.standalone) $('#install').remove();
else $('#install').addEventListener('click', async () => {
  if (prompt) { prompt.prompt(); prompt = null; return; }
  const how = $('#install-how'); how.hidden = false;
  how.textContent = /iPhone|iPad/.test(navigator.userAgent) ? 'In Safari, tap Share, then Add to Home Screen.' : 'In your browser’s menu, choose Install or Add to Home Screen.';
});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/ops/sw.js', { scope: '/ops/' }).catch(() => {});
show();
