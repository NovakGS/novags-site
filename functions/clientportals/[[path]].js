// Cloudflare Pages Function: the old portal addresses, /clientportals/<NAME>/ (Gregg, Dec 15 to Dec 16).
// Portals moved to /client-portals/<name>/ (functions/client-portals). Links already sent keep working: each forwards to
// the same page at the new address, and a realtor already signed in is signed in there too (the cookies move with them).
import { PORTALS, PORTAL_ROOT, movePortalCookies } from '../clients/[[path]].js';

export async function onRequest({ request, params }) {
  const url = new URL(request.url);
  const parts = (Array.isArray(params.path) ? params.path : [params.path || '']).filter(Boolean);
  const given = String(parts[0] || '');
  const name = Object.keys(PORTALS).find((n) => n.toLowerCase() === given.toLowerCase()) || '';
  if (!name) return Response.redirect(url.origin + '/clients/', 302);
  const h = new Headers({ Location: url.origin + PORTAL_ROOT + name + '/' + parts.slice(1).join('/') + url.search, 'Cache-Control': 'no-store' });
  movePortalCookies(request, `/clientportals/${given}/`, `${PORTAL_ROOT}${name}/`).forEach((c) => h.append('Set-Cookie', c));
  // 307 keeps a form post from a page left open (an order, activity) a post at the new address
  return new Response(null, { status: request.method === 'GET' || request.method === 'HEAD' ? 302 : 307, headers: h });
}
