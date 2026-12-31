// The Novak360 sample tour at /samples/novak360/ (Gregg, Dec 25 2026: "it should only live under /samples/novak360").
// Its files stay where the 360 Panorama program publishes them, in R2 under novak360demo/, and are served through the client
// page code with this address as the base, so a publish from the program shows up here with no change. The old address,
// /clients/novak360demo/, only redirects here (SAMPLE_TOURS in functions/clients/[[path]].js).
import { onRequest as clientRequest, SAMPLE_TOURS } from '../../clients/[[path]].js';

const JOB = 'novak360demo';

// The company name in the header always carries its ™, whatever was typed as the client in the program (Gregg, Dec 31 2026).
export const withMark = (name) => String(name).replace(/Novak Geospatial Solutions(?!\s*(™|\(TM\)))/g, 'Novak Geospatial Solutions™');

export async function onRequest(ctx) {
  const rest = (Array.isArray(ctx.params.path) ? ctx.params.path : [ctx.params.path || '']).filter(Boolean);
  const res = await clientRequest({ ...ctx, params: { path: [JOB, ...rest] } }, { base: SAMPLE_TOURS[JOB] });
  if (ctx.request.method !== 'GET' || rest.join('/') !== 'manifest.json' || res.status !== 200) return res;
  const text = await res.clone().text();
  try {
    const tour = JSON.parse(text), client = tour.client && withMark(tour.client);
    if (!client || client === tour.client) return res;
    const h = new Headers(res.headers); ['ETag', 'Content-Length', 'Accept-Ranges'].forEach((k) => h.delete(k));
    return new Response(JSON.stringify({ ...tour, client }), { status: 200, headers: h });
  } catch { return res; }      // never let this keep the tour from opening
}
