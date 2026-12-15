// Cloudflare Pages Function: the old client portal addresses, /clientportal/<name>/.
// Portals moved to /clientportals/<name>/ (functions/clientportals). Links already sent keep working:
// each old name forwards to its new portal, keeping the rest of the address.
const MOVED = { 'united-country': 'UCHP-UCMLP' };   // Gregg, Dec 15: "change this slug to /clientportals/UCHP-UCMLP"

export async function onRequest({ request, params }) {
  const url = new URL(request.url);
  const parts = (Array.isArray(params.path) ? params.path : [params.path || '']).filter(Boolean);
  const name = String(parts[0] || '').toLowerCase();
  const to = Object.prototype.hasOwnProperty.call(MOVED, name) ? MOVED[name] : '';
  if (!to) return Response.redirect(url.origin + '/clients/', 302);
  return Response.redirect(url.origin + '/clientportals/' + to + '/' + parts.slice(1).join('/') + url.search, 302);
}
