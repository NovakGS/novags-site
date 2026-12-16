// Cloudflare Pages Function: client portals at /client-portals/<name>/ (Gregg, Dec 16: was /clientportals/<NAME>/).
// A portal is a company's own address for a client page; PORTALS in functions/clients/[[path]].js names the job behind it.
// Everything else (password, session, files, tracking, the order form) works exactly as on /clients/<job>/.
// Names are lowercase. Any other letter case is sent to the lowercase address, because the sign-in cookie's path is case-sensitive.
import { onRequest as clientPage, PORTALS, PORTAL_ROOT } from '../clients/[[path]].js';

export async function onRequest(ctx) {
  const url = new URL(ctx.request.url);
  const parts = (Array.isArray(ctx.params.path) ? ctx.params.path : [ctx.params.path || '']).filter(Boolean);
  const given = String(parts[0] || '');
  const name = Object.keys(PORTALS).find((n) => n.toLowerCase() === given.toLowerCase()) || '';
  if (!name) return Response.redirect(url.origin + '/clients/', 302);
  const base = `${PORTAL_ROOT}${name}/`;
  if (given !== name) return Response.redirect(url.origin + base + parts.slice(1).join('/') + url.search, 302);
  return clientPage({ ...ctx, params: { path: [PORTALS[name], ...parts.slice(1)] } }, { base });
}
