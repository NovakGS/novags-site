// TEMPORARY, test branch only: which addresses the listing pages use, and what the 3D files' server allows. Never merged.
export async function onRequest({ request, env }) {
  if (!new URL(request.url).hostname.endsWith('.novags-site.pages.dev')) return new Response('', { status: 404 });
  const out = [];
  for (const l of ['SAMPLE/sample-property', 'EXIT/town-of-york-23ac', 'UCHP/peaceful-waters']) {
    const top = await env.CLIENT_DATA.list({ prefix: `_listings/${l}/`, delimiter: '/', limit: 1000 });
    out.push('', `== ${l} dirs=${top.delimitedPrefixes.map((d) => d.split('/').slice(-2)[0]).join(',')} files=${top.objects.map((o) => o.key.split('/').pop()).join(',')}`);
    const objs = [...top.objects];
    for (const d of top.delimitedPrefixes) if (!/\/_/.test(d.replace('_listings/', ''))) { const s = await env.CLIENT_DATA.list({ prefix: d, delimiter: '/', limit: 1000 }); objs.push(...s.objects); }
    for (const o of objs.filter((x) => /\.(html|js|json|css|webmanifest|m3u8)$/.test(x.key) && x.size < 6e6).slice(0, 60)) {
      const t = await (await env.CLIENT_DATA.get(o.key)).text();
      const n = {};
      for (const m of t.matchAll(/(?:https?:)?(?:\\?\/){1,2}(?:[A-Za-z0-9_.-]+(?:\\?\/))*[A-Za-z0-9_.-]*/g)) {
        const u = m[0].replace(/\\/g, '');
        if (/novakgs|^\/(listings|client|clients|client-order|client-portals|api|listing-fixes|phone|viewer3d|img|view|samples|quote|land-intelligence|privacy|favicon|logo|track|theme|topo|maps|card|portal|app|_)/.test(u)) { const k = u.replace(/\/[^/]*\.(jpg|jpeg|webp|png|mp4)$/i, '/*.$1').slice(0, 130); n[k] = (n[k] || 0) + 1; }
      }
      const meta = /\.html$/.test(o.key) ? [...t.matchAll(/<(?:meta|link|base)\b[^>]*>/gi)].map((m) => m[0]).filter((x) => /og:|twitter:|canonical|icon|<base|referrer|Content-Security/i.test(x)) : [];
      const loc = [...t.matchAll(/.{0,60}location\.(?:pathname|host|hostname|origin|href).{0,80}/g)].map((m) => m[0]).slice(0, 25);
      if (Object.keys(n).length || meta.length || loc.length) out.push(`-- ${o.key} ${o.size}`, '   ' + JSON.stringify(n), ...meta.map((x) => '   M ' + x.slice(0, 260)), ...loc.map((x) => '   L ' + x));
    }
  }
  return new Response(out.join('\n'), { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'X-Robots-Tag': 'noindex', 'Cache-Control': 'no-store' } });
}
