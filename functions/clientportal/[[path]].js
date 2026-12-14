// Cloudflare Pages Function: client portals at /clientportal/<name>/.
// A portal is a company's own address for a client page; PORTALS in functions/clients/[[path]].js names the job behind it.
// Everything else (password, session, files, tracking, the order form) works exactly as on /clients/<job>/.
import { onRequest as clientPage, PORTALS } from '../clients/[[path]].js';

export async function onRequest(ctx) {
  const parts = (Array.isArray(ctx.params.path) ? ctx.params.path : [ctx.params.path || '']).filter(Boolean);
  const name = String(parts[0] || '').toLowerCase();
  const job = Object.prototype.hasOwnProperty.call(PORTALS, name) ? PORTALS[name] : '';
  if (!job) return Response.redirect(new URL('/clients/', ctx.request.url).href, 302);
  return clientPage({ ...ctx, params: { path: [job, ...parts.slice(1)] } }, { base: `/clientportal/${name}/` });
}
