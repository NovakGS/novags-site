// The Novak360 sample tour at /samples/novak360/ (Gregg, Dec 25 2026: "it should only live under /samples/novak360").
// Its files stay where the 360 Panorama program publishes them, in R2 under novak360demo/, and are served through the client
// page code with this address as the base, so a publish from the program shows up here with no change. The old address,
// /clients/novak360demo/, only redirects here (SAMPLE_TOURS in functions/clients/[[path]].js).
import { onRequest as clientRequest, SAMPLE_TOURS } from '../../clients/[[path]].js';

const JOB = 'novak360demo';

export function onRequest(ctx) {
  const rest = (Array.isArray(ctx.params.path) ? ctx.params.path : [ctx.params.path || '']).filter(Boolean);
  return clientRequest({ ...ctx, params: { path: [JOB, ...rest] } }, { base: SAMPLE_TOURS[JOB] });
}
