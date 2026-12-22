// The Land Intelligence sample listing at /samples/land-intel-listing/ (Gregg, Dec 21 2026: "the sample should be
// living at /samples/land-intel-listing"). Its files stay where the Land Intelligence program publishes them, in R2
// under _listings/SAMPLE/sample-property/, and are served through the listing code (phone layout, desktop QR,
// noindex), so a republish from the program shows up here with no change. Addresses inside text files that point at
// the old /listings/SAMPLE/sample-property/ path are rewritten to this one. The old address redirects here
// (functions/listings/[[path]].js).
import { onRequest as listingRequest } from '../../listings/[[path]].js';

const NEW = '/samples/land-intel-listing/';
const OLD = '/listings/SAMPLE/sample-property/';
export const SAMPLE_INTERNAL = 'x-novak-sample-route';
const TEXT = /^(text\/|application\/(json|geo\+json|javascript))/i;

export async function onRequest(ctx) {
  const { request, params } = ctx;
  const url = new URL(request.url);
  if (url.pathname === NEW.slice(0, -1)) return Response.redirect(`${url.origin}${NEW}${url.search}`, 301);
  const rest = (Array.isArray(params.path) ? params.path : [params.path || '']).filter(Boolean);
  const inner = new URL(request.url);
  inner.pathname = OLD + url.pathname.slice(NEW.length);
  const headers = new Headers(request.headers);
  headers.set(SAMPLE_INTERNAL, '1');
  const req = new Request(inner.toString(), { method: request.method, headers, redirect: 'manual' });
  const res = await listingRequest({ ...ctx, request: req, params: { path: ['SAMPLE', 'sample-property', ...rest] } });

  // a redirect from the listing code points at the old path: move it here
  const loc = res.headers.get('Location');
  if (loc && loc.includes(OLD)) {
    const h = new Headers(res.headers); h.set('Location', loc.replace(OLD, NEW));
    return new Response(res.body, { status: res.status, headers: h });
  }
  const type = res.headers.get('Content-Type') || '';
  if (res.status !== 200 || !TEXT.test(type) || request.method === 'HEAD') return res;
  const text = await res.text();
  const out = text.split(OLD).join(NEW).split(OLD.replace(/\//g, '\\/')).join(NEW.replace(/\//g, '\\/'));
  const h = new Headers(res.headers);
  h.delete('Content-Length'); h.delete('ETag');
  return new Response(out, { status: 200, headers: h });
}
