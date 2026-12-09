// Cloudflare Pages Function: tracks the public sample at /samples/volumetrics/.
//
// Every visit is logged to the same D1 events table as the client pages (binding NOVAK_DB), under the
// pseudo job 'sample-volumetrics', so /clients/admin/sample-volumetrics/ shows it like a client project:
// each visit, which panel tabs, quick views and layers were used, time on page, and every file downloaded.
//
// Tracked links (/go/<code> and /q/<code>, functions/q/[code].js) arrive with ?utm_campaign=<code>. The code is
// kept in a cookie for 180 days, so a person's later visits (and downloads) are still credited to their link.
//
// Not logged: browsers marked as yours (novakgs.com/?internal=1), bots and link previews.
// The page itself is served unchanged apart from the activity script added at the end of <body>.

import { BEACON, UI_KINDS, logEvents, newSid, readCookie } from '../../clients/[[path]].js';
import { QR_CODES } from '../../q/[code].js';

const JOB = 'sample-volumetrics';
const BASE = '/samples/volumetrics/';
const SRC_COOKIE = 'nv_src';
const SID_COOKIE = 'nv_ssid';
const KINDS = [...UI_KINDS, 'download'];
const BOTS = /bot|crawl|spider|slurp|preview|facebookexternalhit|embedly|whatsapp|skype|discord|slack|curl|wget|python|httpclient|headless|monitor|scan(ner)?\//i;

// Downloads on the sample go straight to maps.novakgs.com, so the server never sees them: report each one from the page.
const DL_SCRIPT = `<script>(()=>{const U='${BASE}_t';document.addEventListener('click',(e)=>{const a=e.target.closest&&e.target.closest('a.dl,a.pricebtn');if(!a)return;
const f=a.getAttribute('download')||((a.querySelector('.f')||{}).textContent||'').trim()||decodeURIComponent((a.getAttribute('href')||'').split('/').pop().split('?')[0]);
const n=((a.querySelector('.n')||a).textContent||'').replace(/\\s+/g,' ').trim().slice(0,60);
const b=JSON.stringify([['download',(n&&n!==f?n+' ('+f+')':f).slice(0,150),Date.now()]]);
try{navigator.sendBeacon(U,new Blob([b],{type:'application/json'}))}catch(x){fetch(U,{method:'POST',body:b,keepalive:true})}},true)})();</script>`;

const isInternal = (request) => /(?:^|;\s*)novak_internal=1(?:;|$)/.test(request.headers.get('Cookie') || '');
const isBot = (request) => { const ua = request.headers.get('User-Agent') || ''; return !ua || BOTS.test(ua); };
const validCode = (c) => !!c && Object.prototype.hasOwnProperty.call(QR_CODES, c);

export async function onRequest({ request, env, next, waitUntil }) {
  waitUntil = waitUntil || ((p) => p);
  const url = new URL(request.url);

  // activity reports from the page
  if (url.pathname === BASE + '_t') {
    if (request.method !== 'POST') return new Response('Not allowed.', { status: 405 });
    if (isInternal(request) || isBot(request)) return new Response(null, { status: 204 });
    let list = [];
    try { list = await request.json(); } catch {}
    list = (Array.isArray(list) ? list : []).slice(0, 40)
      .filter((e) => Array.isArray(e) && KINDS.includes(e[0]))
      .map(([k, d, ts]) => [k, k === 'time' ? String(Math.min(Math.max(parseInt(d, 10) || 0, 0), 7200)) : String(d || ''),
        Math.abs((Number(ts) || 0) - Date.now()) < 864e5 ? Number(ts) : Date.now()]);
    const sid = readCookie(request, SID_COOKIE);
    if (sid && list.length) waitUntil(logEvents(env, request, JOB, sid, list));
    return new Response(null, { status: 204 });
  }

  // ask for the full page, never a 304, so every visit is seen
  let req = request;
  if (request.method === 'GET' && (request.headers.has('If-None-Match') || request.headers.has('If-Modified-Since'))) {
    const hh = new Headers(request.headers); hh.delete('If-None-Match'); hh.delete('If-Modified-Since');
    req = new Request(request, { headers: hh });
  }
  const res = await next(req);
  if (request.method !== 'GET' || !(res.headers.get('Content-Type') || '').includes('text/html')) return res;
  if (isInternal(request) || isBot(request)) return res;

  try {
    const fromLink = url.searchParams.get('utm_campaign');
    const src = validCode(fromLink) ? fromLink : (validCode(readCookie(request, SRC_COOKIE)) ? readCookie(request, SRC_COOKIE) : '');
    let sid = readCookie(request, SID_COOKIE);
    const h = new Headers(res.headers);
    h.set('Cache-Control', 'private, no-cache');
    if (!sid) { sid = newSid(); h.append('Set-Cookie', `${SID_COOKIE}=${sid}; Path=${BASE}; HttpOnly; Secure; SameSite=Lax`); }
    if (validCode(fromLink)) h.append('Set-Cookie', `${SRC_COOKIE}=${fromLink}; Path=${BASE}; Max-Age=${180 * 86400}; HttpOnly; Secure; SameSite=Lax`);
    const page = url.pathname.slice(BASE.length).replace(/index\.html?$/, '') || 'Sample page';
    const events = [['page', page]];
    if (src) events.push(['source', src]);
    waitUntil(logEvents(env, request, JOB, sid, events));
    const out = new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
    return new HTMLRewriter().on('body', { element(el) { el.append(BEACON(BASE) + DL_SCRIPT, { html: true }); } }).transform(out);
  } catch (e) {
    return res;   // tracking must never break the page
  }
}
