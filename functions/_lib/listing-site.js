// What a client's own listing address answers (functions/_lib/listing-hosts.js names the addresses). Called by
// functions/_middleware.js before anything else on the site, so on that address only these open:
//   /<listing>/...        that company's listings, through functions/listings like the novakgs.com ones
//   the shared files a listing page uses (page scripts, phone layout, 3D viewer, wind forecast)
//   /_maps/...            the 3D models. They live on maps.novakgs.com, which only answers pages on Novak's own
//                         addresses, so they are passed through here
// Everything else (Novak's pages, the admin page, portals, the app, other companies' listings) is "not found".
import { onRequest as listing } from '../listings/[[path]].js';

const NOINDEX = 'noindex, nofollow, noarchive, nosnippet, noimageindex';
const MAPS = 'https://maps.novakgs.com/';
const SHARED = [/^\/listing-fixes\/[\w./-]+$/, /^\/phone\/v1\/[\w.-]+$/, /^\/viewer3d\/hd\/$/, /^\/img\/brand\/novak-logo-light\.png$/, /^\/api\/conditions$/];
const TEXT = /^(text\/html|text\/css|text\/javascript|application\/javascript)/i;
const esc = (s) => String(s || '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function page(site, status, title, text) {
  return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow"><title>${esc(title)} | ${esc(site.company)}</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;box-sizing:border-box;background:#f4f6f8;color:#12161c;font:16px/1.55 "Segoe UI",system-ui,Arial,sans-serif}
main{max-width:460px;text-align:center}h1{margin:0 0 10px;font-size:26px;line-height:1.2}p{margin:0 0 10px;color:#3d4650}.co{font-weight:600;color:#12161c}a{color:inherit}</style></head>
<body><main><p class="co">${esc(site.company)}</p><h1>${esc(title)}</h1><p>${esc(text)}</p>${site.website ? `<p><a href="${esc(site.website)}">Go to our website</a></p>` : ''}</main></body></html>`,
  { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': NOINDEX } });
}
const go = (to, status = 302) => new Response(null, { status, headers: { Location: to, 'Cache-Control': 'no-store', 'X-Robots-Tag': NOINDEX } });

// the listing files are written for novakgs.com/listings/<brand>/, so their own addresses are changed as they are sent.
// abs: the 3D viewer page needs the models' whole address; everywhere else they are given from the top of this site
async function localize(res, site, origin, abs) {
  if (res.status !== 200 || !res.body || !TEXT.test(res.headers.get('Content-Type') || '')) return res;
  const old = `/listings/${site.brand}/`, maps = abs ? `${origin}/_maps/` : '/_maps/';
  let t = await res.text();
  t = t.split(`https://novakgs.com${old}`).join(`${origin}/`).split(old).join('/')
    .split(old.replace(/\//g, '\\/')).join('\\/')
    .split(MAPS).join(maps).split(encodeURIComponent(MAPS)).join(encodeURIComponent(maps));
  const h = new Headers(res.headers);
  h.delete('Content-Length'); h.delete('ETag'); h.delete('Accept-Ranges');
  return new Response(t, { status: 200, headers: h });
}

async function maps(request, url) {
  if (!/^\/_maps\/[a-z0-9][a-z0-9-]{3,80}\/[\w./ %()-]+$/i.test(url.pathname) || /(^|\/)\.\.?(\/|$)/.test(decodeURIComponent(url.pathname))) return null;
  const h = new Headers();
  for (const k of ['Range', 'If-None-Match', 'If-Modified-Since', 'If-Range', 'Accept']) { const v = request.headers.get(k); if (v) h.set(k, v); }
  const r = await fetch(MAPS + url.pathname.slice('/_maps/'.length) + url.search, { method: request.method, headers: h });
  if (![200, 206, 304, 416].includes(r.status)) return null;
  const out = new Headers();
  for (const k of ['Content-Type', 'Content-Length', 'Content-Range', 'Accept-Ranges', 'ETag', 'Last-Modified', 'Cache-Control']) { const v = r.headers.get(k); if (v) out.set(k, v); }
  if (r.headers.get('Content-Encoding')) out.delete('Content-Length');   // it was sent compressed; the length is of that copy
  out.set('X-Robots-Tag', NOINDEX);
  return new Response(r.body, { status: r.status, headers: out });
}

/** What the Listing Addresses program reads: that this address reaches the site, and whose it is by its folder name (the
 *  part of every one of that company's novakgs.com links). Nothing else about the client. */
export const checkFile = (site) => new Response(JSON.stringify({ listings: 1, folder: site ? site.brand : null, live: site ? !!site.live : null }),
  { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Robots-Tag': NOINDEX } });

/** The stored addresses couldn't be read just now, so this address can't be told apart from an unknown one. */
export const notReady = () => new Response('This page is not available right now. Please try again in a minute.',
  { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'Retry-After': '60', 'X-Robots-Tag': NOINDEX } });

export async function clientSite(ctx, site) {
  const { request, env } = ctx, url = new URL(request.url), path = url.pathname;
  const missing = () => page(site, 404, 'Page Not Found', 'This address doesn’t open a listing. Please check the link you were sent.');
  const reading = request.method === 'GET' || request.method === 'HEAD';
  if (path === '/' && reading) return site.website ? go(site.website) : page(site, 200, 'Property Listings', 'To see a property, open the listing link you were sent.');
  if (path === '/robots.txt') return new Response('User-agent: *\nAllow: /\n', { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  if (path.startsWith('/_maps/')) return (reading && await maps(request, url).catch(() => null)) || missing();
  if (SHARED.some((re) => re.test(path))) {
    if (!reading) return missing();
    const r = await ctx.next();
    if (r.status === 404) return missing();
    return localize(r, site, url.origin, path.startsWith('/viewer3d/'));
  }
  // the old form of an address, on this one: the page's scripts still ask for some files that way
  const old = `/listings/${site.brand}/`;
  if (path.startsWith(old) && path.length > old.length) return go(`${url.origin}/${path.slice(old.length)}${url.search}`, 307);

  const parts = path.split('/').filter(Boolean);
  let slug = '';
  try { slug = decodeURIComponent(parts[0] || ''); } catch { return missing(); }
  // whatever comes first is looked up as one of this company's listings, so /clients/, /quote/ and the rest find nothing
  if (!/^[A-Za-z0-9][\w-]*$/.test(slug)) return missing();
  if (parts.length === 1 && !path.endsWith('/')) return go(`${url.origin}${path}/${url.search}`, 301);

  const inner = new URL(request.url);
  inner.pathname = old + path.slice(1);
  const headers = new Headers(request.headers);
  headers.delete('If-None-Match');   // the text is changed on the way out, so an old copy's tag doesn't speak for it
  const req = new Request(inner.toString(), { method: request.method, headers, body: reading ? undefined : request.body, redirect: 'manual', cf: request.cf });
  const res = await listing({ request: req, env, params: { path: [site.brand, ...parts] }, waitUntil: ctx.waitUntil.bind(ctx), site: { ...site, base: `/${slug}/`, brand: site.brand } });
  if (res.status === 404 && (path.endsWith('/') || /\.html$/i.test(path))) return missing();
  const out = await localize(res, site, url.origin, false);
  if (!site.search || res.status !== 200 || /private/.test(res.headers.get('Cache-Control') || '') || /no-store/.test(res.headers.get('Cache-Control') || '')) return out;
  // search is on for this company, and this listing has no password
  const h = new Headers(out.headers); h.delete('X-Robots-Tag');
  if (!/^text\/html/i.test(h.get('Content-Type') || '')) return new Response(out.body, { status: 200, headers: h });
  return new HTMLRewriter().on('meta[name="robots"]', { element(el) { el.remove(); } }).transform(new Response(out.body, { status: 200, headers: h }));
}
