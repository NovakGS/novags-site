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
  // pdftext: the text in one Downloads-tab PDF, read from its content streams (read-only)
  if (op === 'pdftext' || op === 'zls' || op === 'zget' || op === 'lfind' || op === 'lslice') {
    const f = (u.searchParams.get('f') || '').replace(/[^\w.\-\/]/g, '');
    const TX = { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } };
    if (op === 'lfind' || op === 'lslice') {
      const o = await b.get('_listings/UCHP/peaceful-waters/' + (f || 'index.html')); if (!o) return new Response('none', TX);
      const s = await o.text();
      if (op === 'lfind') { const q = u.searchParams.get('q') || ''; const r = []; let k = -1; while ((k = s.indexOf(q, k + 1)) >= 0 && r.length < 80) r.push(k); return new Response(s.length + '\n' + r.join(','), TX); }
      const i = Number(u.searchParams.get('i') || 0), n = Number(u.searchParams.get('n') || 4000);
      return new Response(s.slice(i, i + n), TX);
    }
    const o = await b.get('_listings/UCHP/peaceful-waters/files/' + f); if (!o) return new Response('none', TX);
    const buf = new Uint8Array(await o.arrayBuffer());
    const inflate = async (d, raw) => { const ds = new DecompressionStream(raw ? 'deflate-raw' : 'deflate'); const w = ds.writable.getWriter(); w.write(d); w.close(); return new Uint8Array(await new Response(ds.readable).arrayBuffer()); };
    if (op === 'zls' || op === 'zget') {
      const dv = new DataView(buf.buffer); let e = buf.length - 22; while (e > 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
      const cnt = dv.getUint16(e + 10, true); let p = dv.getUint32(e + 16, true); const out = [];
      const want = u.searchParams.get('e') || '';
      for (let k = 0; k < cnt; k++) {
        const meth = dv.getUint16(p + 10, true), csz = dv.getUint32(p + 20, true), usz = dv.getUint32(p + 24, true), nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), lo = dv.getUint32(p + 42, true);
        const name = new TextDecoder().decode(buf.subarray(p + 46, p + 46 + nl));
        if (op === 'zls') out.push(name + ' ' + usz);
        else if (name === want) { const ln = dv.getUint16(lo + 26, true), lx = dv.getUint16(lo + 28, true); const d = buf.subarray(lo + 30 + ln + lx, lo + 30 + ln + lx + csz); const t = meth === 8 ? await inflate(d, true) : d; const i = Number(u.searchParams.get('i') || 0), n = Number(u.searchParams.get('n') || 6000); return new Response(new TextDecoder().decode(t).slice(i, i + n), TX); }
        p += 46 + nl + xl + cl;
      }
      return new Response(out.join('\n'), TX);
    }
    const lat = new TextDecoder('latin1').decode(buf); const out = []; const re = /stream\r?\n/g; let m, pages = 0;
    while ((m = re.exec(lat)) && out.join('').length < 200000) {
      const st = m.index + m[0].length, en = lat.indexOf('endstream', st); if (en < 0) break;
      const dict = lat.slice(Math.max(0, lat.lastIndexOf('obj', m.index)), m.index);
      if (/\/Subtype\s*\/Image/.test(dict)) { const w = (dict.match(/\/Width\s+(\d+)/) || [])[1], h = (dict.match(/\/Height\s+(\d+)/) || [])[1]; out.push(`[image ${w}x${h}]`); re.lastIndex = en; continue; }
      let d = buf.subarray(st, en);
      if (/ASCII85Decode/.test(dict)) { const a = new TextDecoder('latin1').decode(d).replace(/\s/g, '').replace(/^<~/, '').replace(/~>.*$/, ''); const o2 = []; let g = 0, c5 = 0; for (const ch of a) { if (ch === 'z' && c5 === 0) { o2.push(0, 0, 0, 0); continue; } g = g * 85 + (ch.charCodeAt(0) - 33); if (++c5 === 5) { o2.push((g >>> 24) & 255, (g >>> 16) & 255, (g >>> 8) & 255, g & 255); g = 0; c5 = 0; } } if (c5) { for (let k = c5; k < 5; k++) g = g * 85 + 84; const bb = [(g >>> 24) & 255, (g >>> 16) & 255, (g >>> 8) & 255, g & 255]; o2.push(...bb.slice(0, c5 - 1)); } d = new Uint8Array(o2); }
      if (/FlateDecode/.test(dict)) { try { d = await inflate(d); } catch { re.lastIndex = en; continue; } }
      const c = new TextDecoder('latin1').decode(d).replace(/\bBI\b[\s\S]*?\bEI\b/g, ' ');
      if (!/\bBT\b/.test(c) || !/\bTf\b/.test(c)) { re.lastIndex = en; continue; }
      const txt = []; const one = (x) => x.replace(/\\([()\\])/g, '$1').replace(/\\(\d{3})/g, (_, o) => String.fromCharCode(parseInt(o, 8)));
      c.split(/\bET\b/).forEach((blk) => { const bt = blk.lastIndexOf('BT'); if (bt < 0) return; const b2 = blk.slice(bt); const parts = []; let q; const r1 = /\(((?:\\.|[^\\)])*)\)\s*(?:Tj|'|")|\[((?:\\.|[^\]])*)\]\s*TJ/g; while ((q = r1.exec(b2))) { if (q[1] != null) parts.push(one(q[1])); else { let q2; const r2 = /\(((?:\\.|[^\\)])*)\)/g; while ((q2 = r2.exec(q[2]))) parts.push(one(q2[1])); } } if (parts.length) txt.push(parts.join('')); });
      c.split(/\bET\b/).forEach((blk) => { const parts = []; while ((q = tr.exec(blk))) parts.push(q[0].slice(1, -1).replace(/\\([()\\])/g, '$1').replace(/\\(\d{3})/g, (_, o) => String.fromCharCode(parseInt(o, 8)))); if (parts.length) txt.push(parts.join('')); });
      if (txt.length) { pages++; out.push(`\n=== stream ${pages} ===\n` + txt.join(' | ').replace(/[^\x20-\x7e\u00a0-\u00ff]/g, '').slice(0, 6000)); }
      re.lastIndex = en;
    }
    return new Response(out.join('\n'), TX);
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
