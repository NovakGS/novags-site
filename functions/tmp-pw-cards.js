// TEMPORARY (Dec 15 2026), read-only: shows the package cards section of Travis's portal page and lists its job files,
// so the cards can be restyled. Needs the one-time token (only its SHA-256 is here). Changes nothing. Delete when done.
const TOK = 'bb2815c3d69d7539376d3828441894fe357f73a309ec3672341e609071b12dca';
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
export async function onRequest({ request, env }) {
  const u = new URL(request.url);
  const t = u.searchParams.get('t') || '';
  if (hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t))) !== TOK) return new Response('no', { status: 404 });
  const b = env.CLIENT_DATA, op = u.searchParams.get('op');
  const H = { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' };
  if (op === 'list') {
    const out = []; let cursor;
    do { const l = await b.list({ prefix: 'hamele-26-244/' + (u.searchParams.get('p') || ''), limit: 1000, cursor });
      l.objects.forEach((o) => { if (/\.(jpe?g|png|webp)$/i.test(o.key)) out.push(o.key + ' ' + o.size); });
      cursor = l.truncated ? l.cursor : undefined; } while (cursor && out.length < 3000);
    return new Response(out.join('\n'), { headers: H });
  }
  const o = await b.get('hamele-26-244/index.html'); const s = await o.text();
  const i = Number(u.searchParams.get('i') || 0), n = Number(u.searchParams.get('n') || 20000);
  if (op === 'find') { const q = u.searchParams.get('q') || ''; const r = []; let k = -1; while ((k = s.indexOf(q, k + 1)) >= 0 && r.length < 50) r.push(k); return new Response(s.length + '\n' + r.join(','), { headers: H }); }
  return new Response(s.slice(i, i + n).replace(/</g, '\n<'), { headers: H });
}
