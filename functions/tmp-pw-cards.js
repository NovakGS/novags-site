// TEMPORARY (Dec 15 2026), read-only: shows the package cards section of Travis's portal page and lists its job files,
// so the cards can be restyled. Needs the one-time token (only its SHA-256 is here). Changes nothing. Delete when done.
const TOK = 'bb2815c3d69d7539376d3828441894fe357f73a309ec3672341e609071b12dca';
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
export async function onRequest({ request, env }) {
  const u = new URL(request.url);
  const ck = (request.headers.get('Cookie') || '').split(';').map((x) => x.trim()).find((x) => x.startsWith('pwc='));
  const t = u.searchParams.get('t') || (ck ? ck.slice(4) : '');
  if (hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t))) !== TOK) return new Response('no', { status: 404 });
  const b = env.CLIENT_DATA, op = u.searchParams.get('op');
  // view: the portal page as Travis sees it, read-only, served from this preview (assets under /tmp-pw-cards/v/)
  const vp = op === 'img' ? (u.searchParams.get('k') || '') : null;
  if (op === 'sheet') { const L = await b.list({ prefix: 'hamele-26-244/mls/thumbs/photos/' }); const im = L.objects.map((o) => o.key.slice(14)).map((k) => `<figure style="display:inline-block;margin:4px"><img width=300 src="?t=${t}&op=img&k=${k}"><figcaption>${k.split('/').pop()}</figcaption></figure>`).join(''); return new Response('<body style="margin:0">' + im, { headers: { 'Content-Type': 'text/html' } }); }
  if (vp !== null || op === 'view') {
    const rel = decodeURIComponent(vp || '') || 'index.html';
    if (rel.includes('..') || rel.startsWith('_')) return new Response('no', { status: 404 });
    const o = await b.get('hamele-26-244/' + (rel.endsWith('/') ? rel + 'index.html' : rel));
    if (!o) return new Response('not found', { status: 404 });
    const ext = rel.split('.').pop().toLowerCase();
    const T = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', json: 'application/json', webp: 'image/webp', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', svg: 'image/svg+xml', pdf: 'application/pdf' };
    const hh = { 'Content-Type': T[ext] || 'application/octet-stream', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', 'Set-Cookie': `pwc=${t}; Path=/; HttpOnly; Secure; SameSite=Lax` };
    if (['html', 'js', 'css', 'json'].includes(ext) || rel === 'index.html') {
      let x = (await o.text()).split('/clients/hamele-26-244/').join(`/tmp-pw-cards?t=${t}&op=img&k=`).split('https://novakgs.com/client-order/').join('/client-order/');
      return new Response(x, { headers: { ...hh, 'Content-Type': T[ext] || T.html } });
    }
    return new Response(o.body, { headers: hh });
  }
  const H = { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' };
  if (op === 'jobs') {
    const out = []; const l = await b.list({ delimiter: '/', limit: 1000 });
    for (const pre of (l.delimitedPrefixes || [])) {
      const j = pre.replace(/\/$/, ''); const row = [j];
      for (const f of ['manifest.json', '_access.json']) { const o = await b.get(j + '/' + f); if (!o) { row.push('-'); continue; }
        try { const x = await o.json(); row.push(JSON.stringify({ site: x.site, title: x.title, subtitle: x.subtitle, client: x.client, job: x.job, published: x.published, disabled: x.disabled, up: o.uploaded })); } catch { row.push('?'); } }
      const ix = await b.head(j + '/index.html'); row.push(ix ? 'index ' + ix.size + ' ' + ix.uploaded.toISOString() : 'no index');
      out.push(row.join(' | '));
    }
    return new Response(out.join('\n'), { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });
  }
  if (op === 'llist') {
    const out = []; let cursor;
    do { const l = await b.list({ prefix: '_listings/UCHP/peaceful-waters/' + (u.searchParams.get('p') || ''), limit: 1000, cursor });
      l.objects.forEach((o) => out.push(o.key.slice(31) + ' ' + o.size + ' ' + o.uploaded.toISOString().slice(0, 16))); cursor = l.truncated ? l.cursor : undefined; } while (cursor && out.length < 5000);
    return new Response(out.join('\n'), { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });
  }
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
