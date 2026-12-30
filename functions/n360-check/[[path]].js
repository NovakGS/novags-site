// Test copy only, never merged: runs the real order and SOW code on made-up data kept in memory. Nothing is saved or sent.
import { readPackageOrder, packageOrderLines } from '../api/quote.js';
import { requestsRoute } from '../_lib/sow.js';
const order = (o) => ({ pkg: 'Read (Mapped & Measured)', addOn3d: false, addOn360: true, skipSee: false, noGroundPhotos: false, name: 'Sample Agent', company: 'Sample Realty', email: 'agent@example.com', phone: '608-555-0100',
  address: '1234 Sample Road', parcel: 'SAMPLE-0001', acres: '60', estimate: '$933', landowner: 'Sample Owner', accessNotes: 'N/A', notify: true, notes: '', listPrice: '', listDate: '', listStatus: 'Coming Soon', propertyType: 'Farm', listingSigned: 'Yes, Signed', signTimeline: '', ...o });
const JOBS = { uc: ['hamele-26-244', {}], exit: ['exit-portal', { pkg: 'Know (Acreage & Buildability)', addOn3d: true, acres: '25', estimate: '$1,012' }], public: ['li-quote', { pkg: 'Experience (Recreation & Complete Land)', addOn3d: true, estimate: '' }] };
const REF = '2026-12-30T18-00-00-000Z-sample';
export async function onRequest(ctx) {
  const { request } = ctx, url = new URL(request.url), rest = [].concat(ctx.params.path || []);
  if (/^(www\.)?novakgs\.com$/.test(url.hostname)) return new Response('Not found.', { status: 404 });
  if (request.method === 'POST' && rest[rest.length - 1] === '_order') {
    try { return Response.json({ ok: true, preview: true, lines: packageOrderLines(readPackageOrder(await request.formData())) }); } catch (e) { return Response.json({ ok: false, error: e.message }, { status: 400 }); }
  }
  // a made-up 60-acre parcel, so the SOW page can be tried where the state parcel service is out of reach
  if (rest[0] === 'parcels') {
    if (rest[1] !== 'query') return Response.json({ name: 'V11_2025_TEST' });
    const f = await request.formData(), sq = (x, y, w, h) => ({ type: 'Polygon', coordinates: [[[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]]] }), P = (id, g) => ({ type: 'Feature', geometry: g, properties: { TAXPARCELID: id, PARCELID: id, SITEADRESS: '1234 SAMPLE RD', PLACENAME: 'TOWN OF SAMPLE', CONAME: 'DANE', PROPCLASS: '4' } });
    const me = P('SAMPLE-0001', sq(-89.7, 43.1, 0.0075, 0.0044)), next = P('SAMPLE-0002', sq(-89.6925, 43.1, 0.005, 0.0044));
    return Response.json({ type: 'FeatureCollection', features: f.get('geometry') ? [me, next] : [me] });
  }
  if (rest[0] === 'sow-form.js') {
    const t = await (await ctx.env.ASSETS.fetch(new URL('/client-order/sow/sow-form.js', url))).text();
    return new Response(t.replace(/https:\/\/services3[^']+/, '/n360-check/parcels').replace("'./sow-pdf.js", "'/client-order/sow/sow-pdf.js"), { headers: { 'Content-Type': 'text/javascript', 'Cache-Control': 'no-store' } });
  }
  const k = rest[0] === 'sow' && Object.keys(JOBS).find((x) => JOBS[x][0] === rest[1] || x === rest[1]);
  if (!k) return ctx.next();
  const [job, o] = JOBS[k], M = new Map([[`_orders/${job}/${REF}.json`, JSON.stringify({ at: '2026-12-30T18:00:00Z', job, order: order(o), sharepoint: null })]]);
  const bucket = { get: async (x) => (M.has(x) ? { json: async () => JSON.parse(M.get(x)), text: async () => M.get(x) } : null), put: async (x, v) => { M.set(x, typeof v === 'string' ? v : ''); }, head: async (x) => (M.has(x) ? {} : null), delete: async () => {}, list: async ({ prefix }) => ({ objects: [...M.keys()].filter((x) => x.startsWith(prefix)).map((key) => ({ key })), truncated: false }) };
  const shell = (t, body) => new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>${t}</title><style>:root{--o:#e8711a;--ink:#1d232a;--mut:#5f6b76}*{box-sizing:border-box}body{margin:0;padding:16px;font:15px/1.5 Roboto,Arial,sans-serif;color:var(--ink);background:#f4f5f7}.card{background:#fff;border:1px solid #e1e5ea;border-radius:12px;padding:16px;margin-bottom:16px}table{width:100%;border-collapse:collapse}td.n{text-align:right}.muted{color:var(--mut)}.pill{border:1px solid #cfd6dd;border-radius:999px;padding:6px 12px;background:#fff}</style></head><body>${body}</body></html>`, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
  const act = rest[2] === undefined || rest[2] === '' ? [] : rest.slice(3);
  const req = new Request(new URL(`/clients/admin/requests/${job}/${REF}/${act.join('/')}`, url), request);
  const r = await requestsRoute(req, bucket, [job, REF, ...act.filter(Boolean)], { shell, cookie: '', redirect: (u) => Response.redirect(new URL(u, url), 302), plain: (s, t) => new Response(t, { status: s }), env: {} });
  if (!(r.headers.get('content-type') || '').includes('html')) return r;
  return new Response((await r.text()).split('/clients/admin/requests/').join('/n360-check/sow/').replace('/client-order/sow/sow-form.js', '/n360-check/sow-form.js'), { status: r.status, headers: r.headers });
}
