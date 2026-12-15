// novakgs.com/docs/mls-photo-video-rules.pdf : the general SCWMLS Photo and Video Rules PDF (Gregg, Dec 15).
// It is the client copy with the one realtor-specific header line and the "EXIT-branded" wording taken out;
// the rules themselves are untouched. Built once from the source file and kept at its own R2 key.
import { stripText } from '../_lib/pdf-strip.js';

const DOCS = {
  'mls-photo-video-rules.pdf': {
    key: 'docs/mls-photo-video-rules.pdf',
    source: 'hamele-26-244/files/NovakGS_SCWMLS-Photo-and-Video-Rules.pdf',
    file: 'NovakGS_SCWMLS-Photo-and-Video-Rules.pdf',
    edits: [
      { page: 0, context: 'Prepared for EXIT Professional Real Estate · December 2026', remove: 'Prepared for EXIT Professional Real Estate · ', align: 'right', count: 1 },
      { page: 1, context: 'Prepared for EXIT Professional Real Estate · December 2026', remove: 'Prepared for EXIT Professional Real Estate · ', align: 'right', count: 1 },
      { page: 1, context: 'the EXIT-branded listing page', remove: 'EXIT-', count: 1 },
    ],
  },
};

export async function onRequest({ request, env, params, next }) {
  const d = DOCS[params.name];
  if (!d || !env.CLIENT_DATA || !['GET', 'HEAD'].includes(request.method)) return next();
  const live = new URL(request.url).hostname.endsWith('novakgs.com');
  let body = null;
  if (live) { const o = await env.CLIENT_DATA.get(d.key); if (o) body = new Uint8Array(await o.arrayBuffer()); }
  if (!body) {
    const src = await env.CLIENT_DATA.get(d.source);
    if (!src) return new Response('Not found', { status: 404 });
    body = (await stripText(new Uint8Array(await src.arrayBuffer()), d.edits)).bytes;
    if (live) await env.CLIENT_DATA.put(d.key, body, { httpMetadata: { contentType: 'application/pdf' } });
  }
  return new Response(request.method === 'HEAD' ? null : body, { headers: {
    'Content-Type': 'application/pdf', 'Content-Length': String(body.length),
    'Content-Disposition': 'inline; filename="' + d.file + '"',
    'Cache-Control': live ? 'public, max-age=3600' : 'no-store',
    ...(live ? {} : { 'X-Robots-Tag': 'noindex, nofollow' }),
  } });
}
