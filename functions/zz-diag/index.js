// TEMPORARY, test branch only: which addresses the listing pages use. Never merged.
export async function onRequest({ request, env }) {
  const url = new URL(request.url);
  if (!url.hostname.endsWith('.novags-site.pages.dev')) return new Response('', { status: 404 });
  const out = [], l = { s: 'SAMPLE/sample-property', y: 'EXIT/town-of-york-23ac', p: 'UCHP/peaceful-waters' }[url.searchParams.get('l')], f = url.searchParams.get('f');
  if (!l) return new Response('', { status: 404 });
  const root = `_listings/${l}/`;
  if (!f) {
    const top = await env.CLIENT_DATA.list({ prefix: root, delimiter: '/', limit: 1000 });
    out.push(top.delimitedPrefixes.map((d) => d.slice(root.length)).join(' '), top.objects.map((o) => `${o.key.slice(root.length)}:${o.size}`).join(' '));
    for (const d of top.delimitedPrefixes) { const s = await env.CLIENT_DATA.list({ prefix: d, delimiter: '/', limit: 1000 }); out.push(s.objects.filter((o) => /\.(html|js|json|css|m3u8|geojson)$/.test(o.key)).slice(0, 15).map((o) => `${o.key.slice(root.length)}:${o.size}`).join(' ')); }
  } else if (/^(index|mls-media\/index)\.html$/.test(f)) {
    const t = await (await env.CLIENT_DATA.get(root + f)).text(), n = {};
    for (const m of t.matchAll(/(?:https?:\/\/[a-z0-9.-]*novakgs\.com|["'(=]\/)[^"'\s)<>\\]*/g)) { const k = m[0].replace(/\/[^/]*\.(jpg|jpeg|webp|png|mp4|m3u8)$/i, '/*.$1').slice(0, 140); n[k] = (n[k] || 0) + 1; }
    out.push(String(t.length), JSON.stringify(n));
    for (const m of t.matchAll(/<(?:meta|link|base)\b[^>]*(?:og:|twitter:|canonical|icon|referrer|Security)[^>]*>/gi)) out.push('M ' + m[0].slice(0, 240));
    let i = 0; while ((i = t.indexOf('location.', i + 1)) > 0 && out.length < 60) out.push('L ' + t.slice(Math.max(0, i - 60), i + 90).replace(/\s+/g, ' '));
  }
  return new Response(out.join('\n'), { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'X-Robots-Tag': 'noindex', 'Cache-Control': 'no-store' } });
}
