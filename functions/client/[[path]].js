// /client/<group>/<job>/...  ->  /clients/<group>-<job>/...
// Short, readable addresses for private client pages, e.g. /client/hamele/26-244 opens the password-protected
// page stored as /clients/hamele-26-244/. The page, password and tracking all stay in functions/clients.
const SLUG_RE = /^[a-z0-9][a-z0-9-]{2,80}$/;

export async function onRequest({ request, params }) {
  const parts = (Array.isArray(params.path) ? params.path : [params.path || '']).filter(Boolean).map((p) => p.toLowerCase());
  const url = new URL(request.url);
  if (parts.length < 2) return Response.redirect(url.origin + '/clients/', 302);
  const job = `${parts[0]}-${parts[1]}`;
  if (!SLUG_RE.test(job)) return new Response('Not found.', { status: 404, headers: { 'X-Robots-Tag': 'noindex, nofollow' } });
  const rest = parts.slice(2).join('/');
  return Response.redirect(`${url.origin}/clients/${job}/${rest}${url.search}`, 301);
}
