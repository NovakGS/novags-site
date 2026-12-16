// Cloudflare Pages Function: the old client portal addresses, /clientportal/<name>/.
// Portals moved to /client-portals/<name>/ (functions/client-portals). Links already sent keep working:
// each old name forwards to its new portal, keeping the rest of the address.
// Gregg, Dec 15: "change this slug to /clientportals/UCHP-UCMLP"; Dec 16: it is now /client-portals/uchp-ucmlp/
import { PORTAL_ROOT } from '../clients/[[path]].js';

const MOVED = { 'united-country': 'uchp-ucmlp' };

export async function onRequest({ request, params }) {
  const url = new URL(request.url);
  const parts = (Array.isArray(params.path) ? params.path : [params.path || '']).filter(Boolean);
  const name = String(parts[0] || '').toLowerCase();
  const to = Object.prototype.hasOwnProperty.call(MOVED, name) ? MOVED[name] : '';
  if (!to) return Response.redirect(url.origin + '/clients/', 302);
  return Response.redirect(url.origin + PORTAL_ROOT + to + '/' + parts.slice(1).join('/') + url.search, 302);
}
