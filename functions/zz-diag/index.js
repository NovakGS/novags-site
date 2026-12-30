// TEMPORARY, test branch only: which addresses the listing pages use, and what the 3D files' server allows. Never merged.
export async function onRequest({ request, env }) {
  if (!new URL(request.url).hostname.endsWith('.novags-site.pages.dev')) return new Response('', { status: 404 });
  const out = [];
  for (const o of ['https://novakgs.com', 'https://listings.example.com', 'https://x.novags-site.pages.dev']) {
    for (const u of ['https://maps.novakgs.com/pw-uchp-view-3mjdgxdbtwj7/viewer/index.html', 'https://maps.novakgs.com/pw-uchp-3d-8isw68evzxvz/config.json']) {
      const r = await fetch(u, { headers: { Origin: o } });
      out.push(`${o} ${u} ${r.status} acao=${r.headers.get('access-control-allow-origin')} vary=${r.headers.get('vary')} type=${r.headers.get('content-type')}`);
      if (/config\.json/.test(u) && o === 'https://novakgs.com') out.push((await r.text()).slice(0, 1500));
    }
  }
  const js = await (await fetch('https://maps.novakgs.com/pw-uchp-view-3mjdgxdbtwj7/viewer/viewer.js')).text();
  out.push('viewer.js ' + js.length, ...js.split('\n').filter((l) => /novakgs|fetch\(|URLSearchParams|location\./.test(l)).map((l) => '  ' + l.trim().slice(0, 260)));
  const vi = await (await fetch('https://maps.novakgs.com/pw-uchp-view-3mjdgxdbtwj7/viewer/index.html')).text();
  out.push('viewer index: ' + [...vi.matchAll(/(?:src|href)="([^"]+)"/g)].map((m) => m[1]).join(' '));
  for (const l of ['SAMPLE/sample-property', 'EXIT/town-of-york-23ac', 'UCHP/peaceful-waters']) {
    const ls = await env.CLIENT_DATA.list({ prefix: `_listings/${l}/`, limit: 1000 });
    const ext = {}; ls.objects.forEach((o) => { const e = o.key.split('.').pop(); ext[e] = (ext[e] || 0) + 1; });
    out.push('', `== ${l} objects=${ls.objects.length} more=${ls.truncated} ${JSON.stringify(ext)}`);
    for (const o of ls.objects.filter((x) => /\.(html|js|json|css|webmanifest)$/.test(x.key) && x.size < 6e6)) {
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
