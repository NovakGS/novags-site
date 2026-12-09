// Cloudflare Pages Function: every /go URL.
//
// Three kinds of link share this prefix:
//   1. Short links in functions/_lib/go-links.js (LinkedIn, and any slug added there).
//      Each real visit is logged in NOVAK_DB table go_clicks. ?src=qr counts as a QR scan;
//      anything else counts as a link. A trailing character such as a backtick is ignored.
//   2. Saved file links in NOVAK_DB table go_links. Same click log. Only an active row with
//      an https address redirects. The label is never sent to the visitor.
//   3. The same tracked codes as /q/<code> (functions/q/[code].js), for links shared online.
//      Those codes keep their current destination even if a saved row uses the same slug.
//
// GA4 was recording landing-page sessions on /go/linkedin because an unknown path on this
// site is served the homepage HTML (status 200, GTM included) while the browser URL stays
// put. These handlers always answer with a 302 and an empty body, and never call next(),
// so /go never falls through to that HTML. A thrown error still redirects, for the same reason.
//
// An unknown slug, an off saved link, or a saved address that is not https opens the
// homepage with an empty 302, the same response either way. A missing NOVAK_DB binding
// still redirects built-in slugs. Bots are redirected and not counted. The IP address
// is never stored for go_clicks.

import { goDb, lookupGo, lookupGoLink, purgeGo } from '../_lib/go-links.js';
import { onRequest as qrOnRequest, QR_CODES } from '../q/[code].js';

const BOTS = /bot|crawl|spider|slurp|preview|facebookexternalhit|embedly|whatsapp|skype|discord|slack|curl|wget|python|httpclient|headless|monitor|scan(ner)?\//i;

function segments(params) {
  const raw = params && params.path;
  const list = Array.isArray(raw) ? raw : (raw ? String(raw).split('/') : []);
  return list.map((part) => String(part || '').trim()).filter(Boolean);
}

function deviceClass(ua) {
  return /iPad|Tablet|Mobi|iPhone|Android/i.test(ua) ? 'mobile' : 'desktop';
}

function sourceOf(url) {
  const raw = (url.searchParams.get('src') || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 16);
  return raw || 'link';
}

function referrerHost(request) {
  const raw = request.headers.get('Referer') || '';
  if (!raw) return '';
  try { return new URL(raw).hostname.slice(0, 80); } catch { return ''; }
}

export function redirectTo(location) {
  return new Response(null, {
    status: 302,
    headers: {
      Location: location,
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex, nofollow',
      'Referrer-Policy': 'no-referrer',
    },
  });
}

async function logClick(env, row) {
  try {
    const d = await goDb(env);
    if (!d) return;
    if (Math.random() < 0.05) await purgeGo(d);
    await d.prepare(`INSERT INTO go_clicks (ts, slug, src, referrer, device, country, city)
      VALUES (?, ?, ?, ?, ?, ?, ?)`).bind(row.ts, row.slug, row.src, row.referrer, row.device, row.country, row.city).run();
  } catch (e) { /* a short link must always redirect, logged or not */ }
}

async function route(ctx) {
  const url = new URL(ctx.request.url);
  const parts = segments(ctx.params);
  const home = url.origin + '/';

  if (parts.length !== 1) return redirectTo(home);

  const slug = parts[0].toLowerCase();
  let found = lookupGo(slug);
  if (!found && !Object.prototype.hasOwnProperty.call(QR_CODES, slug)) found = await lookupGoLink(ctx.env, slug);
  if (found) {
    const ua = ctx.request.headers.get('User-Agent') || '';
    const internal = /(?:^|;\s*)novak_internal=1(?:;|$)/.test(ctx.request.headers.get('Cookie') || '');
    if (ctx.request.method === 'GET' && ua && !internal && !BOTS.test(ua)) {
      const cf = ctx.request.cf || {};
      const pending = logClick(ctx.env, {
        ts: Date.now(),
        slug: found.slug,
        src: sourceOf(url),
        referrer: referrerHost(ctx.request),
        device: deviceClass(ua),
        country: String(cf.country || '').slice(0, 8),
        city: String(cf.city || '').slice(0, 80),
      });
      if (ctx.waitUntil) ctx.waitUntil(pending);
      else await pending;
    }
    return redirectTo(found.target);
  }

  if (Object.prototype.hasOwnProperty.call(QR_CODES, slug)) {
    return qrOnRequest({ ...ctx, params: { ...(ctx.params || {}), code: slug } });
  }

  return redirectTo(home);
}

export async function onRequest(ctx) {
  try {
    return await route(ctx);
  } catch (e) {
    try { return redirectTo(new URL(ctx.request.url).origin + '/'); }
    catch { return redirectTo('https://novakgs.com/'); }
  }
}
