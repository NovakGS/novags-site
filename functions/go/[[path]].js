// Cloudflare Pages Function: tracked short links at /go/<slug>.
//
// The slug list lives in functions/_lib/go-links.js. Each visit is logged in the D1 database
// bound as NOVAK_DB, then the visitor is sent on with a 302 that is never cached.
// An unknown slug opens the homepage. A missing NOVAK_DB binding still redirects; it just
// does not count. Bots are redirected and not counted. The IP address is never stored.
//
// Printed QR artwork for the linkedin slug is kept in functions/go/qr/ and is not a public page.

import { goDb, lookupGo, purgeGo } from '../_lib/go-links.js';

const BOTS = /bot|crawler|spider|preview/i;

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

async function logClick(env, row) {
  try {
    const d = await goDb(env);
    if (!d) return;
    if (Math.random() < 0.05) await purgeGo(d);
    await d.prepare(`INSERT INTO go_clicks (ts, slug, src, referrer, device, country, city)
      VALUES (?, ?, ?, ?, ?, ?, ?)`).bind(row.ts, row.slug, row.src, row.referrer, row.device, row.country, row.city).run();
  } catch (e) { /* a short link must always redirect, logged or not */ }
}

export async function onRequest({ request, env, params, waitUntil }) {
  const url = new URL(request.url);
  const rawPath = params && params.path;
  const parts = (Array.isArray(rawPath) ? rawPath : [rawPath || '']).filter(Boolean);
  const found = parts.length === 1 ? lookupGo(parts[0]) : null;
  const dest = found ? new URL(found.target, url.origin) : new URL('/', url.origin);

  const ua = request.headers.get('User-Agent') || '';
  const internal = /(?:^|;\s*)novak_internal=1(?:;|$)/.test(request.headers.get('Cookie') || '');
  // Count a real browser visit only. Empty user-agents and obvious bots are still redirected.
  if (found && request.method === 'GET' && ua && !internal && !BOTS.test(ua)) {
    const cf = request.cf || {};
    const pending = logClick(env, {
      ts: Date.now(),
      slug: found.slug,
      src: sourceOf(url),
      referrer: referrerHost(request),
      device: deviceClass(ua),
      country: String(cf.country || '').slice(0, 8),
      city: String(cf.city || '').slice(0, 80),
    });
    if (waitUntil) waitUntil(pending); else await pending;
  }

  return new Response(null, {
    status: 302,
    headers: {
      Location: dest.toString(),
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex, nofollow',
      'Referrer-Policy': 'no-referrer',
    },
  });
}
