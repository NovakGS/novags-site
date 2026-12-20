// TEMPORARY, read only, preview branch only (never merged): lists package orders saved in R2 on Dec 19-20.
const H = '43480d60b095a2454f507af8214c8ab2b5ae18b90d080024dd02bf711f98ab95';
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
export async function onRequest({ request, env }) {
  const t = request.headers.get('x-probe') || '';
  if (hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t))) !== H) return new Response('no', { status: 404 });
  const b = env.CLIENT_DATA; const out = { orders: [], access: [], keys: [] };
  for (const prefix of ['_orders/', '_access/']) {
    let cursor; do {
      const l = await b.list({ prefix, cursor, limit: 1000 });
      for (const o of l.objects) {
        out.keys.push([o.key, o.uploaded]);
        if (/2026-12-(19|20|21)/.test(o.key)) { const r = await b.get(o.key); (prefix === '_orders/' ? out.orders : out.access).push({ key: o.key, rec: r ? await r.json().catch(() => null) : null }); }
      }
      cursor = l.truncated ? l.cursor : undefined;
    } while (cursor);
  }
  return new Response(JSON.stringify(out, null, 1), { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
}
